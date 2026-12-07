import crypto from "node:crypto";
import { env } from "../config/env.js";

export function generateCode() {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashCode(userId: number, code: string) {
  return crypto
    .createHmac("sha256", env.jwt.secret)
    .update(`${userId}:${code}`)
    .digest("hex");
}

export function codesMatch(a: string, b: string) {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}