/** An expected application rejection that an HTTP adapter can safely expose. */
export class ApplicationError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "ApplicationError";
    this.status = status;
  }
}
export function reject(message: string, status = 400): never {
  throw new ApplicationError(message, status);
}
