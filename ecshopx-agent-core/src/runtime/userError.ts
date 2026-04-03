/**
 * User-facing validation / usage errors for CLI and MCP: message only, no stack in normal handlers.
 */
export class EcshopxUserError extends Error {
  override readonly name = "EcshopxUserError";

  constructor(message: string) {
    super(message);
  }
}

export function isEcshopxUserError(e: unknown): e is EcshopxUserError {
  return e instanceof EcshopxUserError;
}
