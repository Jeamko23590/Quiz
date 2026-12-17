import express, {
  type Request,
  type Response,
  type NextFunction,
  type RequestHandler,
} from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { hash, compare } from "bcryptjs";
import { randomBytes, createHash, randomUUID } from "node:crypto";
import { and, eq, gt, desc, sql } from "drizzle-orm";
import { z } from "zod";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { attemptService, HttpError } from "./attempts.js";
import {
  users,
  sessions,
  quizzes,
  enrollments,
  submissions,
  userIps,
  ipBlocklist,
} from "./schema.js";

const helmetMiddleware = helmet as unknown as () => RequestHandler;

type User = {
  id: string;
  name: string;
  email: string;
  role: "student" | "admin" | "super_admin";
};
declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}
const safeUser = {
  id: users.id,
  name: users.name,
  email: users.email,
  role: users.role,
};
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const credentials = z.object({
  email: z
    .email()
    .max(254)
    .transform((v) => v.toLowerCase().trim()),
  password: z
    .string()
    .min(8)
    .max(72)
    .refine(
      (v) => Buffer.byteLength(v, "utf8") <= 72,
      "Password must be at most 72 UTF-8 bytes.",
    ),
});
const uuid = z.uuid();
export function createApp(
  db: NodePgDatabase,
  origin = process.env.APP_ORIGIN || "http://localhost:5173",
) {
  const app = express();
  const attemptsService = attemptService(db);
  app.use(
    helmetMiddleware(),
    express.json({ limit: "256kb" }),
    cookieParser(),
  );
  app.use("/api", (req, _res, next) => {
    const requestOrigin = req.get("origin");
    const localDevOrigin =
      process.env.NODE_ENV !== "production" &&
      requestOrigin !== undefined &&
      /^http:\/\/(localhost|127\.0\.0\.1):517[34]$/.test(requestOrigin);
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      requestOrigin &&
      requestOrigin !== origin &&
      !localDevOrigin
    )
      return next(new HttpError(403, "Request origin is not allowed."));
    next();
  });
  const authLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message: "Too many attempts. Try again in 15 minutes." },
  });
  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
  async function signIn(res: Response, user: User) {
    const token = randomBytes(32).toString("hex");
    await db.insert(sessions).values({
      tokenHash: digest(token),
      userId: user.id,
      expiresAt: new Date(Date.now() + 7 * 86400000),
    });
    res
      .cookie("session", token, { ...cookieOptions, maxAge: 7 * 86400000 })
      .json({ user });
  }
  async function recordIp(userId: string, ip: string) {
    await db
      .insert(userIps)
      .values({ userId, ipAddress: ip })
      .onConflictDoUpdate({
        target: [userIps.userId, userIps.ipAddress],
        set: { lastSeenAt: new Date() },
      });
  }
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.post("/api/auth/register", authLimit, async (req, res) => {
    const input = credentials
      .extend({ name: z.string().trim().min(2).max(80) })
      .parse(req.body);
    const [user] = await db
      .insert(users)
      .values({
        name: input.name,
        email: input.email,
        passwordHash: await hash(input.password, 12),
        role: "student",
      })
      .onConflictDoNothing()
      .returning(safeUser);
    if (!user)
      throw new HttpError(409, "An account with this email already exists.");
    await signIn(res, user);
  });
  app.post("/api/auth/login", authLimit, async (req, res) => {
    const input = credentials.parse(req.body);
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, input.email));
    if (!user || !(await compare(input.password, user.passwordHash)))
      throw new HttpError(401, "Email or password is incorrect.");
    const ip = req.ip || "unknown";
    const [blocked] = await db
      .select({ ip: ipBlocklist.ipAddress })
      .from(ipBlocklist)
      .where(eq(ipBlocklist.ipAddress, ip));
    // Keep platform owners able to reach the dashboard and reverse an
    // accidental network-wide block.
    if (blocked && user.role !== "super_admin")
      throw new HttpError(403, "Sign-in from this IP address is blocked.");
    await recordIp(user.id, ip);
    await signIn(res, {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });
  });
  app.post("/api/auth/logout", async (req, res) => {
    if (req.cookies.session)
      await db
        .delete(sessions)
        .where(eq(sessions.tokenHash, digest(req.cookies.session)));
    res.clearCookie("session", cookieOptions).json({ ok: true });
  });
  app.use("/api", async (req, _res, next) => {
    const token = req.cookies.session;
    if (typeof token !== "string")
      throw new HttpError(401, "Please sign in to continue.");
    const [row] = await db
      .select({ user: safeUser })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(
        and(
          eq(sessions.tokenHash, digest(token)),
          gt(sessions.expiresAt, new Date()),
        ),
      );
    if (!row)
      throw new HttpError(401, "Your session expired. Please sign in again.");
    const [blockedIp] = await db
      .select({ ip: ipBlocklist.ipAddress })
      .from(ipBlocklist)
      .where(eq(ipBlocklist.ipAddress, req.ip || "unknown"));
    if (blockedIp && row.user.role !== "super_admin")
      throw new HttpError(403, "Access from this IP address is blocked.");
    req.user = row.user;
    next();
  });
  app.get("/api/auth/me", (req, res) => res.json({ user: req.user }));
  const role =
    (r: User["role"]) => (req: Request, _res: Response, next: NextFunction) =>
      req.user?.role === r
        ? next()
        : next(new HttpError(403, "You do not have access to this area."));
  app.use("/api/admin", (req, res, next) =>
    req.user?.role === "admin" || req.user?.role === "super_admin"
      ? next()
      : next(new HttpError(403, "You do not have access to this area.")),
  );
  app.use("/api/student", role("student"));
  app.use("/api/super", role("super_admin"));
  app.get("/api/super/overview", async (_req, res) => {
    const [userCounts] = await db
      .select({
        total: sql<number>`count(*)::int`,
        students: sql<number>`count(*) filter (where ${users.role} = 'student')::int`,
        admins: sql<number>`count(*) filter (where ${users.role} = 'admin')::int`,
      })
      .from(users);
    const [quizCounts] = await db
      .select({
        total: sql<number>`count(*)::int`,
        published: sql<number>`count(*) filter (where ${quizzes.published})::int`,
      })
      .from(quizzes);
    const [submissionCounts] = await db
      .select({
        total: sql<number>`count(*)::int`,
        average: sql<number>`coalesce(round(avg(${submissions.score}::numeric / nullif(${submissions.total}, 0) * 100)), 0)::int`,
      })
      .from(submissions);
    const accountRows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
    const knownIps = await db
      .select({
        userId: userIps.userId,
        ipAddress: userIps.ipAddress,
        lastSeenAt: userIps.lastSeenAt,
        blocked: sql<boolean>`exists(select 1 from ip_blocklist where "ipAddress" = ${userIps.ipAddress})`,
      })
      .from(userIps)
      .orderBy(desc(userIps.lastSeenAt));
    const quizRows = await db
      .select({
        id: quizzes.id,
        title: quizzes.title,
        published: quizzes.published,
        availableFrom: quizzes.availableFrom,
        availableUntil: quizzes.availableUntil,
        ownerName: users.name,
        ownerEmail: users.email,
        ownerId: quizzes.ownerId,
      })
      .from(quizzes)
      .innerJoin(users, eq(quizzes.ownerId, users.id))
      .orderBy(desc(quizzes.createdAt));
    res.json({
      users: userCounts,
      quizzes: quizCounts,
      submissions: submissionCounts,
      accounts: accountRows,
      knownIps,
      quizzesList: quizRows,
    });
  });
  app.post("/api/super/users", async (req, res) => {
    const input = z
      .object({
        name: z.string().trim().min(2).max(80),
        email: z
          .email()
          .max(254)
          .transform((v) => v.toLowerCase().trim()),
        password: z
          .string()
          .min(12)
          .max(72)
          .refine((v) => Buffer.byteLength(v, "utf8") <= 72),
        role: z.enum(["student", "admin"]),
      })
      .parse(req.body);
    const [created] = await db
      .insert(users)
      .values({
        name: input.name,
        email: input.email,
        passwordHash: await hash(input.password, 12),
        role: input.role,
      })
      .onConflictDoNothing()
      .returning(safeUser);
    if (!created)
      throw new HttpError(409, "An account with this email already exists.");
    res.status(201).json(created);
  });
  app.post("/api/super/users/:id/block-ip", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const { ipAddress } = z
      .object({ ipAddress: z.string().min(2).max(64) })
      .parse(req.body);
    const [known] = await db
      .select()
      .from(userIps)
      .where(and(eq(userIps.userId, id), eq(userIps.ipAddress, ipAddress)));
    if (!known)
      throw new HttpError(
        404,
        "That IP address is not associated with this account.",
      );
    await db
      .insert(ipBlocklist)
      .values({ ipAddress, userId: id, blockedBy: req.user!.id })
      .onConflictDoNothing();
    res.json({ ipAddress, blocked: true });
  });
  app.delete("/api/super/users/:id/block-ip/:ip", async (req, res) => {
    const ipAddress = decodeURIComponent(req.params.ip);
    await db.delete(ipBlocklist).where(eq(ipBlocklist.ipAddress, ipAddress));
    res.json({ ipAddress, blocked: false });
  });
  app.patch("/api/super/users/:id/role", async (req, res) => {
    const { role: nextRole } = z
      .object({ role: z.enum(["student", "admin", "super_admin"]) })
      .parse(req.body);
    const id = uuid.parse(req.params.id);
    if (id === req.user!.id && nextRole !== "super_admin")
      throw new HttpError(
        400,
        "You cannot remove your own super admin access.",
      );
    const [target] = await db
      .select({ role: users.role })
      .from(users)
      .where(eq(users.id, id));
    if (!target) throw new HttpError(404, "Account not found.");
    if (target.role === "super_admin" && nextRole !== "super_admin") {
      const [count] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(users)
        .where(eq(users.role, "super_admin"));
      if (count.total <= 1)
        throw new HttpError(
          400,
          "Promote another super admin before changing this account.",
        );
    }
    const [updated] = await db
      .update(users)
      .set({ role: nextRole })
      .where(eq(users.id, id))
      .returning(safeUser);
    res.json(updated);
  });
  app.delete("/api/super/users/:id", async (req, res) => {
    const id = uuid.parse(req.params.id);
    if (id === req.user!.id)
      throw new HttpError(400, "You cannot delete your own account.");
    const [target] = await db
      .select({ role: users.role })
      .from(users)
      .where(eq(users.id, id));
    if (!target) throw new HttpError(404, "Account not found.");
    if (target.role === "super_admin") {
      const [count] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(users)
        .where(eq(users.role, "super_admin"));
      if (count.total <= 1)
        throw new HttpError(400, "The last super admin cannot be deleted.");
    }
    await db.delete(users).where(eq(users.id, id));
    res.json({ ok: true });
  });
  app.patch("/api/super/quizzes/:id", async (req, res) => {
    const { published } = z.object({ published: z.boolean() }).parse(req.body);
    const [updated] = await db
      .update(quizzes)
      .set({ published })
      .where(eq(quizzes.id, uuid.parse(req.params.id)))
      .returning();
    if (!updated) throw new HttpError(404, "Quiz not found.");
    res.json(updated);
  });
  app.get("/api/admin/quizzes", async (req, res) => {
    await attemptsService.expireFor({ ownerId: req.user!.id });
    const list = await db
      .select()
      .from(quizzes)
      .where(eq(quizzes.ownerId, req.user!.id))
      .orderBy(desc(quizzes.createdAt));
    const attempts = await db
      .select({
        quizId: submissions.quizId,
        score: submissions.score,
        total: submissions.total,
      })
      .from(submissions)
      .innerJoin(quizzes, eq(submissions.quizId, quizzes.id))
      .where(eq(quizzes.ownerId, req.user!.id));
    res.json(
      list.map((q) => ({
        ...q,
        submissions: attempts.filter((a) => a.quizId === q.id).length,
        average: (() => {
          const rows = attempts.filter((a) => a.quizId === q.id);
          return rows.length
            ? Math.round(
                rows.reduce((sum, a) => sum + (a.score / a.total) * 100, 0) /
                  rows.length,
              )
            : null;
        })(),
      })),
    );
  });
  app.post("/api/admin/quizzes", async (req, res) => {
    const input = z
      .object({
        title: z.string().trim().min(3).max(120),
        description: z.string().trim().max(1000),
        timeLimitSeconds: z
          .number()
          .int()
          .min(1)
          .max(3600)
          .nullable()
          .optional(),
        availableFrom: z.iso
          .datetime({ offset: true })
          .transform((v) => new Date(v))
          .nullable()
          .optional(),
        availableUntil: z.iso
          .datetime({ offset: true })
          .transform((v) => new Date(v))
          .nullable()
          .optional(),
        questions: z
          .array(
            z
              .object({
                prompt: z.string().trim().min(3).max(1000),
                options: z
                  .array(z.string().trim().min(1).max(300))
                  .min(2)
                  .max(6),
                correctIndex: z.number().int().min(0),
              })
              .refine(
                (q) => q.correctIndex < q.options.length,
                "Choose a valid correct answer.",
              ),
          )
          .min(1)
          .max(50),
      })
      .refine(
        (v) =>
          !v.availableFrom ||
          !v.availableUntil ||
          v.availableFrom.getTime() < v.availableUntil.getTime(),
        {
          message: "The end time must be after the start time.",
          path: ["availableUntil"],
        },
      )
      .parse(req.body);
    const [quiz] = await db
      .insert(quizzes)
      .values({
        ...input,
        ownerId: req.user!.id,
        code: randomBytes(6).toString("hex").toUpperCase(),
        questions: input.questions.map((q) => ({ ...q, id: randomUUID() })),
      })
      .returning();
    res.status(201).json(quiz);
  });
  app.patch("/api/admin/quizzes/:id", async (req, res) => {
    const settings = z
      .object({
        published: z.boolean().optional(),
        timeLimitSeconds: z
          .number()
          .int()
          .min(1)
          .max(3600)
          .nullable()
          .optional(),
        availableFrom: z.iso
          .datetime({ offset: true })
          .transform((v) => new Date(v))
          .nullable()
          .optional(),
        availableUntil: z.iso
          .datetime({ offset: true })
          .transform((v) => new Date(v))
          .nullable()
          .optional(),
      })
      .refine((v) => Object.keys(v).length > 0, "Provide a quiz setting.")
      .refine(
        (v) =>
          !v.availableFrom ||
          !v.availableUntil ||
          v.availableFrom.getTime() < v.availableUntil.getTime(),
        {
          message: "The end time must be after the start time.",
          path: ["availableUntil"],
        },
      )
      .parse(req.body);
    const [quiz] = await db
      .update(quizzes)
      .set(settings)
      .where(
        and(
          eq(quizzes.id, uuid.parse(req.params.id)),
          eq(quizzes.ownerId, req.user!.id),
        ),
      )
      .returning();
    if (!quiz) throw new HttpError(404, "Quiz not found.");
    res.json(quiz);
  });
  app.get("/api/admin/quizzes/:id/results", async (req, res) => {
    const [quiz] = await db
      .select()
      .from(quizzes)
      .where(
        and(
          eq(quizzes.id, uuid.parse(req.params.id)),
          eq(quizzes.ownerId, req.user!.id),
        ),
      );
    if (!quiz) throw new HttpError(404, "Quiz not found.");
    await attemptsService.expireFor({ ownerId: req.user!.id });
    const results = await db
      .select({
        ...{
          id: submissions.id,
          answers: submissions.answers,
          score: submissions.score,
          total: submissions.total,
          submittedAt: submissions.submittedAt,
        },
        student: { name: users.name, email: users.email },
      })
      .from(submissions)
      .innerJoin(users, eq(submissions.studentId, users.id))
      .where(eq(submissions.quizId, quiz.id))
      .orderBy(desc(submissions.submittedAt));
    res.json({ quiz, results });
  });
  app.get("/api/student/quizzes", async (req, res) => {
    await attemptsService.expireFor({ studentId: req.user!.id });
    const rows = await db
      .select({
        id: quizzes.id,
        title: quizzes.title,
        description: quizzes.description,
        published: quizzes.published,
        availableFrom: quizzes.availableFrom,
        availableUntil: quizzes.availableUntil,
        timeLimitSeconds: quizzes.timeLimitSeconds,
        questions: quizzes.questions,
        submission: {
          id: submissions.id,
          score: submissions.score,
          total: submissions.total,
        },
      })
      .from(enrollments)
      .innerJoin(quizzes, eq(enrollments.quizId, quizzes.id))
      .leftJoin(
        submissions,
        and(
          eq(submissions.quizId, quizzes.id),
          eq(submissions.studentId, req.user!.id),
        ),
      )
      .where(eq(enrollments.studentId, req.user!.id))
      .orderBy(desc(enrollments.createdAt));
    res.json(
      rows.map(({ questions, ...q }) => ({
        ...q,
        questionCount: questions.length,
      })),
    );
  });
  app.post(
    "/api/student/join",
    rateLimit({
      windowMs: 60000,
      limit: 15,
      message: { message: "Too many code attempts. Try again in a minute." },
    }),
    async (req, res) => {
      const { code } = z
        .object({
          code: z
            .string()
            .trim()
            .regex(/^[a-fA-F0-9]{12}$/, "Enter the 12-character referral code.")
            .transform((v) => v.toUpperCase()),
        })
        .parse(req.body);
      const [quiz] = await db
        .select()
        .from(quizzes)
        .where(and(eq(quizzes.code, code), eq(quizzes.published, true)));
      if (!quiz)
        throw new HttpError(
          404,
          "This referral code is invalid or the quiz is closed.",
        );
      const now = Date.now();
      if (quiz.availableFrom && now < quiz.availableFrom.getTime())
        throw new HttpError(403, "This quiz is not available yet.");
      if (quiz.availableUntil && now >= quiz.availableUntil.getTime())
        throw new HttpError(403, "This quiz is no longer available.");
      await db
        .insert(enrollments)
        .values({ studentId: req.user!.id, quizId: quiz.id })
        .onConflictDoNothing();
      res.json({ id: quiz.id });
    },
  );
  function studentView({
    quiz,
    attempt,
    submission,
    serverNow,
  }: Awaited<ReturnType<typeof attemptsService.run>>) {
    const current =
      !submission && attempt.questionStartedAt
        ? quiz.questions[attempt.questionIndex]
        : undefined;
    return {
      id: quiz.id,
      title: quiz.title,
      description: quiz.description,
      timeLimitSeconds: attempt.questionTimeLimitSeconds,
      expiresAt: attempt.expiresAt,
      serverNow,
      questionIndex: attempt.questionIndex,
      questionCount: quiz.questions.length,
      draftAnswers:
        current && attempt.draftAnswers[current.id] !== undefined
          ? { [current.id]: attempt.draftAnswers[current.id] }
          : {},
      questions: current
        ? [{ id: current.id, prompt: current.prompt, options: current.options }]
        : [],
      submission: submission
        ? {
            score: submission.score,
            total: submission.total,
            submittedAt: submission.submittedAt,
          }
        : null,
    };
  }
  app.get("/api/student/quizzes/:id", async (req, res) => {
    res.json(
      studentView(
        await attemptsService.run(
          req.user!.id,
          uuid.parse(req.params.id),
          "read",
        ),
      ),
    );
  });
  app.put("/api/student/quizzes/:id/answers", async (req, res) => {
    const input = z
      .object({
        questionId: z.uuid(),
        answer: z.number().int().min(0).optional(),
        skipUnanswered: z.boolean().optional(),
      })
      .parse(req.body);
    res.json(
      studentView(
        await attemptsService.run(
          req.user!.id,
          uuid.parse(req.params.id),
          "save",
          input,
        ),
      ),
    );
  });
  app.post("/api/student/quizzes/:id/advance", async (req, res) => {
    const input = z
      .object({
        questionId: z.uuid(),
        answer: z.number().int().min(0).optional(),
        skipUnanswered: z.boolean().optional(),
      })
      .parse(req.body);
    res.json(
      studentView(
        await attemptsService.run(
          req.user!.id,
          uuid.parse(req.params.id),
          "advance",
          input,
        ),
      ),
    );
  });
  app.use("/api", (_req, res) =>
    res.status(404).json({ message: "Endpoint not found." }),
  );
  app.use(
    (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
      if (error instanceof z.ZodError) {
        res
          .status(400)
          .json({ message: error.issues[0]?.message || "Invalid input." });
        return;
      }
      if (error instanceof HttpError) {
        res.status(error.status).json({ message: error.message });
        return;
      }
      if (error instanceof SyntaxError) {
        res.status(400).json({ message: "Invalid JSON request." });
        return;
      }
      console.error(error);
      res
        .status(500)
        .json({ message: "Something went wrong. Please try again." });
    },
  );
  return app;
}
