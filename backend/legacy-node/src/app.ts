import express from "express";
import cors from "cors";
import { loadServerEnv } from "./config/env.js";
import { apiRequestLogger } from "./middleware/logger.middleware.js";
import { errorHandler } from "./middleware/error.middleware.js";
import apiRouter from "./routes/index.js";

loadServerEnv();

export function createExpressApp() {
  const app = express();

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));
  app.use(apiRequestLogger);

  app.use("/api", apiRouter);
  app.use(errorHandler);

  return app;
}
