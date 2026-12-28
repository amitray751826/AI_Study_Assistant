import { Router } from "express";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import asyncHandler from "../middleware/asyncHandler.js";
import {
  clearSessionCookie,
  getJwtSecret,
  requireAuthentication,
  setSessionCookie,
} from "../middleware/auth.js";
import { ensureDatabaseConnected } from "../middleware/database.js";

const router = Router();

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
  };
}

function getEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function isValidEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validatePassword(password) {
  return (
    typeof password === "string" &&
    Buffer.byteLength(password, "utf8") >= 8 &&
    Buffer.byteLength(password, "utf8") <= 72
  );
}

router.post(
  "/register",
  asyncHandler(async (request, response) => {
    const secret = getJwtSecret();
    const name = typeof request.body.name === "string" ? request.body.name.trim() : "";
    const email = getEmail(request.body.email);
    const password = request.body.password;

    if (name.length < 2 || name.length > 80) {
      return response.status(400).json({ message: "Name must be between 2 and 80 characters." });
    }
    if (!isValidEmail(email)) {
      return response.status(400).json({ message: "Enter a valid email address." });
    }
    if (!validatePassword(password)) {
      return response.status(400).json({ message: "Password must be 8–72 bytes long." });
    }

    ensureDatabaseConnected();
    const passwordHash = await bcrypt.hash(password, 12);
    try {
      const user = await User.create({ name, email, passwordHash });
      setSessionCookie(response, user.id, secret);
      return response.status(201).json({ user: publicUser(user) });
    } catch (error) {
      if (error.code === 11000) {
        return response.status(409).json({ message: "An account with this email already exists." });
      }
      throw error;
    }
  })
);

router.post(
  "/login",
  asyncHandler(async (request, response) => {
    const secret = getJwtSecret();
    const email = getEmail(request.body.email);
    const password = request.body.password;

    if (!isValidEmail(email) || typeof password !== "string" || password.length === 0) {
      return response.status(400).json({ message: "Enter a valid email and password." });
    }

    ensureDatabaseConnected();
    const user = await User.findOne({ email }).select("+passwordHash");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return response.status(401).json({ message: "Email or password is incorrect." });
    }

    setSessionCookie(response, user.id, secret);
    return response.json({ user: publicUser(user) });
  })
);

router.get(
  "/me",
  requireAuthentication,
  asyncHandler(async (request, response) => {
    ensureDatabaseConnected();
    const user = await User.findById(request.userId);
    if (!user) {
      clearSessionCookie(response);
      return response.status(401).json({ message: "Your account could not be found. Please sign in again." });
    }

    return response.json({ user: publicUser(user) });
  })
);

router.post("/logout", (_request, response) => {
  clearSessionCookie(response);
  response.json({ message: "You have been signed out." });
});

export default router;
