import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
if (!process.env.DATABASE_URL)
  throw new Error(
    "Set DATABASE_URL in backend/.env. See backend/.env.example.",
  );
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle(pool);
