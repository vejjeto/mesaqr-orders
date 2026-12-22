import { DomainError } from "@/core/orders";
import type { NextResponse } from "next/server";
import { ZodError } from "zod";
import { logger } from "./logger";
import { problemResponse } from "./problem-details";

export function handleRouteError(
  error: unknown,
  requestId: string,
  instance?: string,
): NextResponse {
  if (error instanceof DomainError) {
    return problemResponse({
      status: error.status,
      title: error.title,
      detail: error.message,
      code: error.code,
      requestId,
      ...(instance ? { instance } : {}),
    });
  }

  if (error instanceof ZodError) {
    return problemResponse({
      status: 400,
      title: "Validation Error",
      detail: "Request payload failed schema validation.",
      code: "VALIDATION_ERROR",
      errors: error.flatten(),
      requestId,
      ...(instance ? { instance } : {}),
    });
  }

  if (error instanceof SyntaxError) {
    return problemResponse({
      status: 400,
      title: "Invalid JSON",
      detail: "Request body could not be parsed as valid JSON.",
      code: "INVALID_JSON",
      requestId,
      ...(instance ? { instance } : {}),
    });
  }

  logger.error({ err: error, requestId, instance }, "Unhandled API error");
  return problemResponse({
    status: 500,
    title: "Internal Server Error",
    detail: "An unexpected error occurred while processing the request.",
    code: "INTERNAL_ERROR",
    requestId,
    ...(instance ? { instance } : {}),
  });
}
