import 'dotenv/config';
import { hash } from 'bcryptjs';
import { z } from 'zod';
import { db, pool } from './db.js';
import { users } from './schema.js';
const input = z.object({ name: z.string().min(2), email: z.email().transform(v => v.toLowerCase()), password: z.string().min(12).max(72) }).parse({ name: process.env.ADMIN_NAME, email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
try {
  const [user] = await db.insert(users).values({ name: input.name, email: input.email, passwordHash: await hash(input.password, 12), role: 'admin' }).onConflictDoNothing().returning({ email: users.email });
  if (!user) throw new Error('Email already exists. No existing account was changed.');
  console.log('Admin created: ' + user.email);
} finally { await pool.end(); }
