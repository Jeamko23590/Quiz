import "dotenv/config";
import express from "express";
import { resolve } from "node:path";
import { createApp } from "./application.js";
import { db, pool } from "./db.js";

const app = createApp(db);

if (process.env.NODE_ENV === "production") {
  const frontend = resolve("../frontend/dist");
  app.use(express.static(frontend));
  app.get("/{*path}", (_req, res) =>
    res.sendFile(resolve(frontend, "index.html")),
  );
}

const port = Number(process.env.PORT || 3001);
const server = app.listen(port, () =>
  console.log(`Quizroom API ready on port ${port}`),
);

for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(() => {
      void pool.end().then(() => process.exit(0));
    }),
  );
