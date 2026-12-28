import mongoose from "mongoose";

const studyNoteSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    fileName: {
      type: String,
      required: true,
      maxlength: 255,
    },
    contentType: {
      type: String,
      required: true,
      enum: [
        "application/pdf",
        "text/plain",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ],
    },
    fileSize: {
      type: Number,
      required: true,
      max: 10 * 1024 * 1024,
    },
    pdfData: {
      type: Buffer,
      required: true,
      select: false,
    },
    extractedText: {
      type: String,
      default: "",
      select: false,
    },
    extractionStatus: {
      type: String,
      enum: ["processing", "ready", "needs_review", "failed"],
      default: "processing",
    },
    extractionError: {
      type: String,
      default: "",
    },
    textLength: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

studyNoteSchema.index({ userId: 1, createdAt: -1 });

const StudyNote = mongoose.model("StudyNote", studyNoteSchema);

export default StudyNote;
