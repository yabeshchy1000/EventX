import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAppSelector } from "../app/hooks";
import type { UserRole } from "../types/auth";

interface Props {
  roles?: UserRole[];
  loginPath?: string;
}

export default function ProtectedRoute({ roles, loginPath = "/login" }: Props) {
  const { status, user } = useAppSelector((state) => state.auth);
  const location = useLocation();

  if (status === "loading") {
    return <p className="center-text">Loading...</p>;
  }

  if (!user) {
    return <Navigate to={loginPath} replace state={{ from: location }} />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/forbidden" replace />;
  }

  return <Outlet />;
}