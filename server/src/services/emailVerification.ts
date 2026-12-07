import { AppDataSource } from "../config/data-source.js";
import { env } from "../config/env.js";
import { EmailVerification } from "../entities/EmailVerification.js";
import type { User } from "../entities/User.js";
import { sendVerificationEmail } from "../utils/mailer.js";
import { generateCode, hashCode } from "../utils/verificationCode.js";

export const CODE_TTL_MS = 10 * 60 * 1000;
export const RESEND_COOLDOWN_MS = 60 * 1000;
export const MAX_ATTEMPTS = 5;

const repo = () => AppDataSource.getRepository(EmailVerification);

export async function sendVerificationCode(
  user: Pick<User, "id" | "email" | "name">
): Promise<boolean> {
  const existing = await repo().findOneBy({ userId: user.id });

  if (
    existing &&
    Date.now() - existing.lastSentAt.getTime() < RESEND_COOLDOWN_MS
  ) {
    return false;
  }

  const code = generateCode();
  const row = existing ?? repo().create({ userId: user.id });
  row.codeHash = hashCode(user.id, code);
  row.expiresAt = new Date(Date.now() + CODE_TTL_MS);
  row.attempts = 0;
  row.lastSentAt = new Date();
  await repo().save(row);

  if (env.nodeEnv === "development") {
    console.log(`[DEV] Verification code for ${user.email}: ${code}`);
  }

  try {
    await sendVerificationEmail(user.email, user.name, code);
  } catch (error) {
    console.error("Failed to send verification email:", error);
  }

  return true;
}