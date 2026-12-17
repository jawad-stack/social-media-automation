import { NotFoundError } from '../utils/errors.js';

/**
 * Catch-all middleware for unmatched API routes.
 */
export function notFoundHandler(req, _res, next) {
  next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND'));
}
