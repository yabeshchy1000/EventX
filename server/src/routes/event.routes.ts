import { Router } from "express";
import { AppDataSource } from "../config/data-source.js";
import { Event } from "../entities/Event.js";
import { Category } from "../entities/Category.js";
import z from "zod";

const router = Router();
const eventRepo = () => AppDataSource.getRepository(Event);
const categoryRepo = () => AppDataSource.getRepository(Category);

const listSchema = z.object({
  search: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  includePast: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

const eventSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(10).max(2000),
  venue: z.string().trim().min(2).max(255),
  eventDate: z.coerce.date(),
  price: z.coerce.number().min(0).max(1_000_000),
  totalTickets: z.coerce.number().int().min(1).max(100_000),
  imageUrl: z.url({ protocol: /^https?$/ }).max(500).nullable().optional(),
  categoryId: z.coerce.number().int().positive(),
});

const updateSchema = eventSchema.partial();

// -----Public: list + search + filter
