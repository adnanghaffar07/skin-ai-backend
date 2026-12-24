/** A failed call to the Clara API or to Supabase, with a message that is fit to show on screen. */
export class ApiError extends Error {
  status: number;
  code: string;
  requestId?: string;
  /** Names of the fields the server complained about, when it says so. */
  details: unknown[];

  constructor(status: number, code: string, message: string, requestId?: string, details: unknown[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }

  /** True when the phone could not reach the server at all (no internet, wrong address, timed out). */
  get isNetwork() {
    return this.status === 0;
  }
}

export const NETWORK_MESSAGE = 'Can’t reach the server. Check your internet connection and try again.';
