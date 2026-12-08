import { Router } from "express";
import { AppDataSource } from "../config/data-source.js";
import { Event } from "../entities/Event.js";
import { Wishlist } from "../entities/Wishlist.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { parseId } from "../utils/parseId.js";
import { dbErrorCode } from "../utils/dbError.js";

const router = Router();

// Only signed-in customers have a wishlist
router.use(authenticate, authorize("customer"));

const wishlistRepo = () => AppDataSource.getRepository(Wishlist);
const eventRepo = () => AppDataSource.getRepository(Event);

// Just the ids: used to fill the hearts on the event cards
router.get("/ids", async (req, res) => {
  const rows = await wishlistRepo()
    .createQueryBuilder("w")
    .innerJoin("w.event", "e")
    .innerJoin("w.user", "u")
    .select("e.id", "eventId")
    .where("u.id = :userId", { userId: req.user!.id })
    .getRawMany<{ eventId: number }>();

  res.json({ data: rows.map((row) => Number(row.eventId)) });
});

// The saved events, newest first
router.get("/", async (req, res) => {
  const rows = await wishlistRepo()
    .createQueryBuilder("w")
    .innerJoin("w.user", "u")
    .innerJoinAndSelect("w.event", "event")
    .leftJoinAndSelect("event.category", "category")
    .where("u.id = :userId", { userId: req.user!.id })
    .orderBy("w.createdAt", "DESC")
    .getMany();

  res.json({
    data: rows.map((row) => ({ ...row.event, wishlistedAt: row.createdAt })),
  });
});

// Add (safe to repeat: saving the same event twice changes nothing)
router.put("/:eventId", async (req, res) => {
  const eventId = parseId(req.params.eventId);
  if (!eventId) {
    res.status(400).json({ message: "Invalid event id" });
    return;
  }

  const event = await eventRepo().findOneBy({ id: eventId });
  if (!event) {
    res.status(404).json({ message: "Event not found" });
    return;
  }

  try {
    await wishlistRepo()
      .createQueryBuilder()
      .insert()
      .into(Wishlist)
      .values({ user: { id: req.user!.id }, event: { id: eventId } })
      .execute();
  } catch (error) {
    if (dbErrorCode(error) !== "ER_DUP_ENTRY") throw error;
  }

  res.json({ data: { eventId, wishlisted: true } });
});

// Remove (safe to repeat)
router.delete("/:eventId", async (req, res) => {
  const eventId = parseId(req.params.eventId);
  if (!eventId) {
    res.status(400).json({ message: "Invalid event id" });
    return;
  }

  await wishlistRepo()
    .createQueryBuilder()
    .delete()
    .where("userId = :userId AND eventId = :eventId", {
      userId: req.user!.id,
      eventId,
    })
    .execute();

  res.status(204).send();
});

export default router;