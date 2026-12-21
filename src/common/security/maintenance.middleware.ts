import type { NextFunction, Request, Response } from 'express';
import { ErrorCode } from '../filters/error-codes.js';

/** Still answered during maintenance: none of these touch the database. */
const OPEN = /^\/api\/v1\/(health|app-config|legal)(\/|$)/;

/**
 * With MAINTENANCE=1 every API call answers 503, so nothing is written while the database is copied to another project.
 * Stripe sends its webhooks again after a 503, so no payment is missed. The website and the API docs stay up.
 */
export function maintenance(on: boolean) {
  return (request: Request, response: Response, next: NextFunction): void => {
    if (!on || !request.path.startsWith('/api/v1/') || OPEN.test(request.path)) {
      next();
      return;
    }
    response.setHeader('Retry-After', '600');
    response.status(503).json({
      statusCode: 503,
      code: ErrorCode.MAINTENANCE,
      message: 'Clara is being updated. Please try again shortly.',
      details: [],
      requestId: request.header('x-request-id') ?? '',
    });
  };
}
