function getConfig() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  const model = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite")
    .trim()
    .replace(/^models\//, "");
  return { apiKey, model };
}

function chunkText(text, size = 4500, overlap = 500) {
  const chunks = [];
  for (let index = 0; index < text.length; index += size - overlap) {
    chunks.push(text.slice(index, index + size));
  }
  return chunks;
}

export function retrieveDocumentContext(text, question = "", maxChunks = 5) {
  const chunks = chunkText(text);
  if (chunks.length === 1) {
    return chunks[0];
  }

  const terms = question
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((term) => term.length > 2);

  const ranked = chunks.map((chunk, index) => {
    const lower = chunk.toLowerCase();
    const score = terms.reduce(
      (total, term) => total + (lower.includes(term) ? 2 : 0),
      0
    );
    return { chunk, index, score };
  });

  return ranked
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, maxChunks)
    .sort((a, b) => a.index - b.index)
    .map(({ chunk }) => chunk)
    .join("\n\n");
}

export async function generateDocumentResponse({
  action,
  question,
  documentText,
  fileName,
}) {
  const { apiKey, model } = getConfig();
  if (!apiKey) {
    const error = new Error(
      "AI is not configured. Set GEMINI_API_KEY in backend/.env, restart the backend, and try again."
    );
    error.statusCode = 503;
    error.expose = true;
    throw error;
  }

  const context = retrieveDocumentContext(documentText, question);
  const instructions = {
    summary:
      "Create a clear, accurate summary with a short overview and 5-10 key points.",
    chat:
      "Answer the user's question strictly from the document context. If the answer is not supported, say that it is not stated in the document. Cite the most relevant section or phrase when useful.",
    important:
      "Generate 10 important exam questions and accurate answers based only on the document.",
    quiz:
      "Generate 10 multiple-choice questions based only on the document. Each question must have exactly 4 options and 1 correct answer. Return valid JSON only.",
    flashcards:
      "Generate 15 concise flashcards based only on the document. Each flashcard needs front and back fields.",
    revision:
      "Create concise revision notes organized with headings and bullet points, based only on the document.",
    explain:
      `Explain the following topic in simple language with examples: ${question || "the most difficult key topic"}. Base it only on the document.`,
  };

  const wantsJson = action === "quiz" || action === "flashcards" || action === "important";
  const prompt = `You are an accurate AI study assistant.
Document name: ${fileName}

Document context:
${context}

Task: ${instructions[action] || instructions.chat}
${action === "chat" ? `User question: ${question}` : ""}
${wantsJson ? "Return valid JSON. Do not wrap it in Markdown fences." : ""}
`;

  let response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 4096,
            ...(wantsJson ? { responseMimeType: "application/json" } : {}),
          },
        }),
        signal: AbortSignal.timeout(60000),
      }
    );
  } catch (fetchError) {
    const error = new Error(
      fetchError.name === "TimeoutError"
        ? "The AI provider took too long to respond. Please try again."
        : "Could not connect to the AI provider. Check the backend network and try again."
    );
    error.statusCode = fetchError.name === "TimeoutError" ? 504 : 502;
    error.expose = true;
    throw error;
  }

  const result = await response.json();
  if (!response.ok) {
    const providerMessage =
      result?.error?.message || "The AI provider rejected the request.";
    const error = new Error(`AI provider error: ${providerMessage}`);
    error.statusCode = response.status === 429 ? 429 : 502;
    error.expose = true;
    throw error;
  }

  const text =
    result?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("")
      .trim() || "";
  if (!text) {
    const error = new Error("The AI provider returned an empty response.");
    error.statusCode = 502;
    error.expose = true;
    throw error;
  }

  if (!wantsJson) {
    return { text };
  }

  try {
    return { data: JSON.parse(text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim()) };
  } catch {
    const error = new Error("The AI provider returned invalid structured output.");
    error.statusCode = 502;
    error.expose = true;
    throw error;
  }
}
