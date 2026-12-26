/**
 * Verifies Origin header against allowed app origin for cookie-authenticated mutations.
 * Returns true if the request has a matching origin (or no Origin header for non-browser callers
 * when explicitly permitted).
 */
export function isAllowedOrigin(
  originHeader: string | null,
  expectedAppUrl: string | undefined,
  options: { allowMissingOrigin?: boolean } = {}
): boolean {
  if (!originHeader) {
    return Boolean(options.allowMissingOrigin);
  }
  if (!expectedAppUrl) {
    return false;
  }

  try {
    const reqOrigin = new URL(originHeader).origin;
    const expectedOrigin = new URL(expectedAppUrl).origin;
    return reqOrigin === expectedOrigin;
  } catch {
    return false;
  }
}
