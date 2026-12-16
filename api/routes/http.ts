import type { Context } from "hono";
import type { ZodType } from "zod";
import { authenticateRequest, type AuthenticatedRequest } from "../auth/session-service";
import { canAccess, type AuthAction, type AuthUser, type Resource } from "../../server/authz";

export type HttpStatus = 400 | 401 | 403 | 404 | 409 | 412 | 413 | 429 | 500 | 503;

export class HttpError extends Error {
  constructor(public status: HttpStatus, message: string, public details?: Record<string, unknown>) {
    super(message);
  }
}

export async function handle(c: Context, handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof HttpError) {
      const retryAfter = error.details?.retryAfterSeconds;
      if (typeof retryAfter === "number") c.header("Retry-After", String(retryAfter));
      return c.json({ error: error.message, ...error.details }, error.status);
    }
    throw error;
  }
}

export async function jsonInput<T>(c: Context, schema: ZodType<T>): Promise<T> {
  const body = await c.req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, "INVALID_INPUT", { issues: parsed.error.issues.map((issue) => ({ path: issue.path, message: issue.message })) });
  }
  return parsed.data;
}

export function queryInput<T>(c: Context, schema: ZodType<T>): T {
  const parsed = schema.safeParse(Object.fromEntries(new URL(c.req.url).searchParams));
  if (!parsed.success) {
    throw new HttpError(400, "INVALID_INPUT", { issues: parsed.error.issues.map((issue) => ({ path: issue.path, message: issue.message })) });
  }
  return parsed.data;
}

export async function requireUser(c: Context): Promise<AuthenticatedRequest> {
  const auth = await authenticateRequest(c.req.raw);
  if (!auth) throw new HttpError(401, "AUTH_REQUIRED");
  if (auth.user.status !== "active") throw new HttpError(403, "ACCOUNT_NOT_ACTIVE");
  return auth;
}

export function assertAccess(user: AuthUser, action: AuthAction, resource: Resource): void {
  if (!canAccess(user, action, resource)) throw new HttpError(403, "NO_ACCESS");
}
