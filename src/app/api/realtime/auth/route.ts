import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/auth.config";
import { getAblyRestClient } from "@/lib/realtime/ably";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json(
      { success: false, error: "Authentication required" },
      { status: 401 },
    );
  }

  const ably = getAblyRestClient();
  if (!ably) {
    return NextResponse.json(
      { success: false, disabled: true, error: "Real-time service not configured" },
      { status: 200 },
    );
  }

  const user = session.user;
  const capability: Record<string, ("subscribe" | "presence")[]> = {
    [`user:${user.id}`]: ["subscribe"],
  };

  // Strict channel segregation: employees NEVER receive financial or org-wide channels
  if (user.role === "super_admin") {
    capability["md:updates"] = ["subscribe"];
  } else if (user.role === "admin") {
    capability["admin:updates"] = ["subscribe"];
  }

  try {
    const tokenRequest = await ably.auth.createTokenRequest({
      clientId: user.id,
      capability: JSON.stringify(capability),
    });

    return NextResponse.json(tokenRequest);
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to create realtime token";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}
