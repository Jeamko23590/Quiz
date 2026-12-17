import express, { type Request, type Response, type NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { hash, compare } from 'bcryptjs';
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import { and, eq, gt, desc } from 'drizzle-orm';
import { z } from 'zod';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { users, sessions, quizzes, enrollments, submissions } from './schema.js';

type User = { id: string; name: string; email: string; role: 'student' | 'admin' };
declare global { namespace Express { interface Request { user?: User } } }
const safeUser = { id: users.id, name: users.name, email: users.email, role: users.role };
const digest = (s: string) => createHash('sha256').update(s).digest('hex');
const credentials = z.object({ email: z.email().max(254).transform(v => v.toLowerCase().trim()), password: z.string().min(8).max(72) });
const uuid = z.uuid();
class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export function createApp(db: NodePgDatabase, origin = process.env.APP_ORIGIN || 'http://localhost:5173') {
  const app = express();
  app.use(helmet(), express.json({ limit: '256kb' }), cookieParser());
  app.use('/api', (req, _res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('origin') && req.get('origin') !== origin) return next(new HttpError(403, 'Request origin is not allowed.'));
    next();
  });
  const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Too many attempts. Try again in 15 minutes.' } });
  const cookieOptions = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' };
  async function signIn(res: Response, user: User) {
    const token = randomBytes(32).toString('hex');
    await db.insert(sessions).values({ tokenHash: digest(token), userId: user.id, expiresAt: new Date(Date.now() + 7 * 86400000) });
    res.cookie('session', token, { ...cookieOptions, maxAge: 7 * 86400000 }).json({ user });
  }
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.post('/api/auth/register', authLimit, async (req, res) => {
    const input = credentials.extend({ name: z.string().trim().min(2).max(80) }).parse(req.body);
    const [user] = await db.insert(users).values({ ...input, passwordHash: await hash(input.password, 12), role: 'student' }).onConflictDoNothing().returning(safeUser);
    if (!user) throw new HttpError(409, 'An account with this email already exists.');
    await signIn(res, user);
  });
  app.post('/api/auth/login', authLimit, async (req, res) => {
    const input = credentials.parse(req.body);
    const [user] = await db.select().from(users).where(eq(users.email, input.email));
    if (!user || !(await compare(input.password, user.passwordHash))) throw new HttpError(401, 'Email or password is incorrect.');
    await signIn(res, { id: user.id, name: user.name, email: user.email, role: user.role });
  });
  app.post('/api/auth/logout', async (req, res) => {
    if (req.cookies.session) await db.delete(sessions).where(eq(sessions.tokenHash, digest(req.cookies.session)));
    res.clearCookie('session', cookieOptions).json({ ok: true });
  });
  app.use('/api', async (req, _res, next) => {
    const token = req.cookies.session;
    if (typeof token !== 'string') throw new HttpError(401, 'Please sign in to continue.');
    const [row] = await db.select({ user: safeUser }).from(sessions).innerJoin(users, eq(sessions.userId, users.id)).where(and(eq(sessions.tokenHash, digest(token)), gt(sessions.expiresAt, new Date())));
    if (!row) throw new HttpError(401, 'Your session expired. Please sign in again.');
    req.user = row.user; next();
  });
  app.get('/api/auth/me', (req, res) => res.json({ user: req.user }));
  const role = (r: User['role']) => (req: Request, _res: Response, next: NextFunction) => req.user?.role === r ? next() : next(new HttpError(403, 'You do not have access to this area.'));
  app.use('/api/admin', role('admin'));
  app.use('/api/student', role('student'));
  app.get('/api/admin/quizzes', async (req, res) => {
    const list = await db.select().from(quizzes).where(eq(quizzes.ownerId, req.user!.id)).orderBy(desc(quizzes.createdAt));
    const attempts = await db.select({ quizId: submissions.quizId, score: submissions.score, total: submissions.total }).from(submissions).innerJoin(quizzes, eq(submissions.quizId, quizzes.id)).where(eq(quizzes.ownerId, req.user!.id));
    res.json(list.map(q => ({ ...q, submissions: attempts.filter(a => a.quizId === q.id).length, average: (() => { const rows = attempts.filter(a => a.quizId === q.id); return rows.length ? Math.round(rows.reduce((sum, a) => sum + a.score / a.total * 100, 0) / rows.length) : null; })() })));
  });
  app.post('/api/admin/quizzes', async (req, res) => {
    const input = z.object({ title: z.string().trim().min(3).max(120), description: z.string().trim().max(1000), questions: z.array(z.object({ prompt: z.string().trim().min(3).max(1000), options: z.array(z.string().trim().min(1).max(300)).min(2).max(6), correctIndex: z.number().int().min(0) }).refine(q => q.correctIndex < q.options.length, 'Choose a valid correct answer.')).min(1).max(50) }).parse(req.body);
    const [quiz] = await db.insert(quizzes).values({ ...input, ownerId: req.user!.id, code: randomBytes(6).toString('hex').toUpperCase(), questions: input.questions.map(q => ({ ...q, id: randomUUID() })) }).returning();
    res.status(201).json(quiz);
  });
  app.patch('/api/admin/quizzes/:id', async (req, res) => {
    const { published } = z.object({ published: z.boolean() }).parse(req.body);
    const [quiz] = await db.update(quizzes).set({ published }).where(and(eq(quizzes.id, uuid.parse(req.params.id)), eq(quizzes.ownerId, req.user!.id))).returning();
    if (!quiz) throw new HttpError(404, 'Quiz not found.'); res.json(quiz);
  });
  app.get('/api/admin/quizzes/:id/results', async (req, res) => {
    const [quiz] = await db.select().from(quizzes).where(and(eq(quizzes.id, uuid.parse(req.params.id)), eq(quizzes.ownerId, req.user!.id)));
    if (!quiz) throw new HttpError(404, 'Quiz not found.');
    const results = await db.select({ ...{ id: submissions.id, answers: submissions.answers, score: submissions.score, total: submissions.total, submittedAt: submissions.submittedAt }, student: { name: users.name, email: users.email } }).from(submissions).innerJoin(users, eq(submissions.studentId, users.id)).where(eq(submissions.quizId, quiz.id)).orderBy(desc(submissions.submittedAt));
    res.json({ quiz, results });
  });
  app.get('/api/student/quizzes', async (req, res) => {
    const rows = await db.select({ id: quizzes.id, title: quizzes.title, description: quizzes.description, published: quizzes.published, questions: quizzes.questions, submission: { id: submissions.id, score: submissions.score, total: submissions.total } }).from(enrollments).innerJoin(quizzes, eq(enrollments.quizId, quizzes.id)).leftJoin(submissions, and(eq(submissions.quizId, quizzes.id), eq(submissions.studentId, req.user!.id))).where(eq(enrollments.studentId, req.user!.id)).orderBy(desc(enrollments.createdAt));
    res.json(rows.map(({ questions, ...q }) => ({ ...q, questionCount: questions.length })));
  });
  app.post('/api/student/join', rateLimit({ windowMs: 60000, limit: 15, message: { message: 'Too many code attempts. Try again in a minute.' } }), async (req, res) => {
    const { code } = z.object({ code: z.string().trim().regex(/^[a-fA-F0-9]{12}$/, 'Enter the 12-character referral code.').transform(v => v.toUpperCase()) }).parse(req.body);
    const [quiz] = await db.select().from(quizzes).where(and(eq(quizzes.code, code), eq(quizzes.published, true)));
    if (!quiz) throw new HttpError(404, 'This referral code is invalid or the quiz is closed.');
    await db.insert(enrollments).values({ studentId: req.user!.id, quizId: quiz.id }).onConflictDoNothing();
    res.json({ id: quiz.id });
  });
  async function accessibleQuiz(req: Request) {
    const [row] = await db.select({ quiz: quizzes }).from(enrollments).innerJoin(quizzes, eq(enrollments.quizId, quizzes.id)).where(and(eq(enrollments.studentId, req.user!.id), eq(quizzes.id, uuid.parse(req.params.id))));
    if (!row) throw new HttpError(404, 'Join this quiz with its referral code first.');
    return row.quiz;
  }
  app.get('/api/student/quizzes/:id', async (req, res) => {
    const quiz = await accessibleQuiz(req);
    const [submission] = await db.select().from(submissions).where(and(eq(submissions.quizId, quiz.id), eq(submissions.studentId, req.user!.id)));
    if (!quiz.published && !submission) throw new HttpError(403, 'This quiz is currently closed.');
    res.json({ id: quiz.id, title: quiz.title, description: quiz.description, questions: quiz.questions.map(({ correctIndex: _correct, ...q }) => q), submission: submission ? { score: submission.score, total: submission.total, submittedAt: submission.submittedAt } : null });
  });
  app.post('/api/student/quizzes/:id/submit', async (req, res) => {
    const quiz = await accessibleQuiz(req);
    if (!quiz.published) throw new HttpError(403, 'This quiz is currently closed.');
    const { answers } = z.object({ answers: z.record(z.string(), z.number().int().min(0)) }).parse(req.body);
    if (Object.keys(answers).length !== quiz.questions.length || quiz.questions.some(q => answers[q.id] === undefined || answers[q.id] >= q.options.length)) throw new HttpError(400, 'Answer every question before submitting.');
    const score = quiz.questions.filter(q => answers[q.id] === q.correctIndex).length;
    const [submission] = await db.insert(submissions).values({ studentId: req.user!.id, quizId: quiz.id, answers, score, total: quiz.questions.length }).onConflictDoNothing().returning({ score: submissions.score, total: submissions.total, submittedAt: submissions.submittedAt });
    if (!submission) throw new HttpError(409, 'You have already submitted this quiz.');
    res.status(201).json(submission);
  });
  app.use('/api', (_req, res) => res.status(404).json({ message: 'Endpoint not found.' }));
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof z.ZodError) { res.status(400).json({ message: error.issues[0]?.message || 'Invalid input.' }); return; }
    if (error instanceof HttpError) { res.status(error.status).json({ message: error.message }); return; }
    if (error instanceof SyntaxError) { res.status(400).json({ message: 'Invalid JSON request.' }); return; }
    console.error(error); res.status(500).json({ message: 'Something went wrong. Please try again.' });
  });
  return app;
}
