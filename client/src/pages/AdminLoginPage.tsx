import { z } from "zod";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { Navigate, useLocation } from "react-router-dom";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginAdmin } from "../features/auth/authSlice";

const schema = z.object({
  email: z.email({ error: "Enter a valid email address" }),
  password: z.string().min(1, { error: "Password is required" }),
});

type FormValues = z.infer<typeof schema>;

export default function AdminLoginPage() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname ?? "/admin";

  if (user?.role === "admin") return <Navigate to={from} replace />;

  async function onSubmit(values: FormValues) {
    setServerError(null);
    try {
      await dispatch(loginAdmin(values)).unwrap();
    } catch (e) {
      setServerError(
        typeof e === "string" ? e : "Login failed. Please try again."
      );
    }
  }

  return (
    <section className="card">
      <h1>Admin Login</h1>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input 
            id="email"
            type="email"
            autoComplete="username"
            aria-invalid={!!errors.email}
            {...register("email")}
          />
          {errors.email && <p className="error">{errors.email.message}</p>}
        </div>

        <div className="field">
          <label htmlFor="password">Password</label>
          <input 
            id="password"
            type="password"
            autoComplete="current-password"
            aria-invalid={!!errors.password}
            {...register("password")}
          />
          {errors.password && <p className="error">{errors.password.message}</p>}
        </div>

        {serverError && <p className="error" role="alert">{serverError}</p>}

        <button className="btn" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </section>
  );
}