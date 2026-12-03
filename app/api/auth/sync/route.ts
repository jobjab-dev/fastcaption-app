import { NextResponse } from "next/server";
import { ensureUserExists } from "@/app/lib/auth-helpers";

/**
 * POST /api/auth/sync
 * Called by the client-side callback to ensure the authenticated user exists in DB.
 */
export async function POST() {
  try {
    const user = await ensureUserExists();
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/auth/sync] Error:", error);
    return NextResponse.json({ ok: false, error: "sync_failed" }, { status: 500 });
  }
}
