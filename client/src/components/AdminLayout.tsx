import { NavLink, Outlet } from "react-router-dom";

export default function AdminLayout() {
  return (
    <div>
      <nav className="admin-nav" aria-label="Admin sections">
        <NavLink to="/admin" end>Dashboard</NavLink>
        <NavLink to="/admin/categories">Categories</NavLink>
        <NavLink to="/admin/events">Events</NavLink>
        <NavLink to="/admin/bookings">Bookings</NavLink>
      </nav>
      <Outlet />
    </div>
  );
}