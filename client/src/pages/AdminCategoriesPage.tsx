import { z } from "zod";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { fetchCategories } from "../features/events/eventsSlice";
import { api, getErrorMessage } from "../lib/api";
import type { Category } from "../types/event";
import { useToast } from "../hooks/useToast";
import { useConfirm } from "../lib/confirm";

const categorySchema = z.object({
  name: z 
  .string()
  .trim()
  .min(2, { error: "Name must be at least 2 characters" })
  .max(100, { error: "Name must be at most 100 characters" }),
});

type FormValues = z.infer<typeof categorySchema>;

export default function AdminCategoriesPage() {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const confirm = useConfirm();
  const { categories, categoriesStatus } = useAppSelector((state) => state.events);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(categorySchema) });

  useEffect(() => {
    dispatch(fetchCategories());
  }, [dispatch]);

  async function onAdd(values: FormValues) {
    try {
      await api.post("/categories", { name: values.name });
      reset();
      await dispatch(fetchCategories());
      toast.success(`Category "${values.name}" added.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  function startEdit(category: Category) {
    setEditingId(category.id);
    setEditValue(category.name);
    setEditError(null);
  }

  async function saveEdit(id: number) {
    const parsed = categorySchema.safeParse({ name: editValue });
    if (!parsed.success) {
      setEditError(parsed.error.issues[0]?.message ?? "Invalid name");
      return;
    }

    setBusyId(id);
    setEditError(null);
    try {
      await api.put(`/categories/${id}`, { name: parsed.data.name });
      await dispatch(fetchCategories());
      setEditingId(null);
      toast.success("Category updated.");
    } catch (error) {
      setEditError(getErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(category: Category) {
    const ok = await confirm({
      title: "Delete category?",
      message: `"${category.name}" will be deleted. Categories that still have events cannot be deleted.`,
      confirmText: "Delete",
      danger: true,
    });
    if (!ok) return;

    setBusyId(category.id);
    try {
      await api.delete(`/categories/${category.id}`);
      await dispatch(fetchCategories());
      toast.success(`Category "${category.name}" deleted.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  }

  const loading = categoriesStatus === "loading" && categories.length === 0;

  return (
    <section>
      <h1>Categories</h1>

      <div className="panel">
        <form className="inline-form" onSubmit={handleSubmit(onAdd)} noValidate >
          <div className="field">
            <input 
              type="text" 
              placeholder="New category name"
              aria-label="New category name"
              aria-invalid={!!errors.name}
              {...register("name")}
            />
            {errors.name && <p className="error">{errors.name.message}</p> }
          </div>
          <button className="btn" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Adding..." : "Add category"}
          </button>
        </form>

        {loading && <p className="center-text">Loading categories...</p> }

        {!loading && categories.length === 0 && (
          <p className="center-text">
            No categories yet. Add the first one above.
          </p>
        )}

        {categories.length > 0 && (
          <ul className="admin-list">
            {categories.map((category) => (
              <li key={category.id}>
                {editingId === category.id ? (
                  <>
                    <div className="edit-field">
                      <input 
                        type="text" 
                        value={editValue}
                        aria-label={`Rename ${category.name}`}
                        aria-invalid={!!editError}
                        onChange={(e) => setEditValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveEdit(category.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        autoFocus
                      />
                      {editError && <p className="error">{editError}</p> }
                    </div>
                    <div className="row-actions">
                      <button
                        className="btn btn-sm"
                        disabled={busyId === category.id}
                        onClick={() => saveEdit(category.id)}
                      >
                        Save
                      </button>
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <span>{category.name}</span>
                    <div className="row-actions">
                      <button
                        className="btn btn-outline btn-sm"
                        disabled={busyId === category.id}
                        onClick={() => startEdit(category)}
                      >
                        Edit
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        disabled={busyId === category.id}
                        onClick={() => remove(category)}
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}