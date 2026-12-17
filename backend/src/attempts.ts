import { and, eq, isNull, lte } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { enrollments, quizzes, submissions } from "./schema.js";
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function attemptService(db: NodePgDatabase) {
  async function run(
    studentId: string,
    quizId: string,
    mode: "read" | "save" | "advance" | "expire",
    input?: { questionId: string; answer?: number; skipUnanswered?: boolean },
  ) {
    return db.transaction(async (tx) => {
      let [attempt] = await tx
        .select()
        .from(enrollments)
        .where(
          and(
            eq(enrollments.studentId, studentId),
            eq(enrollments.quizId, quizId),
          ),
        )
        .for("update");
      if (!attempt)
        throw new HttpError(
          404,
          "Join this quiz with its referral code first.",
        );
      const [quiz] = await tx
        .select()
        .from(quizzes)
        .where(eq(quizzes.id, quizId));
      let [submission] = await tx
        .select()
        .from(submissions)
        .where(
          and(
            eq(submissions.studentId, studentId),
            eq(submissions.quizId, quizId),
          ),
        );
      const now = new Date();
      const result = () => ({ quiz, attempt, submission, serverNow: now });
      if (submission) return result();
      const update = async (values: Partial<typeof attempt>) => {
        [attempt] = await tx
          .update(enrollments)
          .set(values)
          .where(eq(enrollments.id, attempt.id))
          .returning();
      };
      const expired = !!attempt.expiresAt && attempt.expiresAt <= now;
      const outsideWindow =
        (!!quiz.availableFrom && now < quiz.availableFrom) ||
        (!!quiz.availableUntil && now >= quiz.availableUntil);
      if (!expired && (!quiz.published || outsideWindow))
        throw new HttpError(403, "This quiz is currently closed.");
      if (!attempt.startedAt) {
        if (mode !== "read")
          throw new HttpError(400, "Open the quiz before answering.");
        await update({
          startedAt: now,
          questionTimeLimitSeconds: quiz.timeLimitSeconds,
        });
      }
      if (expired) {
        // Unseen questions do not lose time while a student is offline.
        await update({
          questionIndex: attempt.questionIndex + 1,
          questionStartedAt: null,
          expiresAt: null,
        });
      } else if (mode === "save" || mode === "advance") {
        const question = quiz.questions[attempt.questionIndex];
        if (!attempt.questionStartedAt || input?.questionId !== question?.id)
          throw new HttpError(
            409,
            "This question is locked. Reload the quiz to continue.",
          );
        if (mode === "save") {
          if (
            input.answer === undefined ||
            !Number.isInteger(input.answer) ||
            input.answer < 0 ||
            input.answer >= question.options.length
          )
            throw new HttpError(400, "Invalid answer selection.");
          await update({
            draftAnswers: {
              ...attempt.draftAnswers,
              [question.id]: input.answer,
            },
          });
        } else {
          const hasAnswer = input.answer !== undefined;
          if (
            hasAnswer &&
            (!Number.isInteger(input.answer) ||
              input.answer! < 0 ||
              input.answer! >= question.options.length)
          )
            throw new HttpError(400, "Choose a valid answer before continuing.");
          if (!hasAnswer && !input.skipUnanswered)
            throw new HttpError(400, "Choose an answer before continuing.");
          await update({
            ...(hasAnswer
              ? {
                  draftAnswers: {
                    ...attempt.draftAnswers,
                    [question.id]: input.answer!,
                  },
                }
              : {}),
            questionIndex: attempt.questionIndex + 1,
            questionStartedAt: null,
            expiresAt: null,
          });
        }
      }
      if (attempt.questionIndex >= quiz.questions.length) {
        const answers = attempt.draftAnswers;
        [submission] = await tx
          .insert(submissions)
          .values({
            studentId,
            quizId,
            answers,
            score: quiz.questions.filter(
              (q) => answers[q.id] === q.correctIndex,
            ).length,
            total: quiz.questions.length,
          })
          .returning();
      } else if (
        mode !== "expire" &&
        !attempt.questionStartedAt &&
        quiz.published
      ) {
        await update({
          questionStartedAt: now,
          expiresAt: attempt.questionTimeLimitSeconds
            ? new Date(now.getTime() + attempt.questionTimeLimitSeconds * 1000)
            : null,
        });
      }
      return result();
    });
  }
  async function expireFor(filter: { studentId?: string; ownerId?: string }) {
    const rows = await db
      .select({ studentId: enrollments.studentId, quizId: enrollments.quizId })
      .from(enrollments)
      .innerJoin(quizzes, eq(quizzes.id, enrollments.quizId))
      .leftJoin(
        submissions,
        and(
          eq(submissions.studentId, enrollments.studentId),
          eq(submissions.quizId, enrollments.quizId),
        ),
      )
      .where(
        and(
          lte(enrollments.expiresAt, new Date()),
          isNull(submissions.id),
          filter.studentId
            ? eq(enrollments.studentId, filter.studentId)
            : eq(quizzes.ownerId, filter.ownerId!),
        ),
      );
    for (const row of rows) await run(row.studentId, row.quizId, "expire");
  }
  return { run, expireFor };
}
