import { Router } from "express";
import bcrypt from "bcrypt";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { AppDataSource } from "../config/data-source.js";
import { User } from "../entities/User.js";
import { signToken } from "../utils/jwt.js";
import { authenticate } from "../middleware/auth.js";
import { RefreshToken } from "../entities/RefreshToken.js";
import { generateRefreshToken, hashToken } from "../utils/refreshToken.js";
import { env } from "../config/env.js";
import { IsNull } from "typeorm";
import { clearRefreshCookie, REFRESH_COOKIE, setRefreshCookie } from "../utils/cookies.js";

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

const tokenRepo = () => AppDataSource.getRepository(RefreshToken);
const userRepo = () => AppDataSource.getRepository(User);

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
  };
}

// -----LOGIN-----
router.post("/admin/login", loginLimiter, async (req, res) => {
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
      passwordHash: true,
    },
  });

  const passwordOk = await bcrypt.compare(
    password,
    user?.passwordHash ?? DUMMY_HASH
  );

  if (!user || !passwordOk || user.role !== "admin") {
    res.status(401).json({ message: "Invalid email and password" });
    return;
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