import { pgTable, uuid, text, timestamp, jsonb, boolean, integer, uniqueIndex } from 'drizzle-orm/pg-core';
export type Question = { id: string; prompt: string; options: string[]; correctIndex: number };
export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(), name: text().notNull(), email: text().notNull().unique(), passwordHash: text().notNull(), role: text({ enum: ['student', 'admin'] }).notNull().default('student'), createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const sessions = pgTable('sessions', {
  tokenHash: text().primaryKey(), userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }), expiresAt: timestamp({ withTimezone: true }).notNull(),
});
export const quizzes = pgTable('quizzes', {
  id: uuid().primaryKey().defaultRandom(), ownerId: uuid().notNull().references(() => users.id), title: text().notNull(), description: text().notNull(), code: text().notNull().unique(), published: boolean().notNull().default(true), questions: jsonb().$type<Question[]>().notNull(), createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const enrollments = pgTable('enrollments', {
  id: uuid().primaryKey().defaultRandom(), studentId: uuid().notNull().references(() => users.id), quizId: uuid().notNull().references(() => quizzes.id), createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('enrollment_student_quiz').on(t.studentId, t.quizId)]);
export const submissions = pgTable('submissions', {
  id: uuid().primaryKey().defaultRandom(), studentId: uuid().notNull().references(() => users.id), quizId: uuid().notNull().references(() => quizzes.id), answers: jsonb().$type<Record<string, number>>().notNull(), score: integer().notNull(), total: integer().notNull(), submittedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('submission_student_quiz').on(t.studentId, t.quizId)]);
