
import { z } from "zod";

const idParam = z.string().regex(/^[1-9]\d*$/, "Invalid collection ID");

export const collectionIdSchema = z.object({
  params: z.object({
    id: idParam,
  }),
});

export const createCollectionSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1).max(255),
  }),
});

export const updateCollectionSchema = z.object({
  params: z.object({
    id: idParam,
  }),
  body: z.object({
    title: z.string().trim().min(1).max(255),
  }),
});
