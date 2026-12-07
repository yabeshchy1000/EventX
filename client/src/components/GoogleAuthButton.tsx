import { useState } from "react";
import { useAppDispatch } from "../app/hooks";
import { GoogleLogin, type CredentialResponse } from "@react-oauth/google";
import { loginWithGoogle } from "../features/auth/authSlice";

interface Props {
  text?: "signin_with" | "signup_with" | "continue_with";
}

export default function GoogleAuthButton({ text = "continue_with" }: Props) {
  const dispatch = useAppDispatch();
  const [error, setError] = useState<string | null>(null);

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
    <div>
      <div className="google-wrap">
        <GoogleLogin 
          text={text}
          onSuccess={handleSuccess}
          onError={() => setError("Google sign-in failed. Please try again.")}
        />
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}