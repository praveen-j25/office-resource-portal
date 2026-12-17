import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import argon2 from "argon2";
import dbConnect, {
  friendlyDatabaseErrorMessage,
  isDatabaseConnectionError,
} from "@/lib/db/mongodb";
import "@/models";
import User from "@/models/User";
import RateLimiter from "@/lib/auth/rate-limiter";
import { recordAuditLog } from "@/services/audit.service";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30 * 60 * 1000; // 30 minutes

export const useSecureCookies =
  (process.env.NEXTAUTH_URL || "").startsWith("https://") ||
  (process.env.VERCEL === "1" &&
    !(process.env.NEXTAUTH_URL || "").startsWith("http://"));

export const sessionCookieName = useSecureCookies
  ? "__Secure-next-auth.session-token"
  : "next-auth.session-token";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        username: { label: "Username or Email", type: "text" },
        password: { label: "Password", type: "password" },
        rememberMe: { label: "Remember me", type: "text" },
      },
      async authorize(credentials, req) {
        const identifier = credentials?.username?.trim().toLowerCase();
        const password = credentials?.password;
        const rememberMe = credentials?.rememberMe === "true";

        if (!identifier || !password) {
          throw new Error("Username and password are required");
        }

        const forwarded = req?.headers?.["x-forwarded-for"];
        const ip =
          typeof forwarded === "string"
            ? forwarded.split(",")[0].trim()
            : "unknown";
        const rateLimit = RateLimiter.check(`${ip}:${identifier}`, "login", 10, 15 * 60 * 1000);
        if (!rateLimit.allowed) {
          throw new Error("Too many login attempts. Please try again later.");
        }

        try {
          await dbConnect();
        } catch (err) {
          if (isDatabaseConnectionError(err)) {
            throw new Error(friendlyDatabaseErrorMessage(err));
          }
          throw err;
        }

        const user = await User.findOne({
          $or: [{ username: identifier }, { email: identifier }],
        })
          .select("+password")
          .populate("role", "name");

        if (!user || !user.password) {
          RateLimiter.recordFailure(`${ip}:${identifier}`, "login");
          await recordAuditLog({
            action: "LOGIN_FAILED",
            module: "auth",
            ipAddress: ip,
            success: false,
            errorMessage: `Unknown user: ${identifier}`,
          });
          throw new Error("Invalid username or password");
        }

        if (!user.isActive) {
          await recordAuditLog({
            userId: user._id.toString(),
            userRole: (user.role as unknown as { name?: string })?.name,
            action: "LOGIN_BLOCKED",
            module: "auth",
            ipAddress: ip,
            success: false,
            errorMessage: "Account deactivated",
          });
          throw new Error(
            "Account is deactivated. Please contact administrator.",
          );
        }

        if (user.lockoutUntil && user.lockoutUntil > new Date()) {
          await recordAuditLog({
            userId: user._id.toString(),
            userRole: (user.role as unknown as { name?: string })?.name,
            action: "LOGIN_LOCKED",
            module: "auth",
            ipAddress: ip,
            success: false,
            errorMessage: "Account temporarily locked",
          });
          throw new Error(
            "Account is temporarily locked due to multiple failed attempts.",
          );
        }

        const isValid = await argon2.verify(user.password, password);

        if (!isValid) {
          const nextAttempts = (user.loginAttempts || 0) + 1;
          const update: Record<string, unknown> = {
            $inc: { loginAttempts: 1 },
          };
          if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
            update.$set = {
              lockoutUntil: new Date(Date.now() + LOCKOUT_DURATION_MS),
            };
          }
          await User.findByIdAndUpdate(user._id, update);
          RateLimiter.recordFailure(`${ip}:${identifier}`, "login");
          await recordAuditLog({
            userId: user._id.toString(),
            userRole: (user.role as unknown as { name?: string })?.name,
            action: "LOGIN_FAILED",
            module: "auth",
            ipAddress: ip,
            success: false,
            errorMessage: `Invalid password (attempt ${nextAttempts})`,
          });
          throw new Error("Invalid username or password");
        }

        await User.findByIdAndUpdate(user._id, {
          $set: { loginAttempts: 0, lastLoginAt: new Date() },
          $unset: { lockoutUntil: 1 },
        });
        RateLimiter.reset(`${ip}:${identifier}`, "login");

        const roleDoc = user.role as unknown as { _id: unknown; name: string };
        await recordAuditLog({
          userId: user._id.toString(),
          userRole: roleDoc.name,
          action: "LOGIN_SUCCESS",
          module: "auth",
          recordId: user._id.toString(),
          recordModel: "User",
          ipAddress: ip,
          success: true,
        });

        return {
          id: user._id.toString(),
          employeeId: user.employeeId,
          username: user.username,
          email: user.email,
          role: roleDoc.name,
          roleId: String(roleDoc._id),
          department: user.department?.toString(),
          firstName: user.firstName,
          lastName: user.lastName,
          isActive: user.isActive,
          mustChangePassword: Boolean(user.mustChangePassword),
          rememberMe,
        } as unknown as import("next-auth").User;
      },
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // Cookie supports 30d remember-me; token.sessionExp enforces 8h vs 30d
  },
  cookies: {
    sessionToken: {
      name: sessionCookieName,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: useSecureCookies,
      },
    },
  },
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        const u = user as unknown as Record<string, unknown>;
        token.id = u.id as string;
        token.role = u.role as string;
        token.roleId = u.roleId as string;
        token.employeeId = u.employeeId as string;
        token.username = u.username as string;
        token.department = u.department as string | undefined;
        token.firstName = u.firstName as string;
        token.lastName = u.lastName as string;
        token.isActive = u.isActive as boolean;
        token.mustChangePassword = Boolean(u.mustChangePassword);
        token.sessionExpired = false;
        const rememberMe = Boolean(u.rememberMe);
        const maxAgeSeconds = rememberMe ? 30 * 24 * 60 * 60 : 8 * 60 * 60;
        token.sessionExp = Math.floor(Date.now() / 1000) + maxAgeSeconds;
      } else if (
        token.sessionExp &&
        Math.floor(Date.now() / 1000) > Number(token.sessionExp)
      ) {
        token.sessionExpired = true;
        delete token.id;
        delete token.role;
      } else if (trigger === "update" && session && typeof session === "object") {
        const s = session as Record<string, unknown>;
        if (typeof s.mustChangePassword === "boolean") {
          token.mustChangePassword = s.mustChangePassword;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (!token?.id || token.sessionExpired) {
        return {
          ...session,
          user: undefined as unknown as typeof session.user,
        };
      }
      if (session.user) {
        const u = session.user as Record<string, unknown>;
        u.id = (token.id as string) || token.sub;
        u.role = token.role;
        u.roleId = token.roleId;
        u.employeeId = token.employeeId;
        u.username = token.username;
        u.department = token.department;
        u.firstName = token.firstName;
        u.lastName = token.lastName;
        u.isActive = token.isActive;
        u.mustChangePassword = Boolean(token.mustChangePassword);
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  secret: process.env.NEXTAUTH_SECRET,
};
