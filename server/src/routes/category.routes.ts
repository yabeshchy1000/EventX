import { Router } from "express";
import { AppDataSource } from "../config/data-source.js";
import { Category } from "../entities/Category.js";
import { z } from "zod";
import { authenticate, authorize } from "../middleware/auth.js";
import { dbErrorCode } from "../utils/dbError.js";
import { parseId } from "../utils/parseId.js";

const router = Router();
const repo = () => AppDataSource.getRepository(Category);

const categorySchema = z.object({
  name: z.string().trim().min(2).max(100),
});

// Public: all categories
router.get("/", async(_req, res) => {
  const categories = await repo().find({ order: { name: "ASC" } });
  res.json({ data: categories });
});

// Admin: create
router.post("/", authenticate, authorize("admin"), async (req, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: "Invalid category",
      errors: parsed.error.issues,
    });
    return;
  }

  try {
    const category = await repo().save(repo().create({ name: parsed.data.name }));
    res.status(201).json({ data: category });
  } catch (error) {
    if (dbErrorCode(error) === "ER_DUP_ENTRY") {
      res.status(409).json({ message: "Category already exists" });
      return;
    } 
    throw error;
  }
});

// Admin: update
router.put("/:id", authenticate, authorize("admin"), async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ message: "Invalid id" });
    return;
  } 

  const parsed = categorySchema.safeParse(req.body);
  if(!parsed.success) {
    res.status(400).json({
      message: "Invalid category",
      errors: parsed.error.issues
    });
    return;
  }

  const category = await repo().findOneBy({ id });
  if (!category) {
    res.status(404).json({ message: "Category not found" });
    return;
  }

  category.name = parsed.data.name;

  try {
    await repo().save(category);
    res.json({ data: category });
  } catch (error) {
    if (dbErrorCode(error) === "ER_DUP_ENTRY") {
      res.status(409).json({ message: "Category already exists" });
      return;
    }
    throw error;
  }
});

// Admin: delete
router.delete("/:id", authenticate, authorize("admin"), async (req, res) => {
  const id = parseId(req.params.id);
  if(!id) {
    res.status(400).json({ message: "Invalid id" });
    return;
  }

  try {
    const result = await repo().delete({ id });
    if (result.affected === 0) {
      res.status(404).json({ message: "Category not found" });
      return;
    }
    res.status(204).send();
  } catch (error) {
    if (dbErrorCode(error) === "ER_ROW_IS_REFERENCED_2") {
      res.status(409).json({ message: "Category has events and cannot be deleted" });
      return;
    }
    throw error;
  }
});

export default router;