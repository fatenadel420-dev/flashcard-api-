
import type { Response, NextFunction } from "express";
import { and, eq } from "drizzle-orm";

import { db } from "../db/index.ts";
import { collections } from "../db/schema.ts";
import type { AuthRequest } from "./auth.ts";

export async function authorizeCollection(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.userId;
    const collectionId = Number(req.params.id);

    if (!userId) {
      return res.status(401).json({
        error: "Authentication required",
      });
    }

    const [collection] = await db
      .select({ id: collections.id })
      .from(collections)
      .where(
        and(
          eq(collections.id, collectionId),
          eq(collections.userId, userId),
        ),
      )
      .limit(1);

    if (!collection) {
      return res.status(404).json({
        error: "Collection not found",
      });
    }

    return next();
  } catch (error) {
    console.error("Authorization error:", error);

    return res.status(500).json({
      error: "Internal server error",
    });
  }
}

    