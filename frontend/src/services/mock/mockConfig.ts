/**
 * Dev-only flags for the HTTP mock gateway (`src/api/mock/*`).
 *
 * Rules:
 * - Mock is ON only when NEXT_PUBLIC_USE_MOCK_DB is exactly "true"
 * - AND the app is running in local development (never production builds,
 *   never non-localhost browser hosts)
 * - Mock is never used as a fallback for timeouts, 5xx, or other API failures
 *
 * Services and components must not import or branch on these flags.
 */

function isLocalDevRuntime(): boolean {
  // Production builds / deployed servers must never serve fixtures.
  if (process.env.NODE_ENV === "production") {
    return false;
  }

  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    return host === "localhost" || host === "127.0.0.1";
  }

  // SSR during `next dev` only.
  return process.env.NODE_ENV === "development";
}

/** True only when .env.local explicitly opts in AND we are on local dev. */
export function isMockDbEnabled(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCK_DB === "true" && isLocalDevRuntime();
}

/**
 * @deprecated Prefer `isMockDbEnabled()` so the local-host check runs per request.
 * Kept for fixture helpers that only need the build-time flag shape.
 */
export const useMockDb = process.env.NEXT_PUBLIC_USE_MOCK_DB === "true";

/** Dev-only: force the mock gateway to fail (error-path testing). */
export function isForceMockErrorEnabled(): boolean {
  return (
    isMockDbEnabled() && process.env.NEXT_PUBLIC_MOCK_DB_ERROR === "true"
  );
}

/** @deprecated Prefer `isForceMockErrorEnabled()`. */
export const forceMockError = process.env.NEXT_PUBLIC_MOCK_DB_ERROR === "true";

export function throwMockError(): void {
  if (isForceMockErrorEnabled()) {
    throw new Error("Mock database API failed");
  }
}

export function mockDelay<T>(data: T, delay = 500): Promise<T> {
  return new Promise((resolve) => {
    globalThis.setTimeout(() => resolve(data), delay);
  });
}

export function mockSleep(delay = 200): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, delay);
  });
}
