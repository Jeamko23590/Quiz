import {
  pgTable,
  uuid,
  text,
  timestamp,
  jsonb,
  boolean,
  integer,
  uniqueIndex,
} from "drizzle-orm/pg-core";
export type Question = {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
};
export const users = pgTable("users", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  email: text().notNull().unique(),
  passwordHash: text().notNull(),
  role: text({ enum: ["student", "admin", "super_admin"] })
    .notNull()
    .default("student"),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const sessions = pgTable("sessions", {
  tokenHash: text().primaryKey(),
  userId: uuid()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
});
export const quizzes = pgTable("quizzes", {
  id: uuid().primaryKey().defaultRandom(),
  ownerId: uuid()
    .notNull()
    .references(() => users.id),
  title: text().notNull(),
  description: text().notNull(),
  code: text().notNull().unique(),
  published: boolean().notNull().default(true),
  timeLimitSeconds: integer(),
  availableFrom: timestamp({ withTimezone: true }),
  availableUntil: timestamp({ withTimezone: true }),
  questions: jsonb().$type<Question[]>().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const enrollments = pgTable(
  "enrollments",
  {
    id: uuid().primaryKey().defaultRandom(),
    startedAt: timestamp({ withTimezone: true }),
    questionIndex: integer().notNull().default(0),
    questionStartedAt: timestamp({ withTimezone: true }),
    questionTimeLimitSeconds: integer(),
    expiresAt: timestamp({ withTimezone: true }),
    draftAnswers: jsonb().$type<Record<string, number>>().notNull().default({}),
    studentId: uuid()
      .notNull()
      .references(() => users.id),
    quizId: uuid()
      .notNull()
      .references(() => quizzes.id),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("enrollment_student_quiz").on(t.studentId, t.quizId)],
);
export const submissions = pgTable(
  "submissions",
  {
    id: uuid().primaryKey().defaultRandom(),
    studentId: uuid()
      .notNull()
      .references(() => users.id),
    quizId: uuid()
      .notNull()
      .references(() => quizzes.id),
    answers: jsonb().$type<Record<string, number>>().notNull(),
    score: integer().notNull(),
    total: integer().notNull(),
    submittedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("submission_student_quiz").on(t.studentId, t.quizId)],
);
export const userIps = pgTable(
  "user_ips",
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ipAddress: text().notNull(),
    lastSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("user_ip_unique").on(t.userId, t.ipAddress)],
);
export const ipBlocklist = pgTable("ip_blocklist", {
  ipAddress: text().primaryKey(),
  userId: uuid()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  blockedBy: uuid()
    .notNull()
    .references(() => users.id),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
