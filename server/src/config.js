export const PORT = process.env.PORT || 4000;
export const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
export const MONGO_URL = process.env.MONGO_URL || "";
export const REDIS_URL = process.env.REDIS_URL || "";
export const TOKEN_TTL = "7d";

if (!process.env.JWT_SECRET && process.env.NODE_ENV === "production") {
  console.warn("JWT_SECRET is not set. Set it in production.");
}
