import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/auth.config";
import { recordAuditLog } from "@/services/audit.service";
import { getClientIp } from "@/lib/security";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (session?.user) {
      await recordAuditLog({
        userId: session.user.id,
        userRole: session.user.role,
        action: "LOGOUT",
        module: "auth",
        recordId: session.user.id,
        recordModel: "User",
        ipAddress: getClientIp(req),
        userAgent: req.headers.get("user-agent") || undefined,
        success: true,
      });
    }

    const response = NextResponse.json({
      success: true,
      message: "Logged out successfully",
    });

    response.cookies.set("next-auth.session-token", "", {
      httpOnly: true,
      path: "/",
      maxAge: 0,
    });
    response.cookies.set("__Secure-next-auth.session-token", "", {
      httpOnly: true,
      secure: true,
      path: "/",
      maxAge: 0,
    });

    return response;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Logout failed";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}
