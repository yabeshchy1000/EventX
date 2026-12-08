import "reflect-metadata";
import { DataSource } from "typeorm";
import { env } from "./env.js";
import { User } from "../entities/User.js";
import { Category } from "../entities/Category.js";
import { Event } from "../entities/Event.js";
import { RefreshToken } from "../entities/RefreshToken.js";
import { EmailVerification } from "../entities/EmailVerification.js";
import { Wishlist } from "../entities/Wishlist.js";
import { Booking } from "../entities/Booking.js";

export const AppDataSource = new DataSource({
  type: "mysql",
  host: env.db.host,
  port: env.db.port,
  username: env.db.user,
  password: env.db.password,
  database: env.db.database,
  synchronize: env.nodeEnv !== "production",
  logging: ["error", "warn"],
  entities: [User, Category, Event, RefreshToken, EmailVerification, Wishlist, Booking],
  extra:
    env.nodeEnv === "development" ? { allowPublicKeyRetrieval: true } : {},
});