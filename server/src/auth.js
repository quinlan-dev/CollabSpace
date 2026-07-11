import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { db } from "./db.js";
import { JWT_SECRET, TOKEN_TTL } from "./config.js";

export const authRouter = Router();

function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email };
}

export function signToken(user) {
  return jwt.sign({ sub: user._id, email: user.email, name: user.name }, JWT_SECRET, {
    expiresIn: TOKEN_TTL,
  });
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

export async function authRequired(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const payload = token && verifyToken(token);
  if (!payload) return res.status(401).json({ error: "Not authenticated" });
  const user = await db().findUserById(payload.sub);
  if (!user) return res.status(401).json({ error: "Account no longer exists" });
  req.user = user;
  next();
}

authRouter.post("/register", async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name?.trim() || !email?.includes("@") || !password || password.length < 8) {
    return res.status(422).json({
      error: "Name, a valid email, and a password of at least 8 characters are required",
    });
  }
  const normalized = email.trim().toLowerCase();
  if (await db().findUserByEmail(normalized)) {
    return res.status(409).json({ error: "An account with that email already exists" });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await db().createUser({ name: name.trim(), email: normalized, passwordHash });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

authRouter.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  const user = email && (await db().findUserByEmail(email.trim().toLowerCase()));
  if (!user || !(await bcrypt.compare(password || "", user.passwordHash))) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

authRouter.get("/me", authRequired, (req, res) => {
  res.json({ user: publicUser(req.user) });
});
