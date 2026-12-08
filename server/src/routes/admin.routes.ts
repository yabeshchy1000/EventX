import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth.js";
import { AppDataSource } from "../config/data-source.js";
import { Event } from "../entities/Event.js";
import { Category } from "../entities/Category.js";
import multer from "multer";
import { uploadEventImage } from "../config/cloudinary.js";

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