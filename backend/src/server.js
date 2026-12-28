import "dotenv/config";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { connectToDatabase } from "./config/database.js";
import authRouter from "./routes/auth.js";
import healthRouter from "./routes/health.js";
import notesRouter from "./routes/notes.js";

const app = express();
const port = Number(process.env.PORT) || 5000;

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/notes", notesRouter);

app.use((error, _request, response, _next) => {
  console.error("API request failed:", error.message);
  response.status(error.statusCode || 500).json({
    message: error.expose
      ? error.message
      : error.statusCode && error.statusCode < 500
        ? error.message
        : "Something went wrong. Please try again.",
  });
});

try {
  await connectToDatabase();
} catch (error) {
  console.error("Could not connect to MongoDB:", error.message);
}

app.listen(port, () => {
  console.log(`API server listening at http://localhost:${port}`);
});
