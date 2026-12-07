import { Link, Outlet, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { logout } from "../features/auth/authSlice";

export default function Layout() {
  const user = useAppSelector((state) => state.auth.user);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  async function handleLogout() {
    await dispatch(logout());
    navigate("/");
  }

  return (
    <>
      <header className="header">
        <div className="container header-inner">
          <Link to="/" className="brand">
            EventX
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