import { Link, Outlet, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { logout } from "../features/auth/authSlice";
import { useToast } from "../hooks/useToast";

export default function Layout() {
  const user = useAppSelector((state) => state.auth.user);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const toast = useToast();

  async function handleLogout() {
    await dispatch(logout());
    toast.success("You have been signed out.");
    navigate("/");
  }

  return (
    <>
      <header className="header">
        <div className="container header-inner">
          <Link to="/" className="brand" aria-label="EventX home">
            <img src="/eventx-logo.png" alt="EventX" className="brand-logo" />
          </Link>
          <nav className="nav">
            {user?.role === "admin" && <Link to="/admin">Dashboard</Link> }
            {user ? (
              <>
                <span className="user">{user.name}</span>
                <button className="btn btn-outline" onClick={handleLogout}>
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link className="btn btn-outline" to="/login">
                  Sign in
                </Link>
                <Link className="btn" to="/register">
                  Sign up
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}