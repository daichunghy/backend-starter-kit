export interface FieldError { field: string; message: string }
export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public errors: FieldError[] = []) {
    super(message);
  }
}
export const badRequest = (m = "Bad request", e: FieldError[] = []) => new AppError(400, "BAD_REQUEST", m, e);
export const unauthorized = (m = "Unauthorized") => new AppError(401, "UNAUTHORIZED", m);
export const forbidden = (m = "Forbidden") => new AppError(403, "FORBIDDEN", m);
export const notFound = (m = "Not found") => new AppError(404, "NOT_FOUND", m);
export const conflict = (m = "Conflict") => new AppError(409, "CONFLICT", m);
export const validationError = (e: FieldError[]) => new AppError(422, "VALIDATION_ERROR", "Validation failed", e);
export const tooMany = (m = "Too many requests") => new AppError(429, "RATE_LIMITED", m);
