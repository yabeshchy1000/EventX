import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth.js";
import { AppDataSource } from "../config/data-source.js";
import { Event } from "../entities/Event.js";
import { Category } from "../entities/Category.js";

const router = Router();

// Every route in this file is admin-only
router.use(authenticate, authorize("admin"));

router.get("/stats", async (_req, res) => {
  const eventRepo = AppDataSource.getRepository(Event);
  const categoryRepo = AppDataSource.getRepository(Category);
  const now = new Date();

  const [totalEvents, categories, upcomingEvents, soldOutEvents] = 
    await Promise.all([
      eventRepo.count(),
      categoryRepo.count(),
      eventRepo
        .createQueryBuilder("event")
        .where("event.eventDate >= :now", { now })
        .getCount(),
      eventRepo
        .createQueryBuilder("event")
        .where("event.eventDate >= :now", { now })
        .andWhere("event.availableTickets = 0")
        .getCount(),
    ]);

    const sales = await eventRepo
      .createQueryBuilder("event")
      .select("COALESCE(SUM(event.totalTickets - event.availableTickets), 0)", "sold")
      .getRawOne<{ sold: string }>();

    res.json({
      data: {
        totalEvents,
        upcomingEvents,
        categories,
        ticketsSold: Number(sales?.sold ?? 0),
        soldOutEvents,
      },
    });
});

export default router;