import mongoose from "mongoose";

export function ensureDatabaseConnected() {
  if (mongoose.connection.readyState !== 1) {
    const error = new Error(
      "MongoDB is not connected. Start MongoDB and check MONGODB_URI in backend/.env."
    );
    error.statusCode = 503;
    error.expose = true;
    throw error;
  }
}
