import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth.js";
import { AppDataSource } from "../config/data-source.js";
import { Event } from "../entities/Event.js";
import { Category } from "../entities/Category.js";
import multer from "multer";
import { uploadEventImage } from "../config/cloudinary.js";
import { Booking, type BookingStatus } from "../entities/Booking.js";

const router = Router();

// Every route in this file is admin-only
router.use(authenticate, authorize("admin"));

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, ALLOWED_TYPES.has(file.mimetype)),
});

router.post(
  "/uploads/image",
  (req, res, next) => {
    upload.single("image")(req, res, (error) => {
      if (error) {
        const tooBig = error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE";
        res.status(400).json({
          message: tooBig ? "Image must be 5 MB or smaller" : "Upload failed",
        });
        return;
      }
      next();
    });
  },
  async (req, res) => {
    if (!req.file) {
      res.status(400).json({ message: "Choose a JPG, PNG or WebP image" });
      return;
    }

    const result = await uploadEventImage(req.file.buffer);
    res.json({ data: { url: result.secure_url } });
  }
);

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

    // Only paid (confirmed) bookings count as sales and revenue
    const bookingRepo = AppDataSource.getRepository(Booking);

    const sales = await bookingRepo
      .createQueryBuilder("b")
      .select("COALESCE(SUM(b.quantity), 0)", "sold")
      .addSelect("COALESCE(SUM(b.totalAmount), 0)", "revenue")
      .where("b.status = :status", { status: "confirmed" })
      .getRawOne<{ sold: string; revenue: string }>();

    const byStatus = await bookingRepo
      .createQueryBuilder("b")
      .select("b.status", "status")
      .addSelect("COUNT(*)", "count")
      .groupBy("b.status")
      .getRawMany<{ status: BookingStatus; count: string }>();

    const countOf = (status: BookingStatus) =>
      Number(byStatus.find((row) => row.status === status)?.count ?? 0);

    res.json({
      data: {
        totalEvents,
        upcomingEvents,
        categories,
        ticketsSold: Number(sales?.sold ?? 0),
        soldOutEvents,
        revenue: Number(sales?.revenue ?? 0).toFixed(2),
        bookings: {
          pending: countOf("pending"),
          confirmed: countOf("confirmed"),
          cancelled: countOf("cancelled"),
        },
      },
    });
});

// ---------- All bookings (customer + payment info) ----------
router.get("/bookings", async (req, res) => {
  const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
  const limit = 20;
  const status = typeof req.query.status === "string" ? req.query.status : "";

  const qb = AppDataSource.getRepository(Booking)
    .createQueryBuilder("b")
    .innerJoinAndSelect("b.user", "u")
    .innerJoinAndSelect("b.event", "e")
    .orderBy("b.createdAt", "DESC")
    .addOrderBy("b.id", "DESC")
    .skip((page - 1) * limit)
    .take(limit);

  // Only known statuses are accepted as a filter
  if (["pending", "confirmed", "cancelled"].includes(status)) {
    qb.where("b.status = :status", { status });
  }

  const [rows, total] = await qb.getManyAndCount();

  res.json({
    data: rows.map((b) => ({
      id: b.id,
      reference: b.reference,
      status: b.status,
      quantity: b.quantity,
      unitPrice: b.unitPrice,
      totalAmount: b.totalAmount,
      paymentIntentId: b.paymentIntentId,
      paidAt: b.paidAt,
      refundedAt: b.refundedAt,
      createdAt: b.createdAt,
      customer: { name: b.user.name, email: b.user.email },
      event: { id: b.event.id, title: b.event.title, eventDate: b.event.eventDate },
    })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

export default router;