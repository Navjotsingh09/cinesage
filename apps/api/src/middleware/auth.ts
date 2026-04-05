import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { AppError } from "./errorHandler";

export interface AuthRequest extends Request {
  userId?: string;
}

export function authenticate(req: AuthRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    return next(new AppError(401, "Authentication required"));
  }

  const token = authHeader.slice(7);

  try {
    const secret = process.env.NEXTAUTH_SECRET;
    if (!secret) {
      return next(new AppError(500, "Auth configuration error"));
    }

    const decoded = jwt.verify(token, secret) as { sub: string };
    req.userId = decoded.sub;
    next();
  } catch {
    next(new AppError(401, "Invalid or expired token"));
  }
}

export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    return next();
  }

  const token = authHeader.slice(7);

  try {
    const secret = process.env.NEXTAUTH_SECRET;
    if (secret) {
      const decoded = jwt.verify(token, secret) as { sub: string };
      req.userId = decoded.sub;
    }
  } catch {
    // Ignore invalid tokens for optional auth
  }

  next();
}
