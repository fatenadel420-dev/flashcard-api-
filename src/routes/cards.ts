
import { Router } from "express";
import { and, eq } from "drizzle-orm";
import { unlink } from "node:fs/promises";
import path from "node:path";

import { db } from "../db/index.ts";
import { cards, collections } from "../db/schema.ts";

import {
  authenticate,
  type AuthRequest,
} from "../middlewares/auth.ts";

import { validate } from "../middlewares/validate.ts";
import { uploadCardsImages } from "../middlewares/upload.ts";

import {
  cardParamsSchema,
  cardIdParamsSchema,
  createCardSchema,
  updateCardSchema,
} from "../schemas/card.schema.ts";

const router = Router({ mergeParams: true });


router.use(authenticate);

type UploadedFiles = {
  [fieldname: string]: Express.Multer.File[];
};

function getUploadedFile(
  req: AuthRequest,
  fieldName: string,
): Express.Multer.File | undefined {
  const files = req.files as UploadedFiles | undefined;
  return files?.[fieldName]?.[0];
}

function getImageUrl(file?: Express.Multer.File): string | null {
  return file ? `/uploads/${file.filename}` : null;
}

async function deleteImage(imageUrl: string | null) {
  if (!imageUrl) return;

  const filename = path.basename(imageUrl);
  const imagePath = path.resolve(process.cwd(), "uploads", filename);

  try {
    await unlink(imagePath);
  } catch (error) {
    console.error("Could not delete image:", error);
  }
}

async function deleteUploadedFiles(req: AuthRequest) {
  const frontImage = getUploadedFile(req, "frontImage");
  const backImage = getUploadedFile(req, "backImage");

  await Promise.all([
    deleteImage(getImageUrl(frontImage)),
    deleteImage(getImageUrl(backImage)),
  ]);
}

// 1. Get all cards in a collection
router.get(
  "/",
  validate(cardParamsSchema),
  async (req, res) => {
    try {
      const authReq = req as AuthRequest;
      const collectionId = Number(req.params.id);

      const [collection] = await db
        .select({ id: collections.id })
        .from(collections)
        .where(
          and(
            eq(collections.id, collectionId),
            eq(collections.userId, authReq.userId!),
          ),
        )
        .limit(1);

      if (!collection) {
        return res.status(404).json({
          error: "Collection not found",
        });
      }

      const result = await db
        .select()
        .from(cards)
        .where(eq(cards.collectionId, collectionId))
        .orderBy(cards.createdAt);

      return res.status(200).json({
        cards: result.map((card) => ({
          ...card,
          createdAt: card.createdAt.toISOString(),
          updatedAt: card.updatedAt.toISOString(),
        })),
      });
    } catch (error) {
      console.error("Get cards error:", error);

      return res.status(500).json({
        error: "Internal server error",
      });
    }
  },
);

// 2. Create a card
router.post(
  "/",
  uploadCardsImages,
  validate(createCardSchema),
  async (req, res) => {
    const authReq = req as AuthRequest;

    try {
      const collectionId = Number(req.params.id);

      const [collection] = await db
        .select({ id: collections.id })
        .from(collections)
        .where(
          and(
            eq(collections.id, collectionId),
            eq(collections.userId, authReq.userId!),
          ),
        )
        .limit(1);

      if (!collection) {
        await deleteUploadedFiles(authReq);

        return res.status(404).json({
          error: "Collection not found",
        });
      }

      const frontImage = getUploadedFile(authReq, "frontImage");
      const backImage = getUploadedFile(authReq, "backImage");

      const [newCard] = await db
        .insert(cards)
        .values({
          collectionId,
          frontText: req.body.frontText,
          backText: req.body.backText,
          frontImageUrl: getImageUrl(frontImage),
          backImageUrl: getImageUrl(backImage),
        })
        .returning();

      if (!newCard) {
        await deleteUploadedFiles(authReq);

        return res.status(500).json({
          error: "Failed to create card",
        });
      }

      return res.status(201).json({
        card: {
          ...newCard,
          createdAt: newCard.createdAt.toISOString(),
          updatedAt: newCard.updatedAt.toISOString(),
        },
      });
    } catch (error) {
      await deleteUploadedFiles(authReq);

      console.error("Create card error:", error);

      return res.status(500).json({
        error: "Internal server error",
      });
    }
  },
);

// 3. Update a card
router.patch(
  "/:cardId",
  uploadCardsImages,
  validate(updateCardSchema),
  async (req, res) => {
    const authReq = req as AuthRequest;

    try {
      const collectionId = Number(req.params.id);
      const cardId = Number(req.params.cardId);

      const [collection] = await db
        .select({ id: collections.id })
        .from(collections)
        .where(
          and(
            eq(collections.id, collectionId),
            eq(collections.userId, authReq.userId!),
          ),
        )
        .limit(1);

      if (!collection) {
        await deleteUploadedFiles(authReq);

        return res.status(404).json({
          error: "Collection not found",
        });
      }

      const [existingCard] = await db
        .select()
        .from(cards)
        .where(
          and(
            eq(cards.id, cardId),
            eq(cards.collectionId, collectionId),
          ),
        )
        .limit(1);

      if (!existingCard) {
        await deleteUploadedFiles(authReq);

        return res.status(404).json({
          error: "Card not found",
        });
      }

      const frontImage = getUploadedFile(authReq, "frontImage");
      const backImage = getUploadedFile(authReq, "backImage");

      const updates: Partial<typeof cards.$inferInsert> = {
        updatedAt: new Date(),
      };

      if (typeof req.body.frontText === "string") {
        updates.frontText = req.body.frontText;
      }

      if (typeof req.body.backText === "string") {
        updates.backText = req.body.backText;
      }

      if (frontImage) {
        updates.frontImageUrl = getImageUrl(frontImage);
      } else if (req.body.removeFrontImage === "true") {
        updates.frontImageUrl = null;
      }

      if (backImage) {
        updates.backImageUrl = getImageUrl(backImage);
      } else if (req.body.removeBackImage === "true") {
        updates.backImageUrl = null;
      }

      const [updatedCard] = await db
        .update(cards)
        .set(updates)
        .where(
          and(
            eq(cards.id, cardId),
            eq(cards.collectionId, collectionId),
          ),
        )
        .returning();

      if (!updatedCard) {
        await deleteUploadedFiles(authReq);

        return res.status(404).json({
          error: "Card not found",
        });
      }

      if (
        frontImage ||
        req.body.removeFrontImage === "true"
      ) {
        await deleteImage(existingCard.frontImageUrl);
      }

      if (
        backImage ||
        req.body.removeBackImage === "true"
      ) {
        await deleteImage(existingCard.backImageUrl);
      }

      return res.status(200).json({
        card: {
          ...updatedCard,
          createdAt: updatedCard.createdAt.toISOString(),
          updatedAt: updatedCard.updatedAt.toISOString(),
        },
      });
    } catch (error) {
      await deleteUploadedFiles(authReq);

      console.error("Update card error:", error);

      return res.status(500).json({
        error: "Internal server error",
      });
    }
  },
);

// 4. Delete a card
router.delete(
  "/:cardId",
  validate(cardIdParamsSchema),
  async (req, res) => {
    try {
      const authReq = req as AuthRequest;
      const collectionId = Number(req.params.id);
      const cardId = Number(req.params.cardId);

      const [collection] = await db
        .select({ id: collections.id })
        .from(collections)
        .where(
          and(
            eq(collections.id, collectionId),
            eq(collections.userId, authReq.userId!),
          ),
        )
        .limit(1);

      if (!collection) {
        return res.status(404).json({
          error: "Collection not found",
        });
      }

      const [deletedCard] = await db
        .delete(cards)
        .where(
          and(
            eq(cards.id, cardId),
            eq(cards.collectionId, collectionId),
          ),
        )
        .returning();

      if (!deletedCard) {
        return res.status(404).json({
          error: "Card not found",
        });
      }

      await Promise.all([
        deleteImage(deletedCard.frontImageUrl),
        deleteImage(deletedCard.backImageUrl),
      ]);

      return res.status(200).json({
        message: "Card deleted successfully",
      });
    } catch (error) {
      console.error("Delete card error:", error);

      return res.status(500).json({
        error: "Internal server error",
      });
    }
  },
);

export default router;
