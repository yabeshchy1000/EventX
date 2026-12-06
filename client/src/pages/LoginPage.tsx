import { Navigate, useLocation } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { useState } from "react";
import { GoogleLogin, type CredentialResponse } from "@react-oauth/google";
import { loginWithGoogle } from "../features/auth/authSlice";

export default function LoginPage() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);

  const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname ?? "/";

  if (user) return <Navigate to={from} replace />;

  async function handleSuccess(response: CredentialResponse) {
    if (!response.credential) {
      setError("Google did not return a credential.");
      return;
    }
    setError(null);

    try {
      await dispatch(loginWithGoogle(response.credential)).unwrap();
    } catch (e) {
      setError(typeof e === "string" ? e : "Login failed. Please try again.");
    }
  }

  return (
    <section className="card">
      <h1>Sign in</h1>
      <p>Continue with google to book tickets and events.</p>
      <div className="google-wrap">
        <GoogleLogin
          onSuccess={handleSuccess}
          onError={() => setError("Google sign-in failed. Please try again.")}
        />
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}