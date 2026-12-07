import "reflect-metadata";
import bcrypt from "bcrypt";
import { AppDataSource } from "../config/data-source.js";
import { User } from "../entities/User.js";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const name = process.env.ADMIN_NAME ?? "Admin";

if (!email || !password || password.length < 8) {
  throw new Error (" Set ADMIN_EMAIL and ADMIN_PASSWORD (min 8 chars) inn .env");
}

await AppDataSource.initialize();
const repo = AppDataSource.getRepository(User);

const existing = await repo.findOneBy({ email });

if (existing) {
  console.log("Admin already exists:", email);
} else {
  const admin = repo.create({
    email,
    name,
    avatar: null,
    googleId: null,
    passwordHash: await bcrypt.hash(password, 12),
    role: "admin",
    emailVerified: true,
  });

  await repo.save(admin);
  console.log("Admin created:", email);
}

await AppDataSource.destroy();
