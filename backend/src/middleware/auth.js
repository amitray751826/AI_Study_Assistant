import jwt from "jsonwebtoken";

const cookieName = "study_token";
const sessionDurationMs = 7 * 24 * 60 * 60 * 1000;

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };
}

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    const error = new Error(
      "Set JWT_SECRET in backend/.env to a random value of at least 32 characters."
    );
    error.statusCode = 503;
    error.expose = true;
    throw error;
  }
  return secret;
}

export function setSessionCookie(response, userId, secret = getJwtSecret()) {
  const token = jwt.sign({ sub: userId }, secret, {
    expiresIn: "7d",
  });
  response.cookie(cookieName, token, {
    ...cookieOptions(),
    maxAge: sessionDurationMs,
  });
}

export function clearSessionCookie(response) {
  response.clearCookie(cookieName, cookieOptions());
}

export function requireAuthentication(request, response, next) {
  try {
    const secret = getJwtSecret();
    const token = request.cookies[cookieName];

    if (!token) {
      return response.status(401).json({ message: "Please sign in to continue." });
    }

    const payload = jwt.verify(token, secret);
    if (typeof payload === "string" || typeof payload.sub !== "string") {
      return response.status(401).json({ message: "Your session is invalid. Please sign in again." });
    }

    request.userId = payload.sub;
    return next();
  } catch (error) {
    if (
      error instanceof jwt.JsonWebTokenError ||
      error instanceof jwt.TokenExpiredError
    ) {
      clearSessionCookie(response);
      return response.status(401).json({ message: "Your session has expired. Please sign in again." });
    }
    return next(error);
  }
}
