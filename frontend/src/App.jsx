import { useEffect, useState } from "react";
import AuthPage from "./components/AuthPage.jsx";
import NotesWorkspace from "./components/NotesWorkspace.jsx";

const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";

function App() {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [apiStatus, setApiStatus] = useState("checking");
  const [databaseStatus, setDatabaseStatus] = useState("unknown");
  const [aiConfigured, setAiConfigured] = useState(false);
  const [authMessage, setAuthMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadSession() {
      try {
        const healthResponse = await fetch(`${apiUrl}/api/health`, {
          signal: controller.signal,
        });
        if (!healthResponse.ok) {
          throw new Error("The API health check failed.");
        }
        const health = await healthResponse.json();
        setApiStatus("online");
        setDatabaseStatus(health.database);
        setAiConfigured(Boolean(health.aiConfigured));

        const sessionResponse = await fetch(`${apiUrl}/api/auth/me`, {
          credentials: "include",
          signal: controller.signal,
        });
        const session = await sessionResponse.json();
        if (sessionResponse.ok) {
          setUser(session.user);
        } else if (sessionResponse.status !== 401) {
          setAuthMessage(session.message || "Could not check your sign-in status.");
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          setApiStatus("offline");
        }
      } finally {
        setIsLoading(false);
      }
    }

    loadSession();
    return () => controller.abort();
  }, []);

  async function signOut() {
    try {
      const response = await fetch(`${apiUrl}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Could not sign out. Please try again.");
      }
      setUser(null);
      setAuthMessage("");
    } catch (error) {
      setAuthMessage(error.message);
    }
  }

  if (isLoading) {
    return (
      <main className="grid min-h-screen place-items-center text-sm text-slate-500">
        Connecting to your study space…
      </main>
    );
  }

  if (!user) {
    return (
      <AuthPage
        apiStatus={apiStatus}
        databaseStatus={databaseStatus}
        initialMessage={authMessage}
        onAuthenticated={setUser}
      />
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f8f5]">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
        <a href="/" className="flex items-center gap-3" aria-label="Studywise home">
          <span className="grid size-10 place-items-center rounded-xl bg-emerald-700 text-lg font-bold text-white">
            S
          </span>
          <span className="text-lg font-semibold tracking-tight">studywise</span>
        </a>
        <button
          className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          onClick={signOut}
          type="button"
        >
          Sign out
        </button>
      </header>
      <section className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-sm font-semibold text-emerald-700">YOUR STUDY SPACE</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-900">
          Welcome, {user.name}.
        </h1>
        <p className="mt-4 text-lg leading-8 text-slate-600">
          Upload PDFs, TXT files, or DOCX documents and turn them into summaries,
          quizzes, flashcards, and answers.
        </p>
        {authMessage && (
          <p className="mt-5 text-sm text-red-700" role="alert">
            {authMessage}
          </p>
        )}
        <div className="mt-10 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
          <p className="text-sm font-semibold text-slate-900">Account details</p>
          <p className="mt-3 text-sm text-slate-600">{user.email}</p>
          <p className="mt-6 text-xs text-slate-500" role="status" aria-live="polite">
            {apiStatus === "online"
              ? databaseStatus === "connected"
                ? "API and database connected"
                : "API connected · database not connected"
              : "API unavailable"}
          </p>
        </div>
        <NotesWorkspace apiUrl={apiUrl} aiConfigured={aiConfigured} />
      </section>
    </main>
  );
}

export default App;
