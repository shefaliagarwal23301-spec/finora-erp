import type { NextFunction, Request, Response } from 'express';
import { forbidden } from '../lib/errors.js';
import type { Role } from '../types.js';

/** Allows the request only for the given roles. Read endpoints are open to all members. */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const role = req.auth?.role;
    if (!role || !roles.includes(role)) {
      return next(forbidden(`Role ${role ?? 'unknown'} cannot perform this action`));
    }
    next();
  };
}

/** Allows the request only when the user's role grants module:action. */
export function requirePermission(module: string, action: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const key = `${module}:${action}`;
    if (!req.auth?.permissionKeys.includes(key)) {
      return next(forbidden(`You do not have permission to ${action} ${module}`));
    }
    next();
  };
}
