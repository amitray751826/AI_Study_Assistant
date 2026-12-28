import { Router } from "express";
import multer from "multer";
import StudyNote from "../models/StudyNote.js";
import ChatMessage from "../models/ChatMessage.js";
import asyncHandler from "../middleware/asyncHandler.js";
import { requireAuthentication } from "../middleware/auth.js";
import { ensureDatabaseConnected } from "../middleware/database.js";
import { extractDocumentText } from "../services/documentExtractor.js";
import { generateDocumentResponse } from "../services/aiService.js";

const router = Router();
const maxUploadBytes = 10 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maxUploadBytes,
    files: 1,
  },
});

function handlePdfUpload(request, response, next) {
  upload.single("file")(request, response, (error) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError) {
      error.statusCode = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      error.expose = true;
    }
    return next(error);
  });
}

function publicNote(note) {
  return {
    id: note.id,
    fileName: note.fileName,
    fileSize: note.fileSize,
    contentType: note.contentType,
    extractionStatus: note.extractionStatus,
    extractionError: note.extractionError,
    textLength: note.textLength,
    createdAt: note.createdAt,
  };
}

function getSupportedFile(fileName, mimeType) {
  const lowerName = fileName.toLowerCase();
  if (lowerName.endsWith(".pdf") && (mimeType === "application/pdf" || mimeType === "application/octet-stream")) {
    return "application/pdf";
  }
  if (lowerName.endsWith(".txt") && (mimeType === "text/plain" || mimeType === "application/octet-stream")) {
    return "text/plain";
  }
  if (
    lowerName.endsWith(".docx") &&
    (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      mimeType === "application/octet-stream")
  ) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  return null;
}

router.get(
  "/",
  requireAuthentication,
  asyncHandler(async (request, response) => {
    ensureDatabaseConnected();
    const notes = await StudyNote.find({ userId: request.userId })
      .select("_id fileName fileSize contentType extractionStatus extractionError textLength createdAt +pdfData +extractedText")
      .sort({ createdAt: -1 })
      .limit(100);

    for (const note of notes) {
      if (note.extractionStatus === "processing" || (!note.extractedText && note.extractionStatus !== "failed")) {
        try {
          const extractedText = await extractDocumentText({
            mimetype: note.contentType,
            buffer: note.pdfData,
          });
          if (extractedText.length < 20) {
            throw new Error("The document contains too little readable text.");
          }
          note.extractedText = extractedText;
          note.textLength = extractedText.length;
          note.extractionStatus = "ready";
          note.extractionError = "";
          await note.save();
        } catch (error) {
          note.extractionStatus = "failed";
          note.extractionError =
            error.expose && error.message
              ? error.message
              : "The document could not be processed.";
          await note.save();
        }
      }
    }

    return response.json({ notes: notes.map(publicNote) });
  })
);

router.post(
  "/",
  requireAuthentication,
  handlePdfUpload,
  asyncHandler(async (request, response) => {
    ensureDatabaseConnected();

    if (!request.file) {
      return response.status(400).json({ message: "Choose a PDF, TXT, or DOCX file to upload." });
    }

    const fileName = request.file.originalname
      .split(/[\\/]/)
      .pop()
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 255);
    const contentType = getSupportedFile(fileName, request.file.mimetype);
    if (!contentType) {
      return response.status(400).json({
        message: "Unsupported file type. Upload a PDF, TXT, or DOCX file.",
      });
    }

    if (contentType === "application/pdf") {
      const hasPdfSignature = request.file.buffer
        .subarray(0, 1024)
        .includes(Buffer.from("%PDF-"));
      if (!hasPdfSignature) {
        return response.status(400).json({
          message: "The selected PDF is invalid or corrupted. Choose another PDF.",
        });
      }
    }

    if (
      contentType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      const signature = request.file.buffer.subarray(0, 4);
      if (
        signature[0] !== 0x50 ||
        signature[1] !== 0x4b ||
        signature[2] !== 0x03 ||
        signature[3] !== 0x04
      ) {
        return response.status(400).json({
          message: "The selected DOCX is invalid or corrupted.",
        });
      }
    }

    const note = await StudyNote.create({
      userId: request.userId,
      fileName,
      contentType,
      fileSize: request.file.size,
      pdfData: request.file.buffer,
      extractionStatus: "processing",
    });

    try {
      const extractedText = await extractDocumentText({
        mimetype: contentType,
        buffer: request.file.buffer,
      });
      if (extractedText.length < 20) {
        throw new Error("The document contains too little readable text.");
      }
      note.extractedText = extractedText;
      note.textLength = extractedText.length;
      note.extractionStatus = "ready";
      note.extractionError = "";
      await note.save();
      return response.status(201).json({ note: publicNote(note) });
    } catch (error) {
      note.extractionStatus = "failed";
      note.extractionError =
        error.expose && error.message
          ? error.message
          : "The document could not be processed.";
      await note.save();
      return response.status(422).json({
        message: note.extractionError,
        note: publicNote(note),
      });
    }
  })
);

router.get(
  "/:id/chat",
  requireAuthentication,
  asyncHandler(async (request, response) => {
    ensureDatabaseConnected();
    const note = await StudyNote.findOne({
      _id: request.params.id,
      userId: request.userId,
    });
    if (!note) {
      return response.status(404).json({ message: "Document not found." });
    }
    const messages = await ChatMessage.find({
      userId: request.userId,
      noteId: note.id,
    })
      .sort({ createdAt: 1 })
      .limit(200);

    return response.json({
      messages: messages.map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        createdAt: message.createdAt,
      })),
    });
  })
);

router.post(
  "/:id/ai",
  requireAuthentication,
  asyncHandler(async (request, response) => {
    ensureDatabaseConnected();
    const note = await StudyNote.findOne({
      _id: request.params.id,
      userId: request.userId,
    }).select("+extractedText");
    if (!note) {
      return response.status(404).json({ message: "Document not found." });
    }
    if (note.extractionStatus !== "ready" || !note.extractedText) {
      return response.status(422).json({
        message:
          note.extractionError ||
          "This document has no extracted text. Upload a readable copy.",
      });
    }

    const action = request.body.action;
    const allowedActions = [
      "summary",
      "chat",
      "important",
      "quiz",
      "flashcards",
      "revision",
      "explain",
    ];
    if (!allowedActions.includes(action)) {
      return response.status(400).json({ message: "Choose a valid AI action." });
    }
    const question =
      typeof request.body.question === "string"
        ? request.body.question.trim().slice(0, 2000)
        : "";
    if (action === "chat" && !question) {
      return response.status(400).json({ message: "Enter a question about this document." });
    }

    if (action === "chat") {
      await ChatMessage.create({
        userId: request.userId,
        noteId: note.id,
        role: "user",
        content: question,
      });
    }

    const result = await generateDocumentResponse({
      action,
      question,
      documentText: note.extractedText,
      fileName: note.fileName,
    });

    if (action === "chat") {
      await ChatMessage.create({
        userId: request.userId,
        noteId: note.id,
        role: "assistant",
        content: result.text,
      });
    }

    return response.json({ action, ...result });
  })
);

export default router;
