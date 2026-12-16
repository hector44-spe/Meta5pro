import crypto from "node:crypto";
import { clientIp, getSession } from "@/lib/auth";
import { audit } from "@/lib/ledger";
import { prisma } from "@/lib/prisma";

type AnyRouteHandler = (...args: any[]) => Promise<Response>;

const SENSITIVE_KEY = /password|secret|token|pin|code|receipt|address|image|picture|file|data/i;

function safeValue(value: unknown, depth = 0): unknown {
  if (depth > 3) return "[TRUNCATED]";
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => safeValue(item, depth + 1));
  if (!value || typeof value !== "object") {
    return typeof value === "string" && value.length > 300 ? `${value.slice(0, 300)}…` : value;
  }
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .slice(0, 40)
      .map(([key, item]) => [key, SENSITIVE_KEY.test(key) ? "[REDACTED]" : safeValue(item, depth + 1)]),
  );
}

async function readSafeBody(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.includes("application/json")) return {};
  const size = Number(request.headers.get("content-length") || 0);
  if (size > 64_000) return { body: "[TOO_LARGE]" };
  const value = await request.clone().json().catch(() => null);
  return value && typeof value === "object" && !Array.isArray(value)
    ? safeValue(value) as Record<string, unknown>
    : {};
}

function actionName(scope: string, operation: unknown, ok: boolean): string {
  const normalizedOperation = String(operation || "ACTION")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();
  return `${scope}_${normalizedOperation}_${ok ? "SUCCEEDED" : "FAILED"}`.slice(0, 120);
}

/**
 * Adds an immutable success/failure audit record around an admin mutation.
 * Investor calls to mixed routes are deliberately ignored.
 */
export function withAdminAudit<H extends AnyRouteHandler>(scope: string, handler: H): H {
  const wrapped = async (...args: Parameters<H>): Promise<Response> => {
    const request = args[0] as Request;
    const session = await getSession();
    const body = await readSafeBody(request);
    const requestId = crypto.randomUUID();
    const startedAt = Date.now();
    let response: Response;

    try {
      response = await handler(...args);
    } catch (error) {
      response = Response.json({ error: "Internal server error" }, { status: 500 });
      console.error(`${scope} handler failed:`, error);
    }

    if (session?.role === "ADMIN") {
      const url = new URL(request.url);
      const pathUserId = url.pathname.match(/\/users\/([^/]+)/)?.[1];
      const targetUserId = typeof body.userId === "string"
        ? body.userId
        : typeof body.targetUserId === "string"
          ? body.targetUserId
          : pathUserId;
      const operation = body.action || `${request.method}_${url.pathname.split("/").filter(Boolean).at(-1) || "action"}`;
      const details = JSON.stringify({
        requestId,
        actor: session.email,
        method: request.method,
        path: url.pathname,
        status: response.status,
        durationMs: Date.now() - startedAt,
        input: body,
      }).slice(0, 4000);

      await audit(
        prisma,
        session.userId,
        actionName(scope, operation, response.ok),
        clientIp(request),
        details,
        targetUserId,
      ).catch((error: unknown) => console.error("Admin audit write failed:", { scope, requestId, error }));
    }

    return response;
  };
  return wrapped as H;
}
