import { z } from "zod";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { useEffect, useState } from "react";
import { authApi, getErrorMessage, pendingEmail } from "../lib/api";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, Navigate } from "react-router-dom";
import { sessionRefreshed } from "../features/auth/authSlice";

const schema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, { error: "Enter the 6-digit code" }),
});

type FormValues = z.infer<typeof schema>;

export default function VerifyEmailPage() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const [email] = useState(() => pendingEmail.get());
  const [serverError, setServerError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(60);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (user) return <Navigate to="/" replace />;
  if (!email) return <Navigate to="/register" replace />;

  async function onSubmit(values: FormValues) {
    setServerError(null);
    setInfo(null);

    try {
      const data = await authApi.verifyEmail(email!, values.code);
      pendingEmail.clear();
      dispatch(sessionRefreshed(data));
    } catch (error) {
      setServerError(getErrorMessage(error));
    }
  }

  async function resend() {
    setServerError(null);
    setInfo(null);

    try {
      await authApi.resendCode(email!);
      setInfo("If your email is awaiting verification, a new code was sent.");
      setCooldown(60);
    } catch (error) {
      setServerError(getErrorMessage(error));
    }
  }

  return (
    <section className="card">
      <h1>Verify your email</h1>
      <p className="muted">
        We sent a 6-digit code to <strong>{email}</strong>. It expires in 10 minutes.
      </p>

      <form onSubmit={handleSubmit(onSubmit)} noValidate >
        <div className="field">
          <label htmlFor="code">Verification code</label>
          <input 
            id="code"
            className="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            aria-invalid={!!errors.code}
            {...register("code")}
          />
          {errors.code && <p className="error">{errors.code.message}</p>}
        </div>

        {serverError && <p className="error" role="alert">{serverError}</p>}
        {info && <p className="info">{info}</p>}

        <button className="btn full" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Verifying..." : "Verify"}
        </button>
      </form>

      <p className="muted center-text">
        Did not get it?{" "}
        <button 
          type="button"
          className="link-btn"
          onClick={resend}
          disabled={cooldown > 0}
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
        </button>
      </p>
      <p className="muted center-text">
        <Link to="/register">Use a different email</Link>
      </p>
    </section>
  );
}