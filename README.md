# Quizroom

A responsive quiz application using **React + TypeScript + Vite**, **Express + Node.js**, and **PostgreSQL + Drizzle ORM**, ready for a Neon database.

## What’s included

- Student registration and sign-in; separate student and administrator workspaces.
- Super admin workspace for global account and quiz management, role changes, and platform analytics.
- Quiz availability windows with automatic start/end enforcement; admins can also close or reopen quizzes manually.
- Admin quiz creation with multiple-choice questions, a correct answer per question, and an automatically generated referral code.
- Quizzes are visible to students only after entering their referral code. There is no public quiz catalog.
- One submission per student per quiz, enforced by a database unique index. Scores are calculated on the server, and students never receive answer keys.
- Optional per-question timer (1–3,600 seconds), adjustable by admins on creation or through **Timer settings**. Blank means no time limit. Settings changes affect only attempts that have not started.
- A server-persisted deadline starts when a student opens a quiz. Refreshing or leaving does not pause/reset it. Answers autosave on selection and restore on reopening; failed saves show a warning. At expiry, only answers saved before the deadline count and unanswered questions score zero.
- Admin response counts and individual answer review, with correct and incorrect answers identified.
- Closing and reopening quizzes. Closed quizzes block enrollment and new submissions; completed students can still see their scores.
- Password hashing, database-backed sessions, HttpOnly cookies, role and ownership checks, origin validation, and rate limits.
- Responsive layouts, search, empty states, loading feedback, and submission confirmation.

## Local setup

Use Node.js 22.12+ or Node.js 24 and npm. XAMPP/PHP/MySQL are not required; the app runs on Node.js even if this folder lives under `htdocs`.

```powershell
npm install
Copy-Item backend/.env.example backend/.env
```

Create a Neon project and copy its PostgreSQL connection string into `DATABASE_URL` in `backend/.env`. Keep `sslmode=require`. Use a dedicated database or branch for this application. Never put this URL in frontend code or a `VITE_` environment variable.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@YOUR-HOST/neondb?sslmode=require
PORT=3001
APP_ORIGIN=http://localhost:5173
NODE_ENV=development
```

Apply the checked-in migration:

```powershell
npm run db:migrate
```

Create your administrator from the Neon SQL Editor. Replace the sample name, email, and password with your own values. The password is bcrypt-hashed in PostgreSQL before it is stored.

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

INSERT INTO users (name, email, password_hash, role)
VALUES (
  'Your Name',
  lower('admin@example.com'),
  crypt('Choose-a-unique-password-of-at-least-12-characters', gen_salt('bf', 12)),
  'admin'
);
```

Use a unique password and do not save it in the README or commit it to source control. Then run the app:

```powershell
npm run dev
```

To grant your account super admin access after creating it, run this in Neon:

```sql
UPDATE users SET role = 'super_admin' WHERE email = lower('admin@example.com');
```

Only grant this role to trusted platform owners. Super admins can manage every account and quiz.

Open **http://localhost:5173**. Sign in with the admin account, create a quiz, and copy its referral code. In another browser or private window, create a student account and select **Join a quiz** to enter the code.

The Vite dev server proxies `/api` to Express on port 3001. Keep the browser origin and `APP_ORIGIN` identical; use `localhost`, not `127.0.0.1`, in the browser with the default settings.

## Commands

| Command               | Purpose                                                |
| --------------------- | ------------------------------------------------------ |
| `npm run dev`         | Start frontend and backend together                    |
| `npm run build`       | Type-check and build both workspaces                   |
| `npm test`            | Integration test against isolated PGlite PostgreSQL    |
| `npm run test:e2e`    | Browser test of the complete admin/student workflow    |
| `npm run format`      | Format application source and configuration            |
| `npm run db:generate` | Generate a migration after changing the schema         |
| `npm run db:migrate`  | Apply migrations to the configured PostgreSQL database |
| `npm start`           | Run the compiled Express server                        |

Tests apply the real migrations to an ephemeral PGlite database and exercise login, registration, privilege escalation prevention, quiz ownership, referral access, hidden answer keys, quiz closure, grading, concurrent duplicate submissions, and logout. They do not require or modify a Neon database.

The browser test uses installed Microsoft Edge and launches its own ephemeral database, API, and Vite server on ports 3002 and 5174. It verifies quiz creation, student registration, referral enrollment, submission, admin answer review, and mobile layout/logout. Screenshots are saved to `test-results/`. On systems without Edge, install it with `npx playwright install msedge` or change `channel` in `playwright.config.ts` to an installed browser. The test-only teacher account exists exclusively in this temporary database.

The dependency audit reports four moderate development-tool advisories in Drizzle Kit's older esbuild loader chain. These tools are not used by the production server. Avoid `npm audit fix --force`, which proposes an incompatible Drizzle Kit downgrade.

## Quiz integrity deterrents

While a student is answering a quiz, the interface disables normal text selection, copy/cut/paste, right-click menus, dragging, and common copy/print/save keyboard shortcuts. Print styles hide questions. Each question carries the student's name and a short account identifier as a visible watermark. Restrictions are removed after submission or leaving the quiz; keyboard navigation and answer selection remain available.

These are browser-level deterrents, not a secure exam environment. Websites cannot reliably prevent operating-system screenshots, screen recording, cameras, OCR, developer-tool access, or use of another device. JavaScript and CSS restrictions can be bypassed. No screenshot detection or automatic cheating penalties are implemented.

## Production

Run `npm run build`, apply migrations, then set `NODE_ENV=production`, `APP_ORIGIN` to your exact HTTPS origin, `DATABASE_URL`, and optionally `PORT`. Run `npm start` from the repository root. Express serves the compiled frontend and API together. HTTPS is required because production session cookies are Secure. If deploying behind a trusted proxy, explicitly configure Express `trust proxy` for that platform before enabling IP-based rate limiting there; do not blindly trust all forwarded headers.

Sessions last seven days. Expired session rows may be periodically removed from the database. The included rate limiter is in-memory; use a shared store before running multiple API instances. Password reset, email verification, essay questions, per-question timers, and question editing are not implemented. Published questions are immutable so historical grading remains consistent.

Existing quizzes remain untimed after migration. Expired attempts are finalized when the open student page checks its deadline or when student/admin dashboards or results are requested, so closing the browser cannot extend an attempt. There is no background scheduler; an offline attempt's result is materialized on the next relevant request. Changing a timer does not extend or remove the deadline of an already-started attempt.

## Structure

```text
frontend/src/App.tsx        Student/admin screens and quiz flows
frontend/src/styles.css     Responsive visual design
backend/src/app.ts          Auth, permission checks, quiz API
backend/src/schema.ts       Drizzle tables and constraints
backend/src/create-admin.ts Administrator setup command
backend/drizzle/           Versioned PostgreSQL migrations
backend/src/app.test.ts     API integration test
```

Stack references: [Vite setup](https://vite.dev/guide/), [Drizzle PostgreSQL connection](https://orm.drizzle.team/docs/get-started-postgresql), [Neon with Drizzle](https://orm.drizzle.team/docs/connect-neon). The backend uses Drizzle’s `node-postgres` adapter with Neon’s standard PostgreSQL connection string.
