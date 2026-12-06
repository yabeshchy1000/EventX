import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import type { UserRole } from "../entities/User.js";

export function signToken(user: { id: number; role: UserRole }) {
  return jwt.sign({ role: user.role }, env.jwt.secret, {
    subject: String(user.id),
    expiresIn: env.jwt.accessExpiresInSeconds,
    algorithm: "HS256",
  });
}

export function verifyToken(token: string) {
  const decoded = jwt.verify(token, env.jwt.secret, {
    algorithms: ["HS256"],
  });

  if (typeof decoded === "string" || !decoded.sub || !decoded.role) {
    throw new Error("Invalid token payload");
  }

  return { id: Number(decoded.sub), role: decoded.role as UserRole };
} 