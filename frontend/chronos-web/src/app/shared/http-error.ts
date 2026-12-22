// The API reports a rejected request as a plain string body (Results.BadRequest(result.Error)),
// which HttpErrorResponse carries in `error`. Anything else found there -- a ProgressEvent when
// there's no connection, null for a 403 or 500 without a body -- isn't readable, so the caller's
// own fallback text is shown instead.
export function errorMessage(response: { error?: unknown } | null | undefined, fallback: string): string {
  const body = response?.error;
  return typeof body === 'string' && body ? body : fallback;
}
