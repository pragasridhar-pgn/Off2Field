import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type Request, type Response } from "express";
import { createExpressApp } from "./app.js";
import { getServerPort } from "./config/env.js";
import { closeMongoDB, getMongoStatus, pingMongoDB } from "./database/mongodb.js";

export { createExpressApp };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function startServer() {
  const defaultPort = getServerPort();
  const app = createExpressApp();
  const server = createServer(app);

  // Supports both `tsx backend/src/server.ts` and bundled `node dist/index.js`
  const staticPath =
    process.env.NODE_ENV === "production"
      ? path.resolve(__dirname, "public")
      : path.resolve(process.cwd(), "dist", "public");

  app.use(express.static(staticPath));

  app.get("*", (req: Request, res: Response, next) => {
    if (req.path.startsWith("/api")) {
      return next();
    }
    res.sendFile(path.join(staticPath, "index.html"), err => {
      if (err) {
        res.status(200).send(`
          <!DOCTYPE html>
          <html>
            <head><title>OFF2FIELD Backend Server</title></head>
            <body style="font-family: sans-serif; padding: 40px; background: #0f172a; color: #f8fafc;">
              <h1 style="color: #38bdf8;">OFF2FIELD Backend API Service</h1>
              <p>Backend is running actively on port ${defaultPort}.</p>
              <p>Frontend is running on Vite dev server: <a href="http://localhost:5173" style="color: #4ade80;">http://localhost:5173</a></p>
              <p>API Health: <a href="/api/health" style="color: #38bdf8;">/api/health</a></p>
              <p>MongoDB Status: <a href="/api/mongodb/status" style="color: #38bdf8;">/api/mongodb/status</a></p>
            </body>
          </html>
        `);
      }
    });
  });

  const listenOnPort = (portToTry: number): Promise<number> =>
    new Promise((resolve, reject) => {
      const onError = (err: any) => {
        server.removeListener("listening", onListening);
        if (err.code === "EADDRINUSE") {
          console.warn(`[OFF2FIELD Backend] Port ${portToTry} in use, trying port ${portToTry + 1}...`);
          listenOnPort(portToTry + 1).then(resolve).catch(reject);
        } else {
          reject(err);
        }
      };
      const onListening = () => {
        server.removeListener("error", onError);
        console.log(`[OFF2FIELD Backend] Express API server listening on http://localhost:${portToTry}/`);
        resolve(portToTry);
      };
      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(portToTry);
    });

  await listenOnPort(defaultPort);

  const mongoStatus = getMongoStatus();
  if (mongoStatus.configured) {
    pingMongoDB()
      .then(result => {
        if (result.ok) {
          console.info(
            `[OFF2FIELD Backend] MongoDB Atlas ready (${result.dbName}, bucket: ${result.bucketName}, ${result.latencyMs} ms)`
          );
        } else {
          console.warn(`[OFF2FIELD Backend] MongoDB Atlas ping warning: ${result.error}`);
        }
      })
      .catch(() => {});
  } else {
    console.info(`[OFF2FIELD Backend] ${mongoStatus.message}`);
  }

  const shutdown = () => {
    closeMongoDB().finally(() => {
      server.close(() => process.exit(0));
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  return server;
}

if (process.env.NODE_ENV !== "test") {
  startServer().catch(console.error);
}
