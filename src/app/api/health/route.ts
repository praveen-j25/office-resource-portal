import { NextResponse } from "next/server";
import dbConnect, { mongoose } from "@/lib/db/mongodb";
import "@/models";
import User from "@/models/User";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();
  try {
    await dbConnect();
    const db = mongoose.connection.db;
    if (!db) {
      return NextResponse.json(
        { ok: false, status: "disconnected", error: "Database handle unavailable" },
        { status: 503 },
      );
    }

    await db.command({ ping: 1 });
    const [activeUsers, totalUsers] = await Promise.all([
      User.countDocuments({ isActive: true }),
      User.countDocuments({}),
    ]);

    return NextResponse.json({
      ok: true,
      status: "connected",
      latencyMs: Date.now() - startedAt,
      database: db.databaseName,
      users: { total: totalUsers, active: activeUsers },
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Database health check failed";
    return NextResponse.json(
      {
        ok: false,
        status: "error",
        latencyMs: Date.now() - startedAt,
        error: message,
      },
      { status: 503 },
    );
  }
}
