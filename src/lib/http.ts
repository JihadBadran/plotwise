import { NextResponse } from "next/server";
import type { z } from "zod";

export interface ApiError {
  error: { code: string; message: string; fields?: Record<string, string> };
}

export function badRequest(error: z.ZodError): NextResponse<ApiError> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[issue.path.join(".") || "body"] ??= issue.message;
  return NextResponse.json(
    { error: { code: "invalid_request", message: "Request validation failed.", fields } },
    { status: 400 },
  );
}

export function serverError(context: string, err: unknown): NextResponse<ApiError> {
  console.error(`[${context}]`, err);
  return NextResponse.json(
    { error: { code: "internal_error", message: "Something went wrong handling this request." } },
    { status: 500 },
  );
}

/** Validate our own response before sending it: a schema bug is a 500, not bad data. */
export function validated<T>(schema: z.ZodType<T>, data: unknown): NextResponse<T> {
  return NextResponse.json(schema.parse(data));
}

export function invalidJson(): NextResponse<ApiError> {
  return apiError(400, "invalid_json", "Request body must be JSON.");
}

export function apiError(status: number, code: string, message: string): NextResponse<ApiError> {
  return NextResponse.json({ error: { code, message } }, { status });
}

export const invalidArea = () =>
  apiError(400, "invalid_area", "The area is not a valid polygon (its outline may cross itself).");

/**
 * Wrap a POST handler: parse JSON, validate it with Zod, turn anything
 * unexpected into a logged 500 with no internals in the response.
 */
export function postHandler<S extends z.ZodType>(
  context: string,
  schema: S,
  handle: (body: z.infer<S>) => Promise<NextResponse>,
) {
  return async (request: Request): Promise<NextResponse> => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return invalidJson();
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) return badRequest(parsed.error);
    try {
      return await handle(parsed.data);
    } catch (err) {
      return serverError(context, err);
    }
  };
}

/** Wrap a GET handler whose input is the query string. */
export function getHandler<S extends z.ZodType>(
  context: string,
  schema: S,
  handle: (query: z.infer<S>) => Promise<NextResponse>,
) {
  return async (request: Request): Promise<NextResponse> => {
    const parsed = schema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) return badRequest(parsed.error);
    try {
      return await handle(parsed.data);
    } catch (err) {
      return serverError(context, err);
    }
  };
}
