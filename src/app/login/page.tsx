"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { signIn, getSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertTriangle,
  Building2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Boxes,
  BarChart3,
  UserPlus,
} from "lucide-react";

function getRoleDefaultDashboard(role?: string): string {
  if (role === "super_admin") return "/md/dashboard";
  if (role === "admin") return "/admin/dashboard";
  if (role === "employee") return "/employee/dashboard";
  return "";
}

function getSafeCallbackUrl(rawUrl: string | null, role: string): string | null {
  if (!rawUrl || !rawUrl.startsWith("/") || rawUrl.startsWith("//")) return null;
  if (role === "super_admin" && rawUrl.startsWith("/md")) return rawUrl;
  if (role === "admin" && rawUrl.startsWith("/admin")) return rawUrl;
  if (role === "employee" && rawUrl.startsWith("/employee")) return rawUrl;
  return null;
}

export default function LoginPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errParam = params.get("error");
    if (!errParam) return;
    const t = setTimeout(() => {
      setError(
        errParam === "CredentialsSignin"
          ? "Invalid username or password"
          : errParam,
      );
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    const formData = new FormData(e.currentTarget);
    const username = String(formData.get("username") || "").trim();
    const password = String(formData.get("password") || "");

    try {
      const res = await signIn("credentials", {
        username,
        password,
        rememberMe: String(rememberMe),
        redirect: false,
      });

      if (!res || res.error) {
        const msg =
          res?.error === "CredentialsSignin"
            ? "Invalid username or password"
            : res?.error || "Invalid username or password";
        setError(msg);
        setIsLoading(false);
        return;
      }

      const session = await getSession();
      const role = session?.user?.role;
      const defaultPath = getRoleDefaultDashboard(role);

      if (!role || !defaultPath) {
        setError("Unable to determine account role");
        setIsLoading(false);
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const target =
        getSafeCallbackUrl(params.get("callbackUrl"), role) || defaultPath;
      window.location.assign(target);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed");
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50">
      {/* Left Enterprise Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-slate-900 via-[#1e3a8a] to-blue-900 text-white p-12">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 border border-white/20">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight">OfficePortal</div>
            <div className="text-xs text-blue-200">Enterprise Resource Suite</div>
          </div>
        </div>

        <div className="space-y-6 max-w-md">
          <h1 className="text-3xl font-bold leading-tight">
            Centralized Office Resource, Inventory &amp; Procurement Portal
          </h1>
          <p className="text-sm text-blue-100/90 leading-relaxed">
            Streamline internal product requests, vendor GST procurement, private invoice archiving, IT asset warranties, and real-time executive visibility.
          </p>

          <div className="grid gap-3 pt-2">
            <div className="flex items-start gap-3 rounded-xl bg-white/10 border border-white/15 p-3.5">
              <ShieldCheck className="h-5 w-5 text-emerald-300 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold">Role-Based Access Control</div>
                <div className="text-xs text-blue-100/80">
                  Dedicated MD read-only executive portal, Admin operations, and Employee self-service.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl bg-white/10 border border-white/15 p-3.5">
              <Boxes className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold">Transactional Stock &amp; IT Assets</div>
                <div className="text-xs text-blue-100/80">
                  Atomic stock movements, batch expiry blocking, and serialized warranty tracking.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl bg-white/10 border border-white/15 p-3.5">
              <BarChart3 className="h-5 w-5 text-sky-300 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold">Live Analytics &amp; Audit Exports</div>
                <div className="text-xs text-blue-100/80">
                  Real-time expenditure insights with instant PDF and Excel reporting.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="text-xs text-blue-200/80">
          Internal Corporate Operations · Encrypted Sessions · Full Audit Trail
        </div>
      </div>

      {/* Right Sign-In Card */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <Card className="w-full max-w-[430px] shadow-xl border-slate-200/90 bg-white overflow-hidden">
          <CardHeader className="space-y-2 pb-6 pt-7 px-7 border-b border-slate-100 bg-white">
            <div className="flex items-center gap-2.5 lg:hidden mb-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-white">
                <Building2 className="h-5 w-5" />
              </div>
              <span className="font-bold text-slate-900">OfficePortal</span>
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight text-slate-900">
              Sign in to your account
            </CardTitle>
            <CardDescription className="text-slate-500">
              Enter your assigned corporate username or email to continue
            </CardDescription>
          </CardHeader>

          <CardContent className="p-7 space-y-5">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2.5 rounded-lg bg-red-50 px-4 py-3 text-sm text-destructive border border-red-200"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username" className="text-slate-700 font-medium">
                  Username or Email
                </Label>
                <Input
                  id="username"
                  name="username"
                  autoComplete="username"
                  placeholder="e.g. md1, admin1, emp1@company.local"
                  className="h-11 bg-slate-50/70 focus-visible:bg-white"
                  required
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-slate-700 font-medium">
                    Password
                  </Label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="h-11 pr-10 bg-slate-50/70 focus-visible:bg-white"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <label
                htmlFor="remember-me"
                className="flex items-center space-x-2 text-sm text-slate-600 cursor-pointer pt-1"
              >
                <input
                  id="remember-me"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                />
                <span>Keep me signed in for 30 days</span>
              </label>

              <Button
                type="submit"
                className="w-full h-11 font-semibold shadow-sm"
                disabled={isLoading}
              >
                <Lock className="h-4 w-4 mr-2" />
                {isLoading ? "Authenticating..." : "Sign In Securely"}
              </Button>
            </form>
          </CardContent>

          <CardFooter className="bg-slate-50 border-t border-slate-100 px-7 py-4 flex-col gap-2">
            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-600">
              <span>New employee onboarding?</span>
              <Link
                href="/signup"
                className="inline-flex items-center font-semibold text-primary hover:underline"
              >
                <UserPlus className="h-3.5 w-3.5 mr-1" /> Account Access Policy
              </Link>
            </div>
            <p className="text-[11px] text-slate-500 text-center">
              Authorized personnel only. All login attempts and operations are audited.
            </p>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
