export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { AUTH_COOKIE } from "@/lib/auth";
import { withAdminAudit } from "@/lib/admin-audit";

async function postLogout(_req: Request) {
  const response = NextResponse.json({ success: true });
  response.cookies.set({
    name: AUTH_COOKIE,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
  return response;
}

export const POST = withAdminAudit("ADMIN_SESSION", postLogout);
