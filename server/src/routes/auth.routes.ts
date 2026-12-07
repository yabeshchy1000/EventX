import { Router } from "express";
import bcrypt from "bcrypt";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { AppDataSource } from "../config/data-source.js";
import { User, type UserRole } from "../entities/User.js";
import { signToken } from "../utils/jwt.js";
import { authenticate } from "../middleware/auth.js";
import { RefreshToken } from "../entities/RefreshToken.js";
import { generateRefreshToken, hashToken } from "../utils/refreshToken.js";
import { env } from "../config/env.js";
import { IsNull } from "typeorm";
import { clearRefreshCookie, REFRESH_COOKIE, setRefreshCookie } from "../utils/cookies.js";
import { OAuth2Client } from "google-auth-library";
import type { Request, Response } from "express";
import { dbErrorCode } from "../utils/dbError.js";
import { EmailVerification } from "../entities/EmailVerification.js";
import { hashCode, codesMatch } from "../utils/verificationCode.js";
import { sendVerificationCode, MAX_ATTEMPTS } from "../services/emailVerification.js";

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,   // 15 minutes
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many login attempts. Try again later." },
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1),
});

const DUMMY_HASH = await bcrypt.hash("dummy-password", 12);

const googleClient = new OAuth2Client(env.google.clientId);

const googleLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many attempts. Try again later." },
});

const googleSchema = z.object({
  credential: z.string().min(20).max(4096),
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many sign-up attempts. Try again later." },
});

const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many attempts. Try again later." },
});

const resendLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests. Try again later." },
});

const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name is too long"),

  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address")),

  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password must be at most 72 characters")
    .regex(/[A-Za-z]/, "Password must contain a letter")
    .regex(/\d/, "Password must contain a number"),
});

const verifySchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
});

const resendSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
});

const tokenRepo = () => AppDataSource.getRepository(RefreshToken);
const userRepo = () => AppDataSource.getRepository(User);
const verificationRepo = () => AppDataSource.getRepository(EmailVerification);

async function createRefreshToken(userId:number) {
  const raw = generateRefreshToken();
  const expiresAt = new Date(
    Date.now() + env.jwt.refreshExpiresInDays * 24 * 60 * 60 * 1000
  );

  await tokenRepo().save(
    tokenRepo().create({
      tokenHash: hashToken(raw),
      userId,
      expiresAt,
      revokedAt: null,
    })
  );

  return raw;
}

function publicUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    avatar: user.avatar ?? null,
  };
}

// ----- PASSWORD LOGIN (role checked) -----
function passwordLogin(requiredRole: UserRole) {
  return async (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: "Valid email and password are required." });
      return;
    }

    const { email, password } = parsed.data;

    const user = await userRepo().findOne({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        avatar: true,
        emailVerified: true,
        passwordHash: true,
      },
    });

    const passwordOk = await bcrypt.compare(
      password,
      user?.passwordHash ?? DUMMY_HASH
    );

    if (!user || !passwordOk || user.role !== requiredRole) {
      res.status(401).json({ message: "Invalid email or password" });
      return;
    }
    
    if (!user.emailVerified) {
      await sendVerificationCode(user);
      res.status(403).json({
        message: "Please verify your email. We sent you a code.",
        code: "EMAIL_NOT_VERIFIED",
      });
      return;
    }

    const accessToken = signToken({ id: user.id, role: user.role });
    const refreshToken = await createRefreshToken(user.id);
    setRefreshCookie(res, refreshToken);

    res.json({ accessToken, user: publicUser(user) });
  };
}

router.post("/admin/login", loginLimiter, passwordLogin("admin"));
router.post("/login", loginLimiter, passwordLogin("customer"));

// ----- REGISTER (no tokens until the email is verified) -----
router.post("/register", registerLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: parsed.error.issues[0]?.message ?? "Invalid details",
    });
    return;
  }

  const { name, email, password } = parsed.data;
  const passwordHash = await bcrypt.hash(password, 12);

  const existing = await userRepo().findOneBy({ email });
  let user: User;

  if (existing) {
    // only an unverified password account may be re-registered 
    const unverifiedManual = 
      !existing.emailVerified && 
      existing.googleId === null &&
      existing.role === "customer";

    if (!unverifiedManual) {
      res.status(409).json({ message: "An account with this email already exists. Try signing in."});
      return;
    }

    existing.name = name;
    existing.passwordHash = passwordHash;
    user = await userRepo().save(existing);
  } else {
    try {
      user = await userRepo().save(
        userRepo().create({
          email,
          name,
          avatar: null,
          googleId: null,
          passwordHash,
          emailVerified: false,
          role: "customer",
        })
      );
    } catch (error) {
      if (dbErrorCode(error) === "ER_DUP_ENTRY") {
        res.status(409).json({
          message: "An account with this email already exists. Try signing in.",
        });
        return;
      }
      throw error;
    }
  }

  await sendVerificationCode(user);

  res.status(201).json({
    message: "We sent a 6-digit code to your email.",
    email: user.email,
  });
});

// ----- VERIFY EMAIL -----
router.post("/verify-email", verifyLimiter, async (req, res) => {
  const parsed = verifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: parsed.error.issues[0]?.message ?? "Invalid details",
    });
    return;
  }

  const { email, code } = parsed.data;
  const invalid = () => res.status(400).json({ message: "Invalid or expired code" });

  const user = await userRepo().findOneBy({ email });
  if (!user || user.emailVerified) {
    invalid();
    return;
  }

  const row = await verificationRepo().findOneBy({ userId: user.id });
  if (!row) {
    invalid();
    return;
  }

  if (row.expiresAt.getTime() < Date.now() || row.attempts >= MAX_ATTEMPTS) {
    await verificationRepo().delete({ id: row.id });
    res.status(400).json({ message: "Code expired or too many attempts. Please request a new code." });
    return;
  }

  await verificationRepo().increment({ id: row.id }, "attempts", 1);

  if (!codesMatch(row.codeHash, hashCode(user.id, code))) {
    invalid();
    return;
  }

  await verificationRepo().delete({ id: row.id });
  user.emailVerified = true,
  await userRepo().save(user);

  const accessToken = signToken({ id: user.id, role: user.role });
  const refreshToken = await createRefreshToken(user.id);
  setRefreshCookie(res, refreshToken);

  res.json({ accessToken, user: publicUser(user) });
});

// ----- RESEND CODE -----
router.post("/resend-code", resendLimiter, async (req, res) => {
  const parsed = resendSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Enter a valid email address" });
    return;
  }

  const user = await userRepo().findOneBy({ email: parsed.data.email });

  if (user && !user.emailVerified && user.googleId === null) {
    await sendVerificationCode(user);
  }

  res.json({ message: "If this email is awaiting verification, a new code has been sent." });
});

// ----- GOOGLE LOGIN (customers) -----
router.post("/google", googleLimiter, async (req, res) => {
  const parsed = googleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Google credential is required" });
    return;
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: parsed.data.credential,
      audience: env.google.clientId,
    });
    payload = ticket.getPayload();
  } catch {
    res.status(401).json({ message: "Invalid google token" });
    return;
  }

  if (!payload?.sub || !payload.email || payload.email_verified !== true) {
    res.status(401).json({ message: "Google email is not verified" });
    return;
  }

  const email = payload.email.toLowerCase();
  const googleId = payload.sub;

  let user = await userRepo().findOneBy({ googleId });

  if (!user) {
    const existing = await userRepo().findOneBy({ email });

    if (existing) {
      if (existing.role === "admin") {
        res.status(403).json({ message: "Admin accounts must use the admin login" });
        return;
      }

      if (!existing.emailVerified) {
        // someone registered this email with a password but never verified it.
        // Google just proved the real owner, so remove that unknown password.
        existing.passwordHash = null;
        await tokenRepo().update(
          { userId: existing.id, revokedAt: IsNull() },
          { revokedAt: new Date() }
        );
      }

      existing.googleId = googleId;
      existing.emailVerified = true;
      user = await userRepo().save(existing); 
    } else {
      user = await userRepo().save(
        userRepo().create({
          email,
          name: (payload.name ?? email). slice(0, 150),
          avatar: 
            payload.picture && payload.picture.length <= 255 
              ? payload.picture
              : null,
          googleId,
          passwordHash: null,
          emailVerified: true,
          role: "customer",
        })
      ) ;
    }
  }

  const accessToken = signToken({ id: user.id, role: user.role });
  const refreshToken = await createRefreshToken(user.id);
  setRefreshCookie(res, refreshToken);

  res.json({ accessToken, user: publicUser(user) });
});

// -----REFRESH-----
router.post("/refresh", async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE];

  if (typeof raw !== "string" || !raw) {
    res.status(401).json({ message: "No refresh token" });
    return;
  }

  const stored = await tokenRepo().findOneBy({ tokenHash: hashToken(raw) });

  if (!stored) {
    clearRefreshCookie(res);
    res.status(401).json({ message: "Invalid refresh token" });
    return;
  }

  // Atomic: only one request can revoke an active token
  const result = await tokenRepo().update(
    { id: stored.id, revokedAt: IsNull() },
    { revokedAt: new Date() }
  );

  if (result.affected !== 1) {
    // Token was already used -> possible theft -> revoke all sessions of this user
    await tokenRepo().update(
      { userId: stored.userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    clearRefreshCookie(res);
    res.status(401).json({ message: "Refresh token reuse detected" });
    return;
  }

  if (stored.expiresAt.getTime() < Date.now()) {
    clearRefreshCookie(res);
    res.status(401).json({ message: "Refresh token expired" });
    return;
  }

  const user = await userRepo().findOneBy({ id: stored.userId });
  if (!user) {
    clearRefreshCookie(res);
    res.status(401).json({ message: "User no longer exists" });
    return;
  }

  const accessToken = signToken({ id: user.id, role: user.role });
  const newRefreshToken = await createRefreshToken(user.id);
  setRefreshCookie(res, newRefreshToken);

  res.json({ accessToken, user: publicUser(user) });
});

// -----LOGOUT-----
router.post("/logout", async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE];

  if (typeof raw === "string" && raw) {
    await tokenRepo().update(
      { tokenHash: hashToken(raw), revokedAt: IsNull() },
      { revokedAt: new Date() }
    );
  }

  clearRefreshCookie(res);
  res.status(204).send();
});

// -----ME-----
router.get("/me", authenticate, async (req, res) => {
  const user = await userRepo().findOneBy({ id: req.user!.id });

  if (!user) {
    res.status(401).json({ message: "User no longer exists" });
    return;
  }

  res.json({ user: publicUser(user) });
});

export default router;