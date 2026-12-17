import { beforeAll, afterAll, it, expect } from "vitest";
import request from "supertest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { createApp } from "./application.js";
import { users, enrollments } from "./schema.js";
const client = new PGlite();
const db = drizzle(client);
const app = createApp(db as unknown as NodePgDatabase);
beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  await db.insert(users).values({
    name: "Teacher",
    email: "teacher@example.com",
    role: "admin",
    passwordHash: await hash("teacher-password", 4),
  });
}, 30000);
afterAll(async () => {
  await client.close();
});
const questions = [
  { prompt: "What is 2 + 2?", options: ["4", "5"], correctIndex: 0 },
  { prompt: "What is 3 + 3?", options: ["6", "7"], correctIndex: 0 },
];
async function setup(email: string, seconds: number | null) {
  const admin = request.agent(app),
    student = request.agent(app);
  await admin
    .post("/api/auth/login")
    .send({ email: "teacher@example.com", password: "teacher-password" })
    .expect(200);
  const registered = await student
    .post("/api/auth/register")
    .send({
      name: "Student",
      email,
      password: "student-password",
      role: "admin",
    })
    .expect(200);
  expect(registered.body.user.role).toBe("student");
  const quiz = (
    await admin
      .post("/api/admin/quizzes")
      .send({
        title: "Sequential quiz",
        description: "Two questions",
        timeLimitSeconds: seconds,
        questions,
      })
      .expect(201)
  ).body;
  const path = "/api/student/quizzes/" + quiz.id;
  return { admin, student, quiz, path };
}
it("enforces auth, referral access, sequential questions and immutable previous answers", async () => {
  const { admin, student, quiz, path } = await setup(
    "sequence@example.com",
    null,
  );
  const [first, second] = quiz.questions;
  await request(app).get(path).expect(401);
  await student.get("/api/admin/quizzes").expect(403);
  await student.get(path).expect(404);
  await student
    .post("/api/student/join")
    .send({ code: "000000000000" })
    .expect(404);
  await student.post("/api/student/join").send({ code: quiz.code }).expect(200);
  await student
    .put(path + "/answers")
    .send({ questionId: first.id, answer: 0 })
    .expect(400);
  const opened = (await student.get(path).expect(200)).body;
  expect(opened.questions).toHaveLength(1);
  expect(opened.questions[0].id).toBe(first.id);
  expect(opened.questions[0].correctIndex).toBeUndefined();
  expect(JSON.stringify(opened)).not.toContain(second.prompt);
  expect(opened.expiresAt).toBeNull();
  await student
    .put(path + "/answers")
    .send({ questionId: second.id, answer: 0 })
    .expect(409);
  await student
    .post(path + "/advance")
    .send({ questionId: first.id })
    .expect(400);
  await student
    .put(path + "/answers")
    .send({ questionId: first.id, answer: 4 })
    .expect(400);
  await student
    .put(path + "/answers")
    .send({ questionId: first.id, answer: 0 })
    .expect(200);
  expect((await student.get(path)).body.draftAnswers).toEqual({
    [first.id]: 0,
  });
  const advances = await Promise.all([
    student.post(path + "/advance").send({ questionId: first.id }),
    student.post(path + "/advance").send({ questionId: first.id }),
  ]);
  expect(advances.map((r) => r.status).sort()).toEqual([200, 409]);
  const next = advances.find((r) => r.status === 200)!.body;
  expect(next.questions).toHaveLength(1);
  expect(next.questions[0].id).toBe(second.id);
  expect(next.questionIndex).toBe(1);
  await student
    .put(path + "/answers")
    .send({ questionId: first.id, answer: 1 })
    .expect(409);
  await student
    .put(path + "/answers")
    .send({ questionId: second.id, answer: 1 })
    .expect(200);
  const results = await Promise.all([
    student.post(path + "/advance").send({ questionId: second.id }),
    student.post(path + "/advance").send({ questionId: second.id }),
  ]);
  for (const result of results) expect(result.body.submission.score).toBe(1);
  const review = (await admin.get("/api/admin/quizzes/" + quiz.id + "/results"))
    .body;
  expect(review.results).toHaveLength(1);
  expect(review.results[0].answers).toEqual({ [first.id]: 0, [second.id]: 1 });
  await student
    .post("/api/auth/logout")
    .set("Origin", "https://evil.example")
    .expect(403);
  await student.post("/api/auth/logout").expect(200);
  await student.get("/api/auth/me").expect(401);
});
it("expires only the current question, rejects late changes and starts a fresh persisted timer", async () => {
  const { admin, student, quiz, path } = await setup("timed@example.com", 2);
  const [first, second] = quiz.questions;
  await student.post("/api/student/join").send({ code: quiz.code });
  const opened = (await student.get(path)).body;
  expect(Date.parse(opened.expiresAt) - Date.parse(opened.serverNow)).toBe(
    2000,
  );
  await admin
    .patch("/api/admin/quizzes/" + quiz.id)
    .send({ timeLimitSeconds: 300 })
    .expect(200);
  expect((await student.get(path)).body.expiresAt).toBe(opened.expiresAt);
  await student
    .put(path + "/answers")
    .send({ questionId: first.id, answer: 0 });
  await db
    .update(enrollments)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(enrollments.quizId, quiz.id));
  const late = (
    await student
      .put(path + "/answers")
      .send({ questionId: first.id, answer: 1 })
      .expect(200)
  ).body;
  expect(late.submission).toBeNull();
  expect(late.questionIndex).toBe(1);
  expect(late.questions[0].id).toBe(second.id);
  expect(Date.parse(late.expiresAt) - Date.parse(late.serverNow)).toBe(2000);
  expect((await student.get(path)).body.expiresAt).toBe(late.expiresAt);
  await student
    .put(path + "/answers")
    .send({ questionId: first.id, answer: 1 })
    .expect(409);
  await db
    .update(enrollments)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(enrollments.quizId, quiz.id));
  const finished = (await student.get(path)).body;
  expect(finished.submission.score).toBe(1);
  expect(finished.submission.total).toBe(2);
  expect(finished.questions).toEqual([]);
});
it("does not start unseen question timers when an admin checks an offline attempt", async () => {
  const { admin, student, quiz, path } = await setup("offline@example.com", 1);
  await student.post("/api/student/join").send({ code: quiz.code });
  await student.get(path);
  await db
    .update(enrollments)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(enrollments.quizId, quiz.id));
  const review = (await admin.get("/api/admin/quizzes/" + quiz.id + "/results"))
    .body;
  expect(review.results).toEqual([]);
  const [attempt] = await db
    .select()
    .from(enrollments)
    .where(eq(enrollments.quizId, quiz.id));
  expect(attempt.questionIndex).toBe(1);
  expect(attempt.expiresAt).toBeNull();
  expect(attempt.questionStartedAt).toBeNull();
  const resumed = (await student.get(path)).body;
  expect(Date.parse(resumed.expiresAt) - Date.parse(resumed.serverNow)).toBe(
    1000,
  );
  expect(resumed.questionIndex).toBe(1);
});
