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
  return NextResponse.json(
    { error: { code: "invalid_json", message: "Request body must be JSON." } },
    { status: 400 },
  );
}
