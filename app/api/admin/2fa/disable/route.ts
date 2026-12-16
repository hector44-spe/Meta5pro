export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getSession, isAuthorizedAdminEmail } from "@/lib/auth";
import { withAdminAudit } from "@/lib/admin-audit";

async function postDisable2fa(_req: Request) {
  try {
    const session = await getSession();
    if (!session || session.role !== "ADMIN" || !isAuthorizedAdminEmail(session.email)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(
      { error: "Two-Factor Authentication is mandatory for administrator accounts." },
      { status: 403 },
    );
  } catch (error) {
    console.error("Disable 2FA error:", error);
    return NextResponse.json({ error: "Failed to disable 2FA" }, { status: 500 });
  }
}

export const POST = withAdminAudit("ADMIN_SECURITY", postDisable2fa);
