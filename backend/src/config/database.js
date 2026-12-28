import mongoose from "mongoose";

export async function connectToDatabase() {
  const { MONGODB_URI } = process.env;

  if (!MONGODB_URI) {
    console.warn(
      "MONGODB_URI is not set. The API will run, but database features are unavailable."
    );
    return false;
  }

  await mongoose.connect(MONGODB_URI);
  console.log("Connected to MongoDB.");
  return true;
}
