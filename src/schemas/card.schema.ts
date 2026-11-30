
import { z } from "zod";

const idParam = z.string().regex(/^[1-9]\d*$/, "Invalid ID");

export const cardParamsSchema = z.object({
  params: z.object({
    id: idParam,
  }),
});

export const cardIdParamsSchema = z.object({
  params: z.object({
    id: idParam,
    cardId: idParam,
  }),
});

export const createCardSchema = z.object({
  params: z.object({
    id: idParam,
  }),
  body: z.object({
    frontText: z.string().trim().min(1).max(1000),
    backText: z.string().trim().min(1).max(1000),
  }),
});

export const updateCardSchema = z.object({
  params: z.object({
    id: idParam,
    cardId: idParam,
  }),
  body: z.object({
    frontText: z.string().trim().min(1).max(1000).optional(),
    backText: z.string().trim().min(1).max(1000).optional(),
    removeFrontImage: z.string().optional(),
    removeBackImage: z.string().optional(),
  })
});
