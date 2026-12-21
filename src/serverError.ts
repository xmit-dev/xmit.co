import { useState } from "preact/hooks";
import { has, t } from "./locales/server";

// The web API returns JSON, IndieAuth can include an error_description,
// and WebAuthn and older endpoints return plain text.
export function serverError(message: string): string {
  let reason = message.trim();
  if (reason.startsWith("{")) {
    try {
      const body = JSON.parse(reason);
      const detail = body.error_description ?? body.error;
      if (typeof detail === "string") reason = detail;
    } catch {
      // Keep diagnostic text from proxies and other services intact.
    }
  }
  return has(reason) ? t(reason) : reason;
}

// Defer formatting so an error that stays on screen also changes language.
export class LocalizedError extends Error {
  constructor(private readonly translate: () => string) {
    super();
  }

  get message() {
    return this.translate();
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof LocalizedError) return error.message;
  return serverError(error instanceof Error ? error.message : String(error));
}

export function useErrorMessage() {
  const [cause, setCause] = useState<Error | string>("");
  function setError(error: unknown) {
    setCause(error instanceof Error ? error : String(error));
  }
  return [errorMessage(cause), setError] as const;
}
