import { useEffect, useRef, useState } from "react";

const maxFileSize = 10 * 1024 * 1024;

function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value) {
  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function fileExtension(name) {
  const extension = name.split(".").pop()?.toUpperCase();
  return ["PDF", "TXT", "DOCX"].includes(extension) ? extension : "FILE";
}

function NotesWorkspace({ apiUrl, aiConfigured }) {
  const [notes, setNotes] = useState([]);
  const [selectedNote, setSelectedNote] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatQuestion, setChatQuestion] = useState("");
  const [aiOutput, setAiOutput] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const fileInputRef = useRef(null);

  async function loadNotes(signal) {
    try {
      const response = await fetch(`${apiUrl}/api/notes`, {
        credentials: "include",
        signal,
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Could not load your documents.");
      }
      setNotes(result.notes);
      if (!selectedNote && result.notes.length) {
        setSelectedNote(result.notes[0]);
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        setErrorMessage(error.message || "Could not load your documents.");
      }
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    loadNotes(controller.signal);
    return () => controller.abort();
  }, [apiUrl]);

  useEffect(() => {
    if (!selectedNote) {
      setChatMessages([]);
      return;
    }
    const controller = new AbortController();
    async function loadChat() {
      try {
        const response = await fetch(`${apiUrl}/api/notes/${selectedNote.id}/chat`, {
          credentials: "include",
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.message || "Could not load chat history.");
        }
        setChatMessages(result.messages);
      } catch (error) {
        if (error.name !== "AbortError") {
          setChatMessages([]);
        }
      }
    }
    setAiOutput(null);
    loadChat();
    return () => controller.abort();
  }, [apiUrl, selectedNote?.id]);

  function handleUpload(event) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!selectedFile) {
      setErrorMessage("Choose a PDF, TXT, or DOCX file first.");
      return;
    }

    const name = selectedFile.name.toLowerCase();
    const supported =
      name.endsWith(".pdf") || name.endsWith(".txt") || name.endsWith(".docx");
    if (!supported) {
      setErrorMessage("Unsupported file type. Choose PDF, TXT, or DOCX.");
      return;
    }
    if (selectedFile.size === 0) {
      setErrorMessage("The selected file is empty.");
      return;
    }
    if (selectedFile.size > maxFileSize) {
      setErrorMessage("The file must be 10 MB or smaller.");
      return;
    }

    const formData = new FormData();
    formData.append("file", selectedFile);
    const request = new XMLHttpRequest();
    request.open("POST", `${apiUrl}/api/notes`);
    request.withCredentials = true;
    request.upload.onprogress = (progressEvent) => {
      if (progressEvent.lengthComputable) {
        setUploadProgress(
          Math.round((progressEvent.loaded / progressEvent.total) * 100)
        );
      }
    };
    request.onload = () => {
      let result = {};
      try {
        result = JSON.parse(request.responseText);
      } catch {
        result = {};
      }
      if (request.status >= 200 && request.status < 300) {
        setNotes((current) => [result.note, ...current]);
        setSelectedNote(result.note);
        setSuccessMessage("Document uploaded and text extracted successfully.");
      } else {
        if (result.note) {
          setNotes((current) => [result.note, ...current]);
          setSelectedNote(result.note);
        }
        setErrorMessage(result.message || "The document could not be uploaded.");
      }
      setSelectedFile(null);
      setUploadProgress(0);
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    };
    request.onerror = () => {
      setErrorMessage("Could not reach the server. Try again.");
      setUploadProgress(0);
      setIsUploading(false);
    };
    setIsUploading(true);
    setUploadProgress(0);
    request.send(formData);
  }

  async function runAi(action, question = "") {
    if (!aiConfigured) {
      setErrorMessage(
        "AI is not configured. Add GEMINI_API_KEY to backend/.env and restart the backend."
      );
      return;
    }
    if (!selectedNote) {
      setErrorMessage("Select a document first.");
      return;
    }
    if (selectedNote.extractionStatus !== "ready") {
      setErrorMessage(
        selectedNote.extractionError ||
          "This document is not ready for AI processing."
      );
      return;
    }

    setIsGenerating(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const response = await fetch(`${apiUrl}/api/notes/${selectedNote.id}/ai`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, question }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "The AI request failed.");
      }

      if (action === "chat") {
        setChatMessages((current) => [
          ...current,
          { role: "user", content: question, createdAt: new Date().toISOString() },
          { role: "assistant", content: result.text, createdAt: new Date().toISOString() },
        ]);
        setChatQuestion("");
      } else {
        setAiOutput({ action, ...result });
      }
      setSuccessMessage("AI response generated.");
    } catch (error) {
      setErrorMessage(error.message || "Could not generate an AI response.");
    } finally {
      setIsGenerating(false);
    }
  }

  function renderAiOutput() {
    if (!aiOutput) {
      return null;
    }
    if (aiOutput.text) {
      return (
        <div className="whitespace-pre-wrap text-sm leading-7 text-slate-700">
          {aiOutput.text}
        </div>
      );
    }

    if (aiOutput.action === "quiz") {
      const questions = Array.isArray(aiOutput.data) ? aiOutput.data : aiOutput.data?.questions || [];
      return (
        <ol className="space-y-5">
          {questions.map((item, index) => (
            <li key={index} className="rounded-xl bg-slate-50 p-4">
              <p className="text-sm font-semibold text-slate-900">
                {index + 1}. {item.question}
              </p>
              <ol className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                {(item.options || []).map((option, optionIndex) => (
                  <li key={optionIndex} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    {String.fromCharCode(65 + optionIndex)}. {option}
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-xs font-semibold text-emerald-700">
                Answer: {item.answer || item.correctAnswer}
              </p>
            </li>
          ))}
        </ol>
      );
    }

    if (aiOutput.action === "flashcards") {
      const cards = Array.isArray(aiOutput.data) ? aiOutput.data : aiOutput.data?.flashcards || [];
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          {cards.map((card, index) => (
            <article key={index} className="rounded-xl border border-slate-200 p-4">
              <p className="text-sm font-semibold text-slate-900">{card.front}</p>
              <p className="mt-2 text-sm leading-6 text-slate-600">{card.back}</p>
            </article>
          ))}
        </div>
      );
    }

    return (
      <pre className="overflow-auto whitespace-pre-wrap text-sm leading-7 text-slate-700">
        {JSON.stringify(aiOutput.data, null, 2)}
      </pre>
    );
  }

  return (
    <section className="mt-8 space-y-6">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <p className="text-sm font-semibold text-slate-900">Add a study document</p>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Upload PDF, TXT, or DOCX documents up to 10 MB.
        </p>
        <form className="mt-6" onSubmit={handleUpload}>
          <label
            className="flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center transition hover:border-emerald-500 hover:bg-emerald-50/40"
            htmlFor="study-document"
          >
            <span className="text-sm font-semibold text-slate-800">
              {selectedFile ? selectedFile.name : "Choose a PDF, TXT, or DOCX study document"}
            </span>
            <span className="mt-1 text-xs text-slate-500">Up to 10 MB</span>
            <input
              ref={fileInputRef}
              accept=".pdf,.txt,.docx,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="sr-only"
              id="study-document"
              onChange={(event) => {
                setSelectedFile(event.target.files?.[0] || null);
                setErrorMessage("");
                setSuccessMessage("");
              }}
              type="file"
            />
          </label>
          {isUploading && (
            <div className="mt-4">
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">Uploading and extracting… {uploadProgress}%</p>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <button
              className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!selectedFile || isUploading}
              type="submit"
            >
              {isUploading ? "Processing…" : "Upload document"}
            </button>
            {selectedFile && (
              <span className="text-sm text-slate-500">{formatFileSize(selectedFile.size)}</span>
            )}
          </div>
        </form>
        {errorMessage && (
          <p className="mt-4 text-sm text-red-700" role="alert">{errorMessage}</p>
        )}
        {successMessage && (
          <p className="mt-4 text-sm text-emerald-800" role="status" aria-live="polite">
            {successMessage}
          </p>
        )}
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <h2 className="text-sm font-semibold text-slate-900">Your documents</h2>
        {isLoading ? (
          <p className="mt-4 text-sm text-slate-500">Loading documents…</p>
        ) : notes.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No documents uploaded yet.</p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {notes.map((note) => (
              <li key={note.id}>
                <button
                  type="button"
                  onClick={() => setSelectedNote(note)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    selectedNote?.id === note.id
                      ? "border-emerald-600 bg-emerald-50"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">
                      {fileExtension(note.fileName)}
                    </span>
                    <time className="text-xs text-slate-400" dateTime={note.createdAt}>
                      {formatDate(note.createdAt)}
                    </time>
                  </div>
                  <p className="mt-3 truncate text-sm font-medium text-slate-900">{note.fileName}</p>
                  <p className={`mt-2 text-xs ${
                    note.extractionStatus === "ready" ? "text-emerald-700" : "text-amber-700"
                  }`}>
                    {note.extractionStatus === "ready"
                      ? `${formatFileSize(note.fileSize)} · text ready`
                      : note.extractionStatus === "failed"
                        ? "Text extraction failed"
                        : "Processing text"}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {selectedNote && (
        <div className="grid gap-6 lg:grid-cols-[0.72fr_1.28fr]">
          <div className="rounded-3xl border border-slate-200 bg-white p-6">
            <p className="text-sm font-semibold text-slate-900">AI study tools</p>
            <p className="mt-2 break-words text-xs text-slate-500">{selectedNote.fileName}</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              {[
                ["summary", "Summary"],
                ["important", "Important Q&A"],
                ["quiz", "MCQ Quiz"],
                ["flashcards", "Flashcards"],
                ["revision", "Revision Notes"],
                ["explain", "Simple Explanation"],
              ].map(([action, label]) => (
                <button
                  key={action}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => runAi(action)}
                  className="rounded-xl border border-slate-200 px-3 py-3 text-xs font-semibold text-slate-700 transition hover:border-emerald-500 hover:text-emerald-800 disabled:opacity-50"
                >
                  {isGenerating ? "Working…" : label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6">
            <p className="text-sm font-semibold text-slate-900">Study output</p>
            {isGenerating ? (
              <div className="mt-5 flex items-center gap-3 text-sm text-slate-500">
                <span className="size-5 animate-spin rounded-full border-2 border-slate-200 border-t-emerald-700" />
                Generating from this document…
              </div>
            ) : aiOutput ? (
              <div className="mt-5">{renderAiOutput()}</div>
            ) : (
              <p className="mt-5 text-sm text-slate-500">
                Choose a study tool to generate a document-based response.
              </p>
            )}
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 lg:col-span-2">
            <p className="text-sm font-semibold text-slate-900">Ask about this document</p>
            <div className="mt-5 max-h-96 space-y-3 overflow-y-auto rounded-2xl bg-slate-50 p-4">
              {chatMessages.length === 0 ? (
                <p className="text-sm text-slate-500">No chat history yet.</p>
              ) : (
                chatMessages.map((message, index) => (
                  <div
                    key={message.id || index}
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 ${
                      message.role === "user"
                        ? "ml-auto bg-emerald-700 text-white"
                        : "bg-white text-slate-700 shadow-sm"
                    }`}
                  >
                    {message.content}
                  </div>
                ))
              )}
            </div>
            <form
              className="mt-4 flex gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                runAi("chat", chatQuestion);
              }}
            >
              <input
                className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-700/10"
                onChange={(event) => setChatQuestion(event.target.value)}
                placeholder="Ask a question about the document…"
                value={chatQuestion}
              />
              <button
                type="submit"
                disabled={isGenerating || !chatQuestion.trim()}
                className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                Ask
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

export default NotesWorkspace;
