import { Link, Navigate, useNavigate } from "react-router-dom";
import { z } from "zod";
import { useAppSelector } from "../app/hooks";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { authApi, getErrorMessage, pendingEmail } from "../lib/api";
import GoogleAuthButton from "../components/GoogleAuthButton";

const schema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, { error: "Name must be at least 2 characters" })
      .max(100, { error: "Name is too long" }),

    email: z
      .email({ error: "Enter a valid email address" }),

    password: z 
      .string()
      .min(8, { error: "Password must be at least 8 characters" })
      .max(72, { error: "Password must be at most 72 characters" })
      .regex(/[A-Za-z]/, { error: "Password must contain a letter" })
      .regex(/\d/, { error: "Password must contain a number" }),

    confirmPassword: z
      .string()
      .min(1, { error: "Please confirm your password" }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    error: "Passwords do not match",
  });

type FormValues = z.infer<typeof schema>;

export default function RegisterPage() {
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.auth.user);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  if (user) return <Navigate to="/" replace />;

  async function onSubmit(values: FormValues) {
    setServerError(null);
    try {
      await authApi.register(values.name, values.email, values.password);
      pendingEmail.set(values.email);
      navigate("/verify-email");
    } catch (error) {
      setServerError(getErrorMessage(error));
    }
  }

  return (
    <section className="card">
      <h1>Create account</h1>

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="field">
          <label htmlFor="name">Full name</label>
          <input 
            id="name"
            type="text" 
            autoComplete="name"
            aria-invalid={!!errors.name}
            {...register("name")}
          />
          {errors.name && <p className="error">{errors.name.message}</p>}
        </div>

        <div className="field">
          <label htmlFor="email">Email</label>
          <input 
            id="email"
            type="email" 
            autoComplete="email"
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
            autoComplete="new-password"
            aria-invalid={!!errors.password}
            {...register("password")}
          />
          {errors.password && <p className="error">{errors.password.message}</p>}
        </div>

        <div className="field">
          <label htmlFor="confirmPassword">Confirm password</label>
          <input 
            id="confirmPassword"
            type="password" 
            autoComplete="new-password"
            aria-invalid={!!errors.confirmPassword}
            {...register("confirmPassword")}
          />
          {errors.confirmPassword && <p className="error">{errors.confirmPassword.message}</p>}
        </div>

        {serverError && <p className="error" role="alert">{serverError}</p>}

        <button className="btn full" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Creating account..." : "Sign up"}
        </button>
      </form>

      <div className="divider">or</div>

      <GoogleAuthButton text="signup_with" />

      <p className="muted center-text">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </section>
  );
}