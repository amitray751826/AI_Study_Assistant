import { useState } from "react";

const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";

function AuthPage({ apiStatus, databaseStatus, initialMessage, onAuthenticated }) {
  const [mode, setMode] = useState("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState(initialMessage);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");
    setIsSubmitting(true);

    const payload = { email, password };
    if (mode === "register") {
      payload.name = name;
    }

    try {
      const response = await fetch(`${apiUrl}/api/auth/${mode}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Could not complete your request.");
      }
      onAuthenticated(result.user);
    } catch (error) {
      setMessage(error.message || "Could not reach the server. Check that the backend is running.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const apiOnline = apiStatus === "online";
  const statusText =
    apiStatus === "checking"
      ? "Checking connection"
      : apiOnline
        ? databaseStatus === "connected"
          ? "API and database connected"
          : "API connected · database not connected"
        : "API unavailable · start the backend";

  return (
    <main className="min-h-screen bg-[#f7f8f5]">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
        <a href="/" className="flex items-center gap-3" aria-label="Studywise home">
          <span className="grid size-10 place-items-center rounded-xl bg-emerald-700 text-lg font-bold text-white">
            S
          </span>
          <span className="text-lg font-semibold tracking-tight">studywise</span>
        </a>
        <span className="hidden rounded-full border border-emerald-900/10 bg-white px-4 py-2 text-sm font-medium text-slate-600 sm:inline-flex">
          Your AI study companion
        </span>
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-12 px-6 pb-16 pt-8 lg:grid-cols-[1.05fr_0.95fr] lg:px-10 lg:pb-24 lg:pt-12">
        <div>
          <div className="mb-7 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-800">
            <span className="size-2 rounded-full bg-emerald-500" />
            Make studying feel simpler
          </div>
          <h1 className="max-w-2xl text-5xl font-semibold leading-[1.08] tracking-[-0.05em] text-slate-900 sm:text-6xl lg:text-7xl">
            Your notes, made{" "}
            <span className="text-emerald-700">easier to learn.</span>
          </h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-slate-600">
            A calmer way to understand class notes and get ready for your next
            exam. Your AI study workspace starts here.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <span
              className={`size-2.5 rounded-full ${
                apiOnline ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            <span role="status" aria-live="polite">{statusText}</span>
          </div>

          <div className="mt-12 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4">
            {["Summaries", "Explanations", "Quizzes", "Flashcards"].map((feature) => (
              <div
                key={feature}
                className="rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4 text-sm font-medium leading-5 text-slate-700"
              >
                {feature}
              </div>
            ))}
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <div className="absolute -inset-8 rounded-[3rem] bg-emerald-100/70 blur-3xl" />
          <div className="relative rounded-[2rem] border border-white bg-white p-6 shadow-[0_28px_90px_-40px_rgba(15,70,48,0.35)] sm:p-8">
            <p className="text-sm font-semibold text-emerald-700">
              {mode === "register" ? "GET STARTED" : "WELCOME BACK"}
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              {mode === "register" ? "Create your account" : "Sign in to studywise"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {mode === "register"
                ? "Your study space is just a few details away."
                : "Pick up where you left off."}
            </p>

            <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
              {mode === "register" && (
                <label className="block text-sm font-medium text-slate-700">
                  Name
                  <input
                    autoComplete="name"
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-700/10"
                    maxLength={80}
                    minLength={2}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Your name"
                    required
                    value={name}
                  />
                </label>
              )}
              <label className="block text-sm font-medium text-slate-700">
                Email
                <input
                  autoComplete="email"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-700/10"
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  required
                  type="email"
                  value={email}
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Password
                <input
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-700/10"
                  maxLength={72}
                  minLength={mode === "register" ? 8 : undefined}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === "register" ? "At least 8 characters" : "Your password"}
                  required
                  type="password"
                  value={password}
                />
              </label>

              {message && (
                <p className="text-sm leading-5 text-red-700" role="alert">
                  {message}
                </p>
              )}

              <button
                className="w-full rounded-xl bg-emerald-700 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isSubmitting}
                type="submit"
              >
                {isSubmitting
                  ? "Please wait…"
                  : mode === "register"
                    ? "Create account"
                    : "Sign in"}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-600">
              {mode === "register" ? "Already have an account?" : "New to studywise?"}{" "}
              <button
                className="font-semibold text-emerald-700 hover:text-emerald-900"
                onClick={() => {
                  setMode(mode === "register" ? "login" : "register");
                  setMessage("");
                }}
                type="button"
              >
                {mode === "register" ? "Sign in" : "Create account"}
              </button>
            </p>
          </div>
        </div>
      </section>
      <footer className="border-t border-slate-200/80">
        <div className="mx-auto max-w-7xl px-6 py-5 text-xs text-slate-500 lg:px-10">
          Studywise · AI Study Assistant
        </div>
      </footer>
    </main>
  );
}

export default AuthPage;
