import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import express from "express";
import { PORT } from "./config.js";
import { initDb, db } from "./db.js";
import { initBus, getBus } from "./bus.js";
import { authRouter } from "./auth.js";
import { docsRouter } from "./documents.js";
import { attachCollab } from "./collab.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.resolve(__dirname, "../../client/dist");

async function main() {
  await initDb();
  await initBus();

  const app = express();
  app.use(express.json({ limit: "1mb" }));

  // permissive CORS so the frontend can be hosted anywhere
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
    if (req.method === "OPTIONS") return res.status(204).end();
    next();
  });

  app.use("/api/auth", authRouter);
  app.use("/api/docs", docsRouter);

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", database: db().name, bus: getBus().name });
  });

  // serve the built frontend when it exists (production single-service mode)
  if (fs.existsSync(CLIENT_DIST)) {
    app.use(express.static(CLIENT_DIST));
    app.get(/^(?!\/api|\/ws).*/, (req, res) => {
      res.sendFile(path.join(CLIENT_DIST, "index.html"));
    });
  }

  const server = http.createServer(app);
  attachCollab(server);

  server.listen(PORT, () => {
    console.log(`CollabSpace server listening on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
