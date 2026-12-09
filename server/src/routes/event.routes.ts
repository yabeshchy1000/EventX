import { Router } from "express";
import { AppDataSource } from "../config/data-source.js";
import { Event } from "../entities/Event.js";
import { Category } from "../entities/Category.js";
import { z } from "zod";
import { parseId } from "../utils/parseId.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { dbErrorCode } from "../utils/dbError.js";

const router = Router();
const eventRepo = () => AppDataSource.getRepository(Event);
const categoryRepo = () => AppDataSource.getRepository(Category);

const listSchema = z.object({
  search: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  includePast: z.enum(["true", "false", "only"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

const eventSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(10).max(5000),
  venue: z.string().trim().min(2).max(255),
  eventDate: z.coerce.date(),
  price: z.coerce.number().min(0).max(1_000_000),
  totalTickets: z.coerce.number().int().min(1).max(100_000),
  imageUrl: z.url({ protocol: /^https?$/ }).max(500).nullable().optional(),
  categoryId: z.coerce.number().int().positive(),
});

const updateSchema = eventSchema.partial();

// -----Public: list + search + filter
router.get("/", async (req, res) => {
  const parsed = listSchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      message: "Invalid query",
      errors: parsed.error.issues
    });
    return;
  }

  const { 
    search,
    categoryId,
    from,
    to,
    includePast,
    page,
    limit,
  } = parsed.data;

  const qb = eventRepo()
    .createQueryBuilder("event")
    .leftJoinAndSelect("event.category", "category");

  if (includePast === "only") {
    qb.andWhere("event.eventDate < :now", { now: new Date() });
  } else if (includePast !== "true") {
    qb.andWhere("event.eventDate >= :now", { now: new Date() });
  }
  if (from) qb.andWhere("event.eventDate >= :from", { from });
  if (to) qb.andWhere("event.eventDate <= :to", { to });
  if (categoryId) qb.andWhere("category.id = :categoryId", { categoryId });
  if (search) {
    qb.andWhere(
      "(event.title LIKE :q OR event.venue LIKE :q OR event.description LIKE :q)", 
      { q: `%${search}%` }
    );
  }

  const [events, total] = await qb
    .orderBy("event.eventDate", includePast === "only" ? "DESC" : "ASC")
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

  res.json({
    data: events,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

// -----Public: single event -----
router.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ message: "Invalid id" });
    return;
  }

  const event = await eventRepo().findOne({
    where: { id },
    relations: { category: true },
  });

  if (!event) {
    res.status(404).json({ message: "Event not found" });
    return;
  }

  res.json({ data: event });
});

// ----- Admin: create -----
router.post("/", authenticate, authorize("admin"), async (req, res) => {
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: "Invalid event",
      errors: parsed.error.issues
    });
    return;
  }

  const data = parsed.data;

  if (data.eventDate.getTime() <= Date.now()) {
    res.status(400).json({ message: "Event date must be in the future" });
    return;
  }

  const category = await categoryRepo().findOneBy({ id: data.categoryId });
  if (!category) {
    res.status(400).json({ message: "Category does not exist" });
    return;
  }

  const event = await eventRepo().save(
    eventRepo().create({
      title: data.title,
      description: data.description,
      venue: data.venue,
      eventDate: data.eventDate,
      price: data.price.toFixed(2),
      totalTickets: data.totalTickets,
      availableTickets: data.totalTickets,
      imageUrl: data.imageUrl ?? null,
      category,
    })
  );

  res.status(201).json({ data: event });
});

// ----- Admin: update -----
router.put("/:id", authenticate, authorize("admin"), async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ message: "Invalid id" });
    return;
  }

  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: "Invalid event",
      errors: parsed.error.issues
    });
    return;
  }

  const data = parsed.data;

  const event = await eventRepo().findOne({
    where: { id },
    relations: { category: true },
  });
  if (!event) {
    res.status(404).json({ message: "Event not found" });
    return;
  }

  if (data.categoryId !== undefined) {
    const category = await categoryRepo().findOneBy({ id: data.categoryId });
    if (!category) {
      res.status(400).json({ message: "Category does not exist" });
      return;
    }
    event.category = category;
  }

  if (data.totalTickets !== undefined) {
    const sold = event.totalTickets - event.availableTickets;
    if (data.totalTickets < sold) {
      res.status(400).json({ message: `Total tickets cannot be less than already sold (${sold})`, });
      return;
    }
    event.totalTickets = data.totalTickets;
    event.availableTickets = data.totalTickets - sold;
  }

  if (data.title !== undefined) event.title = data.title;
  if (data.description !== undefined) event.description = data.description;
  if (data.venue !== undefined) event.venue = data.venue;
  if (data.eventDate !== undefined) event.eventDate = data.eventDate;
  if (data.price !== undefined) event.price = data.price.toFixed(2);
  if (data.imageUrl !== undefined) event.imageUrl = data.imageUrl;

  await eventRepo().save(event);
  res.json({ data: event });
});

// ----- Admin: delete -----
router.delete("/:id", authenticate, authorize("admin"), async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ message: "Invalid id" });
    return;
  }

  try {
    const result = await eventRepo().delete({ id });
    if (result.affected === 0) {
      res.status(404).json({ message: "Event not found" });
      return;
    }
    res.status(204).send();
  } catch (error) {
    if (dbErrorCode(error) === "ER_ROW_IS_REFERENCED_2") {
      res.status(409).json({ message: "Event has bookings and cannot be deleted" });
      return;
    }
    throw error;
  }
});

export default router;