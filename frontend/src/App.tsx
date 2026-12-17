import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  Sparkles,
  Ticket,
  Trash2,
  Users,
  X,
  ShieldCheck,
} from "lucide-react";
import { useQuizProtection } from "./useQuizProtection";

type User = {
  id: string;
  name: string;
  email: string;
  role: "student" | "admin" | "super_admin";
};
type Question = {
  id: string;
  prompt: string;
  options: string[];
  correctIndex?: number;
};
type Submission = { score: number; total: number; submittedAt?: string };
type Quiz = {
  id: string;
  title: string;
  description: string;
  published: boolean;
  code?: string;
  questions?: Question[];
  questionCount?: number;
  questionIndex?: number;
  submissions?: number;
  average?: number | null;
  submission?: Submission | null;
  timeLimitSeconds?: number | null;
  availableFrom?: string | null;
  availableUntil?: string | null;
  expiresAt?: string | null;
  serverNow?: string;
  draftAnswers?: Record<string, number>;
};
type Result = Submission & {
  id: string;
  answers: Record<string, number>;
  student: { name: string; email: string };
};
async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch("/api" + path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const data = await response
    .json()
    .catch(() => ({ message: "Cannot reach the server. Please try again." }));
  if (!response.ok) throw new Error(data.message || "Request failed.");
  return data as T;
}
const post = (body: unknown): RequestInit => ({
  method: "POST",
  body: JSON.stringify(body),
});
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong.";
function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <BookOpen size={23} />
      </span>
      quizroom<span className="brand-dot">.</span>
    </div>
  );
}
function ErrorNotice({ error }: { error: string }) {
  return error ? (
    <div role="alert" className="error">
      {error}
    </div>
  ) : null;
}
function Button({
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...props} className={"button " + (props.className || "")}>
      {children}
    </button>
  );
}
function Modal({
  children,
  close,
  title,
}: {
  children: ReactNode;
  close: () => void;
  title: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="modal-backdrop"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <section className="modal">
        <button
          className="icon-button modal-close"
          aria-label="Close dialog"
          onClick={close}
        >
          <X size={20} />
        </button>
        {children}
      </section>
    </dialog>
  );
}
export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api<{ user: User }>("/auth/me")
      .then((v) => setUser(v.user))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  if (loading)
    return (
      <div className="loading">
        <Brand />
        <p>Opening your classroom…</p>
      </div>
    );
  return user ? (
    user.role === "super_admin" ? (
      <SuperDashboard user={user} onLogout={() => setUser(null)} />
    ) : (
      <Workspace user={user} onLogout={() => setUser(null)} />
    )
  ) : (
    <Auth onLogin={setUser} />
  );
}
function Auth({ onLogin }: { onLogin: (u: User) => void }) {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const result = await api<{ user: User }>(
        "/auth/" + (register ? "register" : "login"),
        post(data),
      );
      onLogin(result.user);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-page">
      <div className="auth-left">
        <Brand />
        <div className="auth-form">
          <span className="eyebrow">A SPACE TO LEARN & GROW</span>
          <h1>
            {register
              ? "Your next chapter\nstarts here."
              : "Good to have\nyou back."}
          </h1>
          <p className="muted">
            {register
              ? "Create your student account and let curiosity lead the way."
              : "Sign in to your classroom. There’s something new to discover."}
          </p>
          <div className="auth-tabs">
            <button
              className={!register ? "active" : ""}
              onClick={() => {
                setRegister(false);
                setError("");
              }}
            >
              Sign in
            </button>
            <button
              className={register ? "active" : ""}
              onClick={() => {
                setRegister(true);
                setError("");
              }}
            >
              Create account
            </button>
          </div>
          <form onSubmit={submit}>
            <ErrorNotice error={error} />
            {register && (
              <label>
                Full name
                <input
                  name="name"
                  autoComplete="name"
                  minLength={2}
                  maxLength={80}
                  placeholder="Alex Morgan"
                  required
                />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={register ? "new-password" : "current-password"}
                minLength={8}
                maxLength={72}
                placeholder={
                  register ? "At least 8 characters" : "Enter your password"
                }
                required
              />
            </label>
            <Button disabled={busy} type="submit">
              {busy
                ? "One moment…"
                : register
                  ? "Create student account"
                  : "Sign in"}
              <ArrowRight size={18} />
            </Button>
          </form>
          <p className="auth-note">
            <Ticket size={16} />
            {register
              ? "Your teacher’s referral code is all you need to join a quiz."
              : "Students and admins sign in here with their own accounts."}
          </p>
        </div>
        <div className="auth-footer">
          Small steps. Big discoveries.{" "}
          <span>© {new Date().getFullYear()} Quizroom</span>
        </div>
      </div>
      <div className="auth-art">
        <div className="art-tag">
          <span className="status-dot" /> MADE FOR CURIOUS MINDS
        </div>
        <div className="art-grid" />
        <div className="art-orbit orbit-one" />
        <div className="art-orbit orbit-two" />
        <div className="floating-note note-one">
          <span className="mini-icon yellow">
            <Sparkles size={22} />
          </span>
          <div>
            A little challenge.<strong>A lot of possibility.</strong>
          </div>
        </div>
        <div className="art-card">
          <div className="art-card-top">
            <span>YOUR NEXT DISCOVERY</span>
            <BookOpen size={22} />
          </div>
          <h2>
            Great learning
            <br />
            starts with a<br />
            <em>good question.</em>
          </h2>
          <div className="art-options">
            <div>
              <span>A</span> Stay curious
            </div>
            <div className="selected">
              <span>B</span> Keep growing <CheckCircle2 size={19} />
            </div>
            <div>
              <span>C</span> Make it count
            </div>
          </div>
          <div className="art-card-bottom">
            <span>One question at a time</span>
            <ArrowRight size={20} />
          </div>
        </div>
        <div className="floating-note note-two">
          <span className="mini-icon green">
            <Check size={22} />
          </span>
          <div>
            Progress, not perfection.<strong>You’ve got this.</strong>
          </div>
        </div>
        <p className="art-caption">
          A simpler space for meaningful learning.
          <br />
          <span>Create. Connect. Discover.</span>
        </p>
      </div>
    </div>
  );
}
type SuperData = {
  users: { total: number; students: number; admins: number };
  quizzes: { total: number; published: number };
  submissions: { total: number; average: number };
  accounts: {
    id: string;
    name: string;
    email: string;
    role: User["role"];
    createdAt: string;
  }[];
  knownIps: {
    userId: string;
    ipAddress: string;
    lastSeenAt: string;
    blocked: boolean;
  }[];
  quizzesList: {
    id: string;
    title: string;
    published: boolean;
    availableFrom: string | null;
    availableUntil: string | null;
    ownerName: string;
    ownerEmail: string;
    ownerId: string;
  }[];
};
function SuperDashboard({
  user,
  onLogout,
}: {
  user: User;
  onLogout: () => void;
}) {
  const [data, setData] = useState<SuperData | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"overview" | "accounts" | "quizzes">(
    "overview",
  );
  const [showCreate, setShowCreate] = useState(false);
  async function logout() {
    try {
      await api("/auth/logout", post({}));
      onLogout();
    } catch (e) {
      setError(message(e));
    }
  }
  async function refresh() {
    try {
      setData(await api<SuperData>("/super/overview"));
      setError("");
    } catch (e) {
      setError(message(e));
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function changeRole(id: string, role: User["role"]) {
    try {
      await api("/super/users/" + id + "/role", {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      await refresh();
    } catch (e) {
      setError(message(e));
    }
  }
  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api(
        "/super/users",
        post({
          name: form.get("name"),
          email: form.get("email"),
          password: form.get("password"),
          role: form.get("role"),
        }),
      );
      setShowCreate(false);
      await refresh();
    } catch (e) {
      setError(message(e));
    }
  }
  async function setIpBlocked(userId: string, ip: string, blocked: boolean) {
    try {
      await api(
        `/super/users/${userId}/block-ip${blocked ? "/" + encodeURIComponent(ip) : ""}`,
        blocked ? { method: "DELETE" } : post({ ipAddress: ip }),
      );
      await refresh();
    } catch (e) {
      setError(message(e));
    }
  }
  async function deleteUser(id: string) {
    if (
      !window.confirm(
        "Permanently delete this account? Associated sessions will be removed.",
      )
    )
      return;
    try {
      await api("/super/users/" + id, { method: "DELETE" });
      await refresh();
    } catch (e) {
      setError(message(e));
    }
  }
  async function toggleQuiz(id: string, published: boolean) {
    try {
      await api("/super/quizzes/" + id, {
        method: "PATCH",
        body: JSON.stringify({ published }),
      });
      await refresh();
    } catch (e) {
      setError(message(e));
    }
  }
  const filteredAccounts =
    data?.accounts.filter((a) =>
      `${a.name} ${a.email} ${a.role}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    ) || [];
  const filteredQuizzes =
    data?.quizzesList.filter((q) =>
      `${q.title} ${q.ownerName} ${q.ownerEmail}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    ) || [];
  return (
    <div className="super-page">
      <aside className="sidebar super-sidebar">
        <Brand />
        <div className="workspace-badge">
          <span className="mini-icon green">
            <ShieldCheck size={20} />
          </span>
          <div>
            Platform workspace<small>SUPER ADMIN</small>
          </div>
        </div>
        <span className="nav-label">MANAGEMENT</span>
        <nav>
          <button
            className={tab === "overview" ? "active" : ""}
            onClick={() => setTab("overview")}
          >
            <LayoutDashboard size={19} />
            Overview
          </button>
          <button
            className={tab === "accounts" ? "active" : ""}
            onClick={() => setTab("accounts")}
          >
            <Users size={19} />
            Accounts<span className="nav-count">{data?.users.total ?? 0}</span>
          </button>
          <button
            className={tab === "quizzes" ? "active" : ""}
            onClick={() => setTab("quizzes")}
          >
            <BookOpen size={19} />
            All quizzes
            <span className="nav-count">{data?.quizzes.total ?? 0}</span>
          </button>
        </nav>
        <div className="sidebar-tip">
          <ShieldCheck size={23} />
          <h4>Platform-wide access</h4>
          <p>
            Manage accounts, teachers, students, and every quiz from one
            workspace.
          </p>
        </div>
        <div className="profile">
          <span className="avatar">{user.name[0]}</span>
          <div>
            <strong>{user.name}</strong>
            <small>Super admin</small>
          </div>
          <button
            className="icon-button"
            onClick={() => void logout()}
            aria-label="Sign out"
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <div className="super-shell">
        <header className="topbar">
          <div className="breadcrumb">
            Platform <ChevronRight size={14} />
            <strong>
              {tab === "overview"
                ? "Overview"
                : tab === "accounts"
                  ? "Accounts"
                  : "All quizzes"}
            </strong>
          </div>
          <span className="today">Global administration</span>
        </header>
        <main className="super-main">
          <span className="eyebrow">PLATFORM CONTROL</span>
          <h1>Everything in one place.</h1>
          <p className="muted">
            Manage accounts, oversee quizzes, and keep an eye on platform
            activity.
          </p>
          <ErrorNotice error={error} />
          {(tab === "overview" || tab === "accounts") && (
            <div className="super-stats">
              {[
                ["Accounts", data?.users.total],
                ["Students", data?.users.students],
                ["Teachers", data?.users.admins],
                ["Quizzes", data?.quizzes.total],
                ["Responses", data?.submissions.total],
                ["Average score", `${data?.submissions.average ?? 0}%`],
              ].map(([label, value]) => (
                <div className="stat" key={String(label)}>
                  <div>
                    <span>{label}</span>
                    <strong>{value ?? "—"}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}
          {tab !== "overview" && (
            <section className="super-panel">
              <div className="super-tabs">
                {tab === "accounts" && (
                  <Button onClick={() => setShowCreate((v) => !v)}>
                    <Plus size={16} />
                    {showCreate ? "Cancel" : "Create account"}
                  </Button>
                )}
                <button
                  className={tab === "accounts" ? "active" : ""}
                  onClick={() => {
                    setTab("accounts");
                    setSearch("");
                  }}
                >
                  Accounts
                </button>
                <button
                  className={tab === "quizzes" ? "active" : ""}
                  onClick={() => {
                    setTab("quizzes");
                    setSearch("");
                  }}
                >
                  All quizzes ({data?.quizzesList.length ?? 0})
                </button>
                <label className="search">
                  <Search size={17} />
                  <input
                    aria-label="Search dashboard"
                    placeholder="Search…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
              {tab === "accounts" && showCreate && (
                <form className="super-create-form" onSubmit={createAccount}>
                  <label>
                    Full name
                    <input name="name" required minLength={2} />
                  </label>
                  <label>
                    Email
                    <input name="email" type="email" required />
                  </label>
                  <label>
                    Temporary password
                    <input
                      name="password"
                      type="password"
                      required
                      minLength={12}
                      autoComplete="new-password"
                    />
                  </label>
                  <label>
                    Role
                    <select name="role">
                      <option value="student">Student</option>
                      <option value="admin">Teacher / Admin</option>
                    </select>
                  </label>
                  <Button>Create account</Button>
                </form>
              )}
              {tab === "accounts" ? (
                <div className="super-table-wrap">
                  <table className="super-table">
                    <thead>
                      <tr>
                        <th>Account</th>
                        <th>Role</th>
                        <th>Joined</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAccounts.map((a) => (
                        <tr key={a.id}>
                          <td>
                            <strong>{a.name}</strong>
                            <small>{a.email}</small>
                          </td>
                          <td>
                            <span className="badge open">
                              {a.role.replace("_", " ")}
                            </span>
                          </td>
                          <td>{new Date(a.createdAt).toLocaleDateString()}</td>
                          <td>
                            <select
                              aria-label={`Role for ${a.name}`}
                              value={a.role}
                              disabled={a.id === user.id}
                              onChange={(e) =>
                                void changeRole(
                                  a.id,
                                  e.target.value as User["role"],
                                )
                              }
                            >
                              <option value="student">Student</option>
                              <option value="admin">Teacher / Admin</option>
                              <option value="super_admin">Super admin</option>
                            </select>
                            <button
                              className="subtle-button"
                              disabled={a.id === user.id}
                              onClick={() => void deleteUser(a.id)}
                            >
                              Delete
                            </button>
                            <div className="account-ips">
                              {data?.knownIps
                                .filter((ip) => ip.userId === a.id)
                                .map((ip) => (
                                  <div key={ip.ipAddress}>
                                    <code>{ip.ipAddress}</code>
                                    <small>
                                      Last seen{" "}
                                      {new Date(ip.lastSeenAt).toLocaleString()}
                                    </small>
                                    <button
                                      className="subtle-button"
                                      onClick={() =>
                                        void setIpBlocked(
                                          a.id,
                                          ip.ipAddress,
                                          ip.blocked,
                                        )
                                      }
                                    >
                                      {ip.blocked ? "Unblock IP" : "Block IP"}
                                    </button>
                                  </div>
                                ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="super-table-wrap">
                  <table className="super-table">
                    <thead>
                      <tr>
                        <th>Quiz</th>
                        <th>Owner</th>
                        <th>Availability</th>
                        <th>Controls</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredQuizzes.map((q) => (
                        <tr key={q.id}>
                          <td>
                            <strong>{q.title}</strong>
                            <small>
                              {q.published
                                ? "Manually open"
                                : "Manually closed"}
                            </small>
                          </td>
                          <td>
                            {q.ownerName}
                            <small>{q.ownerEmail}</small>
                          </td>
                          <td>
                            {q.availableFrom
                              ? new Date(q.availableFrom).toLocaleString()
                              : "Anytime"}
                            <small>
                              {q.availableUntil
                                ? `Until ${new Date(q.availableUntil).toLocaleString()}`
                                : "No end date"}
                            </small>
                          </td>
                          <td>
                            <Button
                              className="secondary"
                              onClick={() =>
                                void toggleQuiz(q.id, !q.published)
                              }
                            >
                              {q.published ? "Close quiz" : "Reopen quiz"}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
function Workspace({ user, onLogout }: { user: User; onLogout: () => void }) {
  const admin = user.role === "admin";
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [view, setView] = useState<"dashboard" | "quizzes" | "completed">(
    "dashboard",
  );
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<"join" | "create" | null>(null);
  const [timerQuiz, setTimerQuiz] = useState<Quiz | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  async function refresh() {
    setError("");
    try {
      setQuizzes(
        await api<Quiz[]>(admin ? "/admin/quizzes" : "/student/quizzes"),
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(id);
  }, [toast]);
  async function logout() {
    try {
      await api("/auth/logout", post({}));
      onLogout();
    } catch (e) {
      setError(message(e));
    }
  }
  async function toggle(q: Quiz) {
    try {
      await api("/admin/quizzes/" + q.id, {
        method: "PATCH",
        body: JSON.stringify({ published: !q.published }),
      });
      await refresh();
    } catch (e) {
      setError(message(e));
    }
  }
  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setToast("Referral code copied");
    } catch {
      setToast("Select the code and copy it manually.");
    }
  }
  const completed = quizzes.filter((q) => q.submission).length;
  const totalResponses = quizzes.reduce(
    (sum, q) => sum + (q.submissions || 0),
    0,
  );
  const filtered = quizzes.filter(
    (q) =>
      q.title.toLowerCase().includes(search.toLowerCase()) &&
      (view !== "completed" || q.submission),
  );
  return (
    <div className="workspace">
      <aside className="sidebar">
        <Brand />
        <div className="workspace-badge">
          <span className="mini-icon green">
            <GraduationCap size={20} />
          </span>
          <div>
            {admin ? "Teaching workspace" : "Learning workspace"}
            <small>{admin ? "ADMIN ACCOUNT" : "STUDENT ACCOUNT"}</small>
          </div>
        </div>
        <span className="nav-label">WORKSPACE</span>
        <nav>
          <button
            className={view === "dashboard" && !selected ? "active" : ""}
            onClick={() => {
              setView("dashboard");
              setSelected(null);
            }}
          >
            <LayoutDashboard size={19} />
            Overview
          </button>
          <button
            className={view === "quizzes" && !selected ? "active" : ""}
            onClick={() => {
              setView("quizzes");
              setSelected(null);
            }}
          >
            <BookOpen size={19} />
            My quizzes<span className="nav-count">{quizzes.length}</span>
          </button>
          {!admin && (
            <button
              className={view === "completed" && !selected ? "active" : ""}
              onClick={() => {
                setView("completed");
                setSelected(null);
              }}
            >
              <CheckCircle2 size={19} />
              Completed
            </button>
          )}
        </nav>
        <div className="sidebar-tip">
          <Sparkles size={23} />
          <h4>
            {admin ? "Make room for curiosity." : "A little better, every day."}
          </h4>
          <p>
            {admin
              ? "Good questions turn a lesson into a discovery."
              : "Every quiz is a chance to see how far you’ve come."}
          </p>
        </div>
        <div className="profile">
          <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{user.name}</strong>
            <small>{admin ? "Administrator" : "Student"}</small>
          </div>
          <button
            className="icon-button"
            onClick={logout}
            aria-label="Sign out"
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <ChevronRight size={14} />
            <strong>
              {selected
                ? admin
                  ? "Quiz responses"
                  : "Your quiz"
                : view === "completed"
                  ? "Completed"
                  : view === "quizzes"
                    ? "My quizzes"
                    : "Overview"}
            </strong>
          </div>
          <span className="today">
            {new Date().toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </span>
          <span className="mobile-brand">quizroom.</span>
        </header>
        <main>
          <ErrorNotice error={error} />
          {selected ? (
            admin ? (
              <Results id={selected} back={() => setSelected(null)} />
            ) : (
              <TakeQuiz
                id={selected}
                user={user}
                back={() => {
                  setSelected(null);
                  void refresh();
                }}
              />
            )
          ) : (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">
                    {admin ? "YOUR TEACHING SPACE" : "YOUR LEARNING SPACE"}
                  </span>
                  <h1>
                    {view === "dashboard"
                      ? `Hello, ${user.name.split(" ")[0]}.`
                      : view === "completed"
                        ? "Look how far you’ve come."
                        : "Your quizzes, all together."}{" "}
                    <span className="greeting-dot" />
                  </h1>
                  <p className="muted">
                    {admin
                      ? "A fresh opportunity to inspire a little more learning."
                      : "A little curiosity goes a long way. Ready for what’s next?"}
                  </p>
                </div>
                <Button onClick={() => setModal(admin ? "create" : "join")}>
                  <Plus size={18} />
                  {admin ? "Create a quiz" : "Join a quiz"}
                </Button>
              </div>
              {view === "dashboard" && (
                <>
                  <section className="hero-banner">
                    <div>
                      <span className="eyebrow">
                        {admin
                          ? "LESS ADMIN. MORE IMPACT."
                          : "YOUR NEXT CHALLENGE AWAITS"}
                      </span>
                      <h2>
                        {admin
                          ? "Good questions.\nGreat possibilities."
                          : "Big ideas start with\na little curiosity."}
                      </h2>
                      <p>
                        {admin
                          ? "Build a quiz, share a code, and see learning happen."
                          : "Have a referral code? Your next discovery is just a click away."}
                      </p>
                      <button
                        className="text-button"
                        onClick={() => setModal(admin ? "create" : "join")}
                      >
                        {admin
                          ? "Let’s create something"
                          : "Enter a referral code"}
                        <ArrowRight size={17} />
                      </button>
                    </div>
                    <div className="hero-illustration" aria-hidden="true">
                      <div className="illustration-orbit" />
                      <div className="paper paper-back" />
                      <div className="paper paper-front">
                        <span className="paper-label">
                          A LITTLE BRAIN BOOST
                        </span>
                        <div className="paper-line long" />
                        <div className="paper-line" />
                        <div className="paper-answer">
                          <span>A</span>
                          <i />
                        </div>
                        <div className="paper-answer checked">
                          <span>B</span>
                          <i />
                          <Check size={15} />
                        </div>
                        <div className="paper-answer">
                          <span>C</span>
                          <i />
                        </div>
                      </div>
                      <span className="star-badge">
                        <Sparkles size={28} />
                      </span>
                    </div>
                  </section>
                  <div className="stats">
                    <Stat
                      label={admin ? "Total quizzes" : "Quizzes joined"}
                      value={quizzes.length}
                      note={
                        admin
                          ? "Ideas turned into learning"
                          : "Your learning collection"
                      }
                      icon={<BookOpen size={21} />}
                    />
                    <Stat
                      label={admin ? "Student responses" : "Quizzes completed"}
                      value={admin ? totalResponses : completed}
                      note={
                        admin
                          ? "Every answer tells a story"
                          : "One step further, every time"
                      }
                      icon={<Users size={21} />}
                    />
                    <Stat
                      label={admin ? "Open for responses" : "Ready to take"}
                      value={
                        quizzes.filter(
                          (q) => q.published && (admin || !q.submission),
                        ).length
                      }
                      note={
                        admin
                          ? "Ready for curious minds"
                          : "Your next opportunity"
                      }
                      icon={<ClipboardList size={21} />}
                    />
                  </div>
                </>
              )}
              <section className="quiz-section">
                <div className="section-heading">
                  <div>
                    <h2>
                      {view === "completed"
                        ? "Completed quizzes"
                        : "Your quizzes"}{" "}
                      <span className="count">{filtered.length}</span>
                    </h2>
                    <p>
                      {admin
                        ? "Create, share, and keep a pulse on your classroom."
                        : "Your own little collection of learning opportunities."}
                    </p>
                  </div>
                  <label className="search">
                    <Search size={17} />
                    <input
                      aria-label="Search quizzes"
                      placeholder="Search quizzes…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                </div>
                {loading ? (
                  <div className="empty">
                    <p>Loading your quizzes…</p>
                  </div>
                ) : !filtered.length ? (
                  <div className="empty">
                    <span className="empty-icon">
                      <BookOpen size={30} />
                    </span>
                    <h3>
                      {search
                        ? "No matching quizzes"
                        : view === "completed"
                          ? "Your progress starts here"
                          : admin
                            ? "Your first quiz is a blank canvas"
                            : "A new learning journey starts here"}
                    </h3>
                    <p>
                      {search
                        ? "Try another title."
                        : view === "completed"
                          ? "Finish a quiz and you’ll find your score right here."
                          : admin
                            ? "Create a quiz and invite your students with a referral code."
                            : "Enter the referral code from your teacher to join your first quiz."}
                    </p>
                    {!search && view !== "completed" && (
                      <Button
                        className="secondary"
                        onClick={() => setModal(admin ? "create" : "join")}
                      >
                        <Plus size={17} />
                        {admin
                          ? "Create your first quiz"
                          : "Join your first quiz"}
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="quiz-grid">
                    {filtered.map((q, i) => (
                      <article className="quiz-card" key={q.id}>
                        <div className="card-top">
                          <span className={"quiz-icon tone-" + (i % 3)}>
                            <BookOpen size={22} />
                          </span>
                          <span
                            className={
                              "badge " +
                              (q.submission
                                ? "complete"
                                : q.published
                                  ? "open"
                                  : "closed")
                            }
                          >
                            {q.submission
                              ? "Completed"
                              : q.published
                                ? "Open"
                                : "Closed"}
                          </span>
                        </div>
                        <h3>{q.title}</h3>
                        <p className="quiz-description">
                          {q.description ||
                            "A fresh chance to put your knowledge to the test."}
                        </p>
                        <div className="quiz-meta">
                          <span>
                            <ClipboardList size={14} />
                            {q.questions?.length ?? q.questionCount} questions
                          </span>
                          <span>
                            {admin
                              ? `${q.submissions} responses`
                              : q.submission
                                ? `Score: ${q.submission.score}/${q.submission.total}`
                                : "1 attempt"}
                          </span>
                        </div>
                        <p className="timer-help">
                          {q.timeLimitSeconds
                            ? `${q.timeLimitSeconds} seconds per question`
                            : "No time limit"}
                        </p>
                        <p className="timer-help">
                          {q.availableFrom || q.availableUntil
                            ? `${q.availableFrom ? new Date(q.availableFrom).toLocaleString() : "Now"} ? ${q.availableUntil ? new Date(q.availableUntil).toLocaleString() : "No end date"}`
                            : "Available anytime"}
                        </p>
                        {admin && (
                          <button
                            className="text-button timer-settings"
                            onClick={() => setTimerQuiz(q)}
                          >
                            <Clock size={14} />
                            Timer settings
                          </button>
                        )}
                        {admin && (
                          <div className="referral">
                            <span>
                              REFERRAL CODE<strong>{q.code}</strong>
                            </span>
                            <button
                              className="icon-button"
                              aria-label="Copy referral code"
                              onClick={() => void copy(q.code!)}
                            >
                              <Copy size={16} />
                            </button>
                          </div>
                        )}
                        <div className="card-footer">
                          <button
                            className="text-button"
                            disabled={!admin && !q.published && !q.submission}
                            onClick={() => setSelected(q.id)}
                          >
                            {admin
                              ? "View responses"
                              : q.submission
                                ? "View result"
                                : "Start quiz"}
                            <ArrowRight size={16} />
                          </button>
                          {admin && (
                            <button
                              className="subtle-button"
                              onClick={() => void toggle(q)}
                            >
                              {q.published ? "Close quiz" : "Reopen"}
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
              <footer className="main-footer">
                <span>Made for the joy of learning.</span>
                <span>
                  One question at a time <Sparkles size={13} />
                </span>
              </footer>
            </>
          )}
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          {toast}
        </div>
      )}
      {timerQuiz && (
        <Modal title="Quiz timer" close={() => setTimerQuiz(null)}>
          <TimerSettings
            quiz={timerQuiz}
            saved={() => {
              setTimerQuiz(null);
              void refresh();
              setToast("Timer settings saved for new attempts.");
            }}
          />
        </Modal>
      )}
      {modal === "join" && (
        <Modal title="Join a quiz" close={() => setModal(null)}>
          <JoinQuiz
            joined={(id) => {
              setModal(null);
              setSelected(id);
              void refresh();
            }}
          />
        </Modal>
      )}
      {modal === "create" && (
        <Modal title="Create a quiz" close={() => setModal(null)}>
          <CreateQuiz
            created={() => {
              setModal(null);
              void refresh();
              setToast(
                "Quiz created. Share the referral code with your students.",
              );
            }}
          />
        </Modal>
      )}
    </div>
  );
}
function Stat({
  label,
  value,
  note,
  icon,
}: {
  label: string;
  value: number;
  note: string;
  icon: ReactNode;
}) {
  return (
    <div className="stat">
      <div>
        <span>{label}</span>
        <strong>{value.toString().padStart(2, "0")}</strong>
        <small>{note}</small>
      </div>
      <span className="stat-icon">{icon}</span>
    </div>
  );
}
function JoinQuiz({ joined }: { joined: (id: string) => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = new FormData(e.currentTarget);
      const result = await api<{ id: string }>(
        "/student/join",
        post({ code: data.get("code") }),
      );
      joined(result.id);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <span className="empty-icon">
        <Ticket size={28} />
      </span>
      <h2>A code to something new.</h2>
      <p className="muted">
        Enter the 12-character referral code your teacher shared with you.
        Opening a timed quiz starts its countdown, which continues if you leave.
      </p>
      <form onSubmit={submit}>
        <ErrorNotice error={error} />
        <label>
          Referral code
          <input
            autoFocus
            className="code-input"
            name="code"
            placeholder="A1B2C3D4E5F6"
            minLength={12}
            maxLength={12}
            required
            autoComplete="off"
          />
        </label>
        <Button disabled={busy}>
          {busy ? "Finding your quiz…" : "Join quiz"}
          <ArrowRight size={18} />
        </Button>
      </form>
    </>
  );
}
function TimerField({ value }: { value?: number | null }) {
  return (
    <label>
      Seconds per question
      <input
        name="timeLimitSeconds"
        type="number"
        min={1}
        max={3600}
        step={1}
        defaultValue={value ?? ""}
        placeholder="No time limit"
      />
      <span className="timer-help">
        Leave blank for no limit, or enter 1–3,600 seconds for each question.
        Each question starts its own timer when displayed.
      </span>
    </label>
  );
}
function TimerSettings({ quiz, saved }: { quiz: Quiz; saved: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(e.currentTarget);
    const value = form.get("timeLimitSeconds");
    try {
      await api("/admin/quizzes/" + quiz.id, {
        method: "PATCH",
        body: JSON.stringify({
          timeLimitSeconds: value ? Number(value) : null,
          availableFrom: localDateTimeToIso(
            form.get("availableFrom") as string,
          ),
          availableUntil: localDateTimeToIso(
            form.get("availableUntil") as string,
          ),
        }),
      });
      saved();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h2>Quiz timer</h2>
      <p className="muted">
        {quiz.title}. Changes apply only to attempts that have not started;
        existing timers stay unchanged.
      </p>
      <form onSubmit={submit}>
        <ErrorNotice error={error} />
        <TimerField value={quiz.timeLimitSeconds} />
        <Button disabled={busy}>{busy ? "Saving…" : "Save timer"}</Button>
      </form>
    </>
  );
}
function parsePastedQuestions(text: string) {
  const normalized = text
    .replace(/\r/g, "")
    .replace(/_{3,}\s*(?=\d+\s*\.)/g, "\n");
  const blocks = normalized.split(/(?:^|\n)\s*\d+\s*\.\s*\n/g).slice(1);
  if (!blocks.length)
    throw new Error(
      "No numbered questions found. Start each question with a number and a period.",
    );
  return blocks.map((block, index) => {
    const lines = block
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const answerLine = lines.shift()?.match(/^([A-F])\s*\)?$/i);
    if (!answerLine)
      throw new Error(
        `Question ${index + 1}: add the correct answer letter (A–F) on the line after the question number.`,
      );
    const correctLetter = answerLine[1].toUpperCase();
    let current: "prompt" | "option" = "prompt";
    let prompt = "";
    const options: { letter: string; text: string }[] = [];
    for (const line of lines) {
      const option = line.match(/^([A-F])\s*[).:-]\s*(.*)$/i);
      if (option) {
        current = "option";
        options.push({
          letter: option[1].toUpperCase(),
          text: option[2].trim(),
        });
      } else if (current === "prompt") prompt += (prompt ? " " : "") + line;
      else if (options.length) options[options.length - 1].text += " " + line;
    }
    const correctIndex = options.findIndex(
      (option) => option.letter === correctLetter,
    );
    if (prompt.length < 3)
      throw new Error(`Question ${index + 1}: question text is missing.`);
    if (options.length < 2 || options.some((option) => !option.text))
      throw new Error(
        `Question ${index + 1}: add at least two complete A)–F) options.`,
      );
    if (new Set(options.map((option) => option.letter)).size !== options.length)
      throw new Error(`Question ${index + 1}: duplicate option letters found.`);
    if (correctIndex < 0)
      throw new Error(
        `Question ${index + 1}: answer ${correctLetter} has no matching option.`,
      );
    return {
      prompt,
      options: options.map((option) => option.text),
      correctIndex,
    };
  });
}
function CreateQuiz({ created }: { created: () => void }) {
  const [questions, setQuestions] = useState([
    { prompt: "", options: ["", "", "", ""], correctIndex: 0 },
  ]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pastedText, setPastedText] = useState("");
  const [importMessage, setImportMessage] = useState("");
  const update = (index: number, values: Partial<(typeof questions)[number]>) =>
    setQuestions((old) =>
      old.map((q, i) => (i === index ? { ...q, ...values } : q)),
    );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(e.currentTarget);
    try {
      await api(
        "/admin/quizzes",
        post({
          title: data.get("title"),
          description: data.get("description"),
          timeLimitSeconds: data.get("timeLimitSeconds")
            ? Number(data.get("timeLimitSeconds"))
            : null,
          availableFrom: localDateTimeToIso(
            data.get("availableFrom") as string,
          ),
          availableUntil: localDateTimeToIso(
            data.get("availableUntil") as string,
          ),
          questions,
        }),
      );
      created();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <span className="eyebrow">MAKE SOMETHING WORTH DISCOVERING</span>
      <h2>Create a quiz</h2>
      <p className="muted">
        Add your questions and choose the correct answer. We’ll make a referral
        code for you.
      </p>
      <form onSubmit={submit}>
        <ErrorNotice error={error} />
        <details className="paste-import">
          <summary>Paste questions with answer letters</summary>
          <p className="timer-help">
            Use numbered questions, put the correct letter on the next line,
            then list options such as A) answer. Wrapped lines are combined
            automatically.
          </p>
          <textarea
            aria-label="Paste quiz questions"
            value={pastedText}
            onChange={(event) => {
              setPastedText(event.target.value);
              setImportMessage("");
            }}
            placeholder={
              "1.\nB\nWhat is the primary purpose of an IDE?\nA) Streamline databases\nB) Streamline software development\nC) Create user interfaces\nD) Streamline business processes"
            }
            rows={9}
          />
          <Button
            type="button"
            className="secondary"
            onClick={() => {
              try {
                const imported = parsePastedQuestions(pastedText);
                setQuestions(imported);
                setImportMessage(
                  `${imported.length} questions imported. Review the answers before publishing.`,
                );
                setError("");
              } catch (e) {
                setImportMessage("");
                setError(message(e));
              }
            }}
          >
            Import questions
          </Button>
          {importMessage && (
            <p className="import-success" role="status">
              {importMessage}
            </p>
          )}
        </details>
        <label>
          Quiz title
          <input
            name="title"
            placeholder="e.g. A little introduction to biology"
            minLength={3}
            maxLength={120}
            required
          />
        </label>
        <label>
          Description <span className="optional">(optional)</span>
          <textarea
            name="description"
            placeholder="What will your students discover?"
            maxLength={1000}
            rows={2}
          />
        </label>
        <TimerField />
        <AvailabilityFields />
        <div className="question-editor">
          {questions.map((q, i) => (
            <fieldset key={i}>
              <legend>Question {i + 1}</legend>
              {questions.length > 1 && (
                <button
                  type="button"
                  className="icon-button remove-question"
                  aria-label={"Remove question " + (i + 1)}
                  onClick={() =>
                    setQuestions(questions.filter((_, n) => n !== i))
                  }
                >
                  <Trash2 size={16} />
                </button>
              )}
              <label>
                Question
                <input
                  value={q.prompt}
                  placeholder="Ask a good question…"
                  onChange={(e) => update(i, { prompt: e.target.value })}
                  required
                  minLength={3}
                  maxLength={1000}
                />
              </label>
              <p className="option-help">
                Select the circle beside the correct answer.
              </p>
              {q.options.map((option, n) => (
                <div className="editor-option" key={n}>
                  <input
                    type="radio"
                    name={"correct-" + i}
                    checked={q.correctIndex === n}
                    onChange={() => update(i, { correctIndex: n })}
                    aria-label={"Mark option " + (n + 1) + " correct"}
                  />
                  <input
                    aria-label={"Question " + (i + 1) + ", option " + (n + 1)}
                    value={option}
                    onChange={(e) =>
                      update(i, {
                        options: q.options.map((v, k) =>
                          k === n ? e.target.value : v,
                        ),
                      })
                    }
                    placeholder={"Option " + String.fromCharCode(65 + n)}
                    required
                    maxLength={300}
                  />
                </div>
              ))}
            </fieldset>
          ))}
        </div>
        <Button
          type="button"
          className="secondary"
          disabled={questions.length >= 50}
          onClick={() =>
            setQuestions([
              ...questions,
              { prompt: "", options: ["", "", "", ""], correctIndex: 0 },
            ])
          }
        >
          <Plus size={16} />
          Add question
        </Button>
        <div className="publish-footer">
          <small>
            {questions.length} question{questions.length !== 1 ? "s" : ""} · One
            attempt per student
          </small>
          <Button disabled={busy}>
            {busy ? "Publishing…" : "Publish quiz"}
            <ArrowRight size={17} />
          </Button>
        </div>
      </form>
    </>
  );
}
function localDateTimeToIso(value: string) {
  return value ? new Date(value).toISOString() : null;
}
function isoToLocalDateTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function AvailabilityFields({ quiz }: { quiz?: Quiz }) {
  return (
    <fieldset className="availability-fields">
      <legend>Quiz availability</legend>
      <p className="timer-help">
        Optional. Dates and times use your device’s local timezone. The quiz
        opens and closes automatically within this window.
      </p>
      <label>
        Available from
        <input
          name="availableFrom"
          aria-label="Available from"
          type="datetime-local"
          defaultValue={isoToLocalDateTime(quiz?.availableFrom)}
        />
      </label>
      <label>
        Available until
        <input
          name="availableUntil"
          aria-label="Available until"
          type="datetime-local"
          defaultValue={isoToLocalDateTime(quiz?.availableUntil)}
        />
      </label>
    </fieldset>
  );
}
function TakeQuiz({
  id,
  back,
  user,
}: {
  id: string;
  back: () => void;
  user: User;
}) {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [answer, setAnswer] = useState<number | undefined>();
  const [remaining, setRemaining] = useState<number | null>(null);
  const deadline = useRef<number | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const saveSerial = useRef(0);
  const currentIndex = useRef(-1);
  const expired = remaining === 0;
  const question = quiz?.questions?.[0];
  const last = !!quiz && quiz.questionIndex === quiz.questionCount! - 1;
  const protectedQuiz = Boolean(quiz && !quiz.submission);
  const protectionNotice = useQuizProtection(protectedQuiz, () => void advance(true));
  function applyState(next: Quiz) {
    if ((next.questionIndex ?? 0) < currentIndex.current) return;
    currentIndex.current = next.questionIndex ?? 0;
    setQuiz(next);
    setAnswer(
      next.questions?.[0]
        ? next.draftAnswers?.[next.questions[0].id]
        : undefined,
    );
    deadline.current =
      next.expiresAt && !next.submission
        ? performance.now() +
          Math.max(0, Date.parse(next.expiresAt) - Date.parse(next.serverNow!))
        : null;
    setRemaining(
      deadline.current === null
        ? null
        : Math.max(0, Math.ceil((deadline.current - performance.now()) / 1000)),
    );
    setError("");
  }
  useEffect(() => {
    let cancelled = false;
    api<Quiz>("/student/quizzes/" + id)
      .then((q) => {
        if (!cancelled) applyState(q);
      })
      .catch((e) => {
        if (!cancelled) setError(message(e));
      });
    return () => {
      cancelled = true;
    };
  }, [id]);
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (deadline.current !== null)
        setRemaining(
          Math.max(0, Math.ceil((deadline.current - performance.now()) / 1000)),
        );
    }, 250);
    return () => window.clearInterval(interval);
  }, []);
  useEffect(() => {
    if (!expired || quiz?.submission) return;
    setConfirm(false);
    let cancelled = false;
    const advanceExpired = async () => {
      try {
        const next = await api<Quiz>("/student/quizzes/" + id);
        if (!cancelled) applyState(next);
      } catch {
        if (!cancelled)
          setError(
            "Time is up. Reconnecting to load the next question or your result. Late answers will not count.",
          );
      }
    };
    void advanceExpired();
    const retry = window.setInterval(() => void advanceExpired(), 3000);
    return () => {
      cancelled = true;
      window.clearInterval(retry);
    };
  }, [expired, quiz?.submission, quiz?.questionIndex, id]);
  function chooseAnswer(option: number) {
    if (!question || expired || busy) return;
    const questionId = question.id;
    const index = currentIndex.current;
    const serial = ++saveSerial.current;
    setAnswer(option);
    setSaving(true);
    setError("");
    saveQueue.current = saveQueue.current.then(async () => {
      try {
        if (index !== currentIndex.current) return;
        const next = await api<Quiz>("/student/quizzes/" + id + "/answers", {
          method: "PUT",
          body: JSON.stringify({ questionId, answer: option }),
        });
        if (
          (next.questionIndex ?? 0) > currentIndex.current ||
          serial === saveSerial.current
        )
          applyState(next);
      } catch (e) {
        if (index === currentIndex.current && serial === saveSerial.current) {
          setError(
            "Answer was not saved. Select it again to retry. " + message(e),
          );
          setAnswer(undefined);
        }
      } finally {
        if (serial === saveSerial.current) setSaving(false);
      }
    });
  }
  async function advance(skipUnanswered = false) {
    if (!question || busy || expired) return;
    setBusy(true);
    setError("");
    setConfirm(false);
    try {
      applyState(
        await api<Quiz>(
          "/student/quizzes/" + id + "/advance",
          post({ questionId: question.id, answer, skipUnanswered }),
        ),
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!saving) return;
    const guard = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [saving]);
  const leave = () => {
    if (
      !saving ||
      window.confirm(
        "Your answer is still saving. Leave anyway? The current question timer will continue.",
      )
    )
      back();
  };
  return (
    <div className={"quiz-taking" + (protectedQuiz ? " protected-quiz" : "")}>
      <button className="text-button back-button" onClick={leave}>
        <ArrowLeft size={17} />
        Back to your quizzes
      </button>
      <ErrorNotice error={error} />
      {quiz ? (
        quiz.submission ? (
          <div className="result-summary">
            <span className="result-icon">
              <CheckCircle2 size={42} />
            </span>
            <span className="eyebrow">ANOTHER STEP FORWARD</span>
            <h1>That’s a wrap.</h1>
            <p className="muted">
              You’ve completed {quiz.title}. Your answers are with your teacher.
            </p>
            <div className="score">
              {quiz.submission.score}
              <span> / {quiz.submission.total}</span>
            </div>
            <p>
              {Math.round(
                (quiz.submission.score / quiz.submission.total) * 100,
              )}
              % correct
            </p>
            <Button onClick={back}>
              Back to my quizzes
              <ArrowRight size={17} />
            </Button>
          </div>
        ) : (
          <>
            <div className="page-heading">
              <div>
                <span className="eyebrow">ONE QUESTION AT A TIME</span>
                <h1>{quiz.title}</h1>
                <p className="muted">{quiz.description}</p>
              </div>
            </div>
            <div className="quiz-progress">
              <span>
                Question {(quiz.questionIndex ?? 0) + 1} of {quiz.questionCount}
              </span>
              <span>
                {saving ? "Saving answer..." : "Answers saved as you go"}
              </span>
              <progress
                value={quiz.questionIndex ?? 0}
                max={quiz.questionCount}
              />
            </div>
            {remaining !== null && (
              <div
                className={
                  "quiz-timer " + (remaining <= 60 ? "timer-warning" : "")
                }
              >
                <Clock size={19} />
                <span>
                  {expired
                    ? "Time is up. Moving on..."
                    : "Time for this question"}
                </span>
                <strong role="timer" aria-label="Time remaining">
                  {Math.floor(remaining / 60)
                    .toString()
                    .padStart(2, "0")}
                  :{(remaining % 60).toString().padStart(2, "0")}
                </strong>
                <small>
                  This question locks when time runs out. The next question gets
                  a fresh timer.
                </small>
              </div>
            )}
            <p className="quiz-integrity-notice" role="status">
              {protectionNotice ||
                "Answer independently. Copying, pasting, and printing are disabled. Once you move on, you cannot return to this question."}
            </p>
            {question ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (last) setConfirm(true);
                  else void advance();
                }}
              >
                <fieldset
                  className="answer-card"
                  key={question.id}
                  disabled={expired || busy}
                >
                  <legend>
                    QUESTION{" "}
                    {String((quiz.questionIndex ?? 0) + 1).padStart(2, "0")}
                  </legend>
                  <div className="quiz-watermark" aria-hidden="true">
                    {Array.from({ length: 3 }, (_, index) => (
                      <span key={index}>
                        {user.name} / {user.id.slice(0, 8)} / Quizroom
                      </span>
                    ))}
                  </div>
                  <h2>{question.prompt}</h2>
                  {question.options.map((option, index) => (
                    <label
                      key={index}
                      className={
                        "answer-option " + (answer === index ? "chosen" : "")
                      }
                    >
                      <input
                        required
                        type="radio"
                        name={question.id}
                        checked={answer === index}
                        onChange={() => void chooseAnswer(index)}
                      />
                      <span className="option-letter">
                        {String.fromCharCode(65 + index)}
                      </span>
                      <span>{option}</span>
                      {answer === index && <CheckCircle2 size={18} />}
                    </label>
                  ))}
                </fieldset>
                <div className="submit-row">
                  <p className="muted">
                    {last
                      ? "Submit to finish your quiz."
                      : "Your answer locks when you continue."}
                  </p>
                  <Button
                    disabled={busy || expired || answer === undefined}
                  >
                    {last ? "Submit quiz" : "Next question"}
                    <ArrowRight size={17} />
                  </Button>
                </div>
              </form>
            ) : (
              <p className="muted">
                The quiz is closed. Return to your dashboard and try again when
                it reopens.
              </p>
            )}
          </>
        )
      ) : (
        !error && <p>Loading your quiz...</p>
      )}
      {confirm && (
        <Modal title="Submit quiz" close={() => setConfirm(false)}>
          <h2>Ready to hand it in?</h2>
          <p className="muted">
            This is the final question. Submit to lock your answer and see your
            score.
          </p>
          <div className="modal-actions">
            <Button className="secondary" onClick={() => setConfirm(false)}>
              Keep reviewing
            </Button>
            <Button
              disabled={busy || expired}
              onClick={() => void advance()}
            >
              Yes, submit
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
function Results({ id, back }: { id: string; back: () => void }) {
  const [data, setData] = useState<{ quiz: Quiz; results: Result[] } | null>(
    null,
  );
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  useEffect(() => {
    api<{ quiz: Quiz; results: Result[] }>("/admin/quizzes/" + id + "/results")
      .then(setData)
      .catch((e) => setError(message(e)));
  }, [id]);
  return (
    <>
      <button className="text-button back-button" onClick={back}>
        <ArrowLeft size={17} />
        Back to your quizzes
      </button>
      <ErrorNotice error={error} />
      {data ? (
        <>
          <div className="page-heading">
            <div>
              <span className="eyebrow">EVERY ANSWER TELLS A STORY</span>
              <h1>{data.quiz.title}</h1>
              <p className="muted">
                {data.results.length} student response
                {data.results.length !== 1 ? "s" : ""} · Select a student to
                review their answers.
              </p>
            </div>
            <span className="badge open">Code: {data.quiz.code}</span>
          </div>
          {!data.results.length ? (
            <div className="empty">
              <span className="empty-icon">
                <Users size={30} />
              </span>
              <h3>Waiting for a little curiosity</h3>
              <p>
                Share referral code <strong>{data.quiz.code}</strong> with your
                students. Submitted answers will appear here.
              </p>
            </div>
          ) : (
            <div className="responses">
              {data.results.map((r) => (
                <article className="response" key={r.id}>
                  <button
                    className="response-header"
                    onClick={() => setExpanded(expanded === r.id ? null : r.id)}
                    aria-expanded={expanded === r.id}
                  >
                    <span className="avatar">{r.student.name.charAt(0)}</span>
                    <span className="response-name">
                      <strong>{r.student.name}</strong>
                      <small>{r.student.email}</small>
                    </span>
                    <span className="response-date">
                      {new Date(r.submittedAt!).toLocaleString()}
                    </span>
                    <span className="score-pill">
                      {r.score}/{r.total} ·{" "}
                      {Math.round((r.score / r.total) * 100)}%
                    </span>
                    <ChevronRight size={18} />
                  </button>
                  {expanded === r.id && (
                    <div className="answer-review">
                      {data.quiz.questions!.map((q, i) => (
                        <div key={q.id} className="review-question">
                          <h4>
                            {i + 1}. {q.prompt}
                          </h4>
                          <p
                            className={
                              r.answers[q.id] === q.correctIndex
                                ? "correct-text"
                                : "incorrect-text"
                            }
                          >
                            Student answer:{" "}
                            {q.options[r.answers[q.id]] ?? "Not answered"}{" "}
                            {r.answers[q.id] === q.correctIndex ? "✓" : "✕"}
                          </p>
                          <p className="muted">
                            Correct answer: {q.options[q.correctIndex!]}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      ) : (
        !error && <p>Loading responses…</p>
      )}
    </>
  );
}
