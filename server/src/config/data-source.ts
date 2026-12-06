import "reflect-metadata";
import { DataSource } from "typeorm";
import { env } from "./env.js";
import { User } from "../entities/User.js";
import { Category } from "../entities/Category.js";
import { Event } from "../entities/Event.js";
import { RefreshToken } from "../entities/RefreshToken.js";

export const AppDataSource = new DataSource({
  type: "mysql",
  host: env.db.host,
  port: env.db.port,
  username: env.db.user,
  password: env.db.password,
  database: env.db.database,
  synchronize: env.nodeEnv !== "production",
  logging: ["error", "warn"],
  entities: [User, Category, Event, RefreshToken],
  extra:
    env.nodeEnv === "development" ? { allowPublicKeyRetrieval: true } : {},
});