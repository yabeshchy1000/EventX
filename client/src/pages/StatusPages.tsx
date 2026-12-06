import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <section className="card">
      <h1>404</h1>
      <p>Page not found.</p>
      <Link to="/">Go home</Link>
    </section>
  );
}

export function ForbiddenPage() {
  return (
    <section className="card">
      <h1>Access denied</h1>
      <p>You do not have permission to view this page.</p>
      <Link to="/">Go home</Link>
    </section>
  );
}