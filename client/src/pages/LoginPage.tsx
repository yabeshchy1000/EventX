import { z } from "zod";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { authApi, getErrorCode, getErrorMessage, pendingEmail } from "../lib/api";
import { sessionRefreshed } from "../features/auth/authSlice";
import GoogleAuthButton from "../components/GoogleAuthButton";

const schema = z.object({
  email: z.email({ error: "Enter a valid email address" }),
  password: z.string().min(1, { error: "Password is required" }),
});

type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.auth.user);
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const from = 
    (location.state as { from?: { pathname: string } } | null)?.from
      ?.pathname ?? "/";

  if (user) return <Navigate to={from} replace />;

  async function onSubmit(values: FormValues) {
    setServerError(null);
    try {
      const data = await authApi.customerLogin(values.email, values.password);
      dispatch(sessionRefreshed(data));
    } catch (error) {
      if (getErrorCode(error) === "EMAIL_NOT_VERIFIED") {
        pendingEmail.set(values.email);
        navigate("/verify-email");
        return;
      }
      setServerError(getErrorMessage(error));
    }
  }

  return (
    <section className="card">
      <h1>Sign in</h1>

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

        {serverError && (
          <p className="error" role="alert">
            {serverError}
          </p>
        )}

        <button className="btn full" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Signing in..." : "Sign in"}
        </button>
      </form>

      <div className="divider">or</div>

      <GoogleAuthButton text="signin_with" />

      <p className="muted center-text">
        New to EventX? <Link to="/register">Create an account</Link>
      </p>
    </section>
  );
}