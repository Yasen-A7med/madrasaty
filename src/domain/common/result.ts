import { createAppError, type AppError, type CreateErrorOptions, type DomainErrorCode } from "./errors";

export type ActionResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: AppError };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function err<T = never>(
  code: DomainErrorCode,
  message: string,
  options?: CreateErrorOptions
): ActionResult<T> {
  return {
    ok: false,
    error: createAppError(code, message, options),
  };
}
