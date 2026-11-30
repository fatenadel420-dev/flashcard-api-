
import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export interface AuthRequest extends Request {
  userId?: number;
}

export function authenticate(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  const token = authHeader.slice(7);

  if (!token) {
    return res.status(401).json({
      error: "Token is missing",
    });
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET!,
    );

    if (
      typeof decoded !== "object" ||
      !("userId" in decoded) ||
      typeof decoded.userId !== "number"
    ) {
      return res.status(401).json({
        error: "Invalid token payload",
      });
    }

    req.userId = decoded.userId;

    return next();
  } catch {
    return res.status(401).json({
      error: "Invalid or expired token",
    });
  }
}
