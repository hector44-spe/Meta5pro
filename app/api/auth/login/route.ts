import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  verifyPassword,
  signToken,
  sign2FaTempToken,
  AUTH_COOKIE,
  isAuthorizedAdminEmail,
  rateLimited,
  clearRateLimit,
  clientIp,
} from "@/lib/auth";
import { z } from "zod";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

// A fixed bcrypt hash keeps unknown-account and wrong-password paths comparable.
const DUMMY_PASSWORD_HASH = "$2b$12$ykv6QjM8AXN0gMvvh76JAO0.7ssJsxHq8O8HzzB1eSRZyp4edJq6G";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Validation failed" },
        { status: 400 },
      );
    }

    const { email, password } = parsed.data;

    const ip = clientIp(req);
    const normalizedEmail = email.toLowerCase();
    const limitKey = `login:${ip}:${normalizedEmail}`;
    const limited = await Promise.all([
      rateLimited(limitKey, 5),
      rateLimited(`login-ip:${ip}`, 30),
      rateLimited(`login-account:${normalizedEmail}`, 10),
    ]);
    if (limited.some(Boolean)) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait 15 minutes and try again." },
        { status: 429 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { wallet: true },
    });

    const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !valid) {
      if (user?.role === "ADMIN" && isAuthorizedAdminEmail(user.email)) {
        await prisma.activityLog.create({
          data: {
            userId: user.id,
            action: "ADMIN_LOGIN_FAILED",
            ipAddress: ip,
            details: `Failed administrator password attempt for ${user.email}`,
          },
        }).catch((error) => console.error("Failed to record admin login attempt:", error));
      }
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 },
      );
    }

    if (user.status === "SUSPENDED") {
      return NextResponse.json(
        { error: "This account has been suspended. Please contact support." },
        { status: 403 },
      );
    }

    if (user.status !== "ACTIVE" && user.status !== "FROZEN") {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 },
      );
    }

    clearRateLimit(limitKey);

    // Authorized administrators must complete 2FA before receiving an admin session.
    if (user.role === "ADMIN") {
      const isAuthorized = isAuthorizedAdminEmail(user.email);
      if (!isAuthorized) {
        // Demote in database in background if unauthorized
        await prisma.user.update({
          where: { id: user.id },
          data: { role: "INVESTOR", tokenVersion: { increment: 1 } },
        });
      } else if (user.twoFactorEnabled && user.twoFactorSecret) {
        await prisma.activityLog.create({
          data: {
            userId: user.id,
            action: "ADMIN_LOGIN_PASSWORD_VERIFIED",
            ipAddress: ip,
            details: `Administrator ${user.email} passed password verification; 2FA challenge issued`,
          },
        });
        const tempToken = sign2FaTempToken({
          userId: user.id,
          email: user.email,
          role: "ADMIN",
          needsSetup: false,
        });
        return NextResponse.json({
          success: true,
          requires2FA: true,
          tempToken,
          message: "Two-Factor Authentication required.",
        });
      } else {
        await prisma.activityLog.create({
          data: {
            userId: user.id,
            action: "ADMIN_LOGIN_PASSWORD_VERIFIED",
            ipAddress: ip,
            details: `Administrator ${user.email} passed password verification; mandatory 2FA setup issued`,
          },
        });
        const tempToken = sign2FaTempToken({
          userId: user.id,
          email: user.email,
          role: "ADMIN",
          needsSetup: true,
        });
        return NextResponse.json({
          success: true,
          requires2FASetup: true,
          tempToken,
          message: "Two-Factor Authentication setup is required for administrators.",
        });
      }
    }

    const effectiveRole = user.role === "ADMIN" ? "INVESTOR" : user.role;

    const token = signToken({
      userId: user.id,
      email: user.email,
      role: effectiveRole,
      username: user.username,
      status: user.status as "ACTIVE" | "SUSPENDED" | "FROZEN",
      tokenVersion: user.tokenVersion,
      twoFactorRequired: false,
      twoFactorVerified: false,
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: effectiveRole,
        status: user.status,
        wallet: user.wallet,
      },
    });

    response.cookies.set({
      name: AUTH_COOKIE,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });

    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Internal server error during login" },
      { status: 500 },
    );
  }
}
