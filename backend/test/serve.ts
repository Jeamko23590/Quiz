// Ephemeral test data only. Never used by the production server.
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { hash } from "bcryptjs";
import { createApp } from "../src/application.js";
import { users } from "../src/schema.js";
const client = new PGlite();
const db = drizzle(client);
await migrate(db, { migrationsFolder: "./drizzle" });
await db.insert(users).values({
  name: "Jordan Taylor",
  email: "teacher@example.com",
  passwordHash: await hash("test-teacher-password", 4),
  role: "admin",
});
const app = createApp(db as unknown as NodePgDatabase, "http://127.0.0.1:5174");
const server = app.listen(3002, "127.0.0.1");
process.on("SIGTERM", () =>
  server.close(() => {
    void client.close().then(() => process.exit(0));
  }),
);
