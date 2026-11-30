import path from "node:path";
import express, { type ErrorRequestHandler, type Express } from "express";
import "./db/index.ts";
import authRouter from "./routes/auth.ts";
import collectionsRouter from "./routes/collections.ts";
import cardsRouter from "./routes/cards.ts";



export function createApp(): Express {
  const app = express();

  app.use(express.json());
  app.use("/api/auth", authRouter);
  app.use("/api/collections", collectionsRouter);
  app.use("/api/collections/:id/cards", cardsRouter);

  app.use((req, _res, next) => {
    console.log(new Date().toLocaleString(), req.method, req.url);
    next();
  });

  app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));
  app.use(express.static(path.resolve(process.cwd(), "public")));


  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error("Unhandled error:", err);
    res.status(500).json({ error: "Internal server error" });
  };
  app.use(errorHandler);

  return app;
}
