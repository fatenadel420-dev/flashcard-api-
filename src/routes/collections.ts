
import { Router } from "express";
import { and, count, desc, eq } from "drizzle-orm";

import { db } from "../db/index.ts";
import { collections, cards } from "../db/schema.ts";

import {
  authenticate,
  type AuthRequest,
} from "../middlewares/auth.ts";

import { validate } from "../middlewares/validate.ts";

import {
  collectionIdSchema,
  createCollectionSchema,
  updateCollectionSchema,
} from "../schemas/collection.schema.ts";

const router = Router();

// All collection routes require authentication
router.use(authenticate);

// 1. Get All Collections
router.get("/", async (req, res) => {
  try {
    const authReq = req as AuthRequest;

    const result = await db
      .select({
        id: collections.id,
        userId: collections.userId,
        title: collections.title,
        cardCount: count(cards.id),
        createdAt: collections.createdAt,
      })
      .from(collections)
      .leftJoin(cards, eq(cards.collectionId, collections.id))
      .where(eq(collections.userId, authReq.userId!))
      .groupBy(collections.id)
      .orderBy(desc(collections.createdAt));

    return res.status(200).json({
      collections: result.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("Get collections error:", error);

    return res.status(500).json({
      error: "Internal server error",
    });
  }
});

// 2. Create Collection
router.post(
  "/",
  validate(createCollectionSchema),
  async (req, res) => {
    try {
      const authReq = req as AuthRequest;
      const { title } = req.body;

      const [newCollection] = await db
        .insert(collections)
        .values({
          userId: authReq.userId!,
          title,
        })
        .returning();

      if (!newCollection) {
        return res.status(500).json({
          error: "Failed to create collection",
        });
      }

      return res.status(201).json({
        collection: {
          ...newCollection,
          cardCount: 0,
          createdAt: newCollection.createdAt.toISOString(),
        },
      });
    } catch (error) {
      console.error("Create collection error:", error);

      return res.status(500).json({
        error: "Internal server error",
      });
    }
  },
);

// 3. Get Single Collection
router.get(
  "/:id",
  validate(collectionIdSchema),
  async (req, res) => {
    try {
      const authReq = req as AuthRequest;
      const collectionId = Number(req.params.id);

      const [collection] = await db
        .select({
          id: collections.id,
          userId: collections.userId,
          title: collections.title,
          cardCount: count(cards.id),
          createdAt: collections.createdAt,
        })
        .from(collections)
        .leftJoin(cards, eq(cards.collectionId, collections.id))
        .where(
          and(
            eq(collections.id, collectionId),
            eq(collections.userId, authReq.userId!),
          ),
        )
        .groupBy(collections.id)
        .limit(1);

      if (!collection) {
        return res.status(404).json({
          error: "Collection not found",
        });
      }

      return res.status(200).json({
        collection: {
          ...collection,
          createdAt: collection.createdAt.toISOString(),
        },
      });
    } catch (error) {
      console.error("Get collection error:", error);

      return res.status(500).json({
        error: "Internal server error",
      });
    }
  },
);

// 4. Update Collection
router.patch(
  "/:id",
  validate(updateCollectionSchema),
  async (req, res) => {
    try {
      const authReq = req as AuthRequest;
      const collectionId = Number(req.params.id);
      const { title } = req.body;

      const [updatedCollection] = await db
        .update(collections)
        .set({ title })
        .where(
          and(
            eq(collections.id, collectionId),
            eq(collections.userId, authReq.userId!),
          ),
        )
        .returning();

      if (!updatedCollection) {
        return res.status(404).json({
          error: "Collection not found",
        });
      }

      const [cardResult] = await db
        .select({ cardCount: count(cards.id) })
        .from(cards)
        .where(eq(cards.collectionId, collectionId));

      return res.status(200).json({
        collection: {
          ...updatedCollection,
          cardCount: cardResult?.cardCount ?? 0,
          createdAt: updatedCollection.createdAt.toISOString(),
        },
      });
    } catch (error) {
      console.error("Update collection error:", error);

      return res.status(500).json({
        error: "Internal server error",
      });
    }
  },
);

// 5. Delete Collection
router.delete(
  "/:id",
  validate(collectionIdSchema),
  async (req, res) => {
    try {
      const authReq = req as AuthRequest;
      const collectionId = Number(req.params.id);

      const [deletedCollection] = await db
        .delete(collections)
        .where(
          and(
            eq(collections.id, collectionId),
            eq(collections.userId, authReq.userId!),
          ),
        )
        .returning({
          id: collections.id,
        });

      if (!deletedCollection) {
        return res.status(404).json({
          error: "Collection not found",
        });
      }

      return res.status(200).json({
        message: "Collection deleted successfully",
      });
    } catch (error) {
      console.error("Delete collection error:", error);

      return res.status(500).json({
        error: "Internal server error",
      });
    }
  },
);

export default router;
