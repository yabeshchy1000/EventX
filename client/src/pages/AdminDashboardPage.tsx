import { useState } from "react";
import { useAppSelector } from "../app/hooks";
import { api, getErrorMessage } from "../lib/api";

export default function AdminDashboardPage() {
  const user = useAppSelector((state) => state.auth.user);
  const [result, setResult] = useState<string | null>(null);

  async function verify() {
    try {
      const res = await api.get<{ user: { email: string; role: string } }>(
        "/auth/me"
      );
      setResult(`Server says: ${res.data.user.email} (${res.data.user.role})`);
    } catch (error) {
      setResult(getErrorMessage(error));
    }
  }

  return (
    <section>
      <h1>Admin Dashboard</h1>
      <p>Welcome, {user?.name}.</p>
      <button className="btn" onClick={verify}>
        Verify session with server
      </button>
      {result && <p>{result}</p>}
    </section>
  );
}