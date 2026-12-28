import { Router } from "express";
import mongoose from "mongoose";

const router = Router();

router.get("/", (_request, response) => {
  response.json({
    status: "ok",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    aiConfigured: Boolean((process.env.GEMINI_API_KEY || "").trim()),
  });
});

export default router;
