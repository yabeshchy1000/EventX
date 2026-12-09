import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "./app/hooks";
import { restoreSession } from "./features/auth/authSlice";
import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import AdminLoginPage from "./pages/AdminLoginPage";
import { ForbiddenPage, NotFoundPage } from "./pages/StatusPages";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminDashboardPage from "./pages/AdminDashboardPage";
import RegisterPage from "./pages/RegisterPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";
import EventDetailsPage from "./pages/EventDetailsPage";
import AdminLayout from "./components/AdminLayout";
import AdminCategoriesPage from "./pages/AdminCategoriesPage";
import AdminEventsPage from "./pages/AdminEventsPage";
import AdminEventFormPage from "./pages/AdminEventFormPage";
import { fetchWishlistIds } from "./features/wishlist/wishlistSlice";
import WishlistPage from "./pages/WishlistPage";
import BookingsPage from "./pages/BookingsPage";
import TicketPage from "./pages/TicketPage";
import AdminBookingsPage from "./pages/AdminBookingsPage";

export default function App() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const role = user?.role;
  const userId = user?.id;

  // fill the hearts as soon as the customer is signed in
  useEffect(() => {
    if (role === "customer") dispatch(fetchWishlistIds());
  }, [dispatch, role, userId]);

  useEffect(() => {
    dispatch(restoreSession());
  }, [dispatch]);

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="events/:id" element={<EventDetailsPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="verify-email" element={<VerifyEmailPage />} />
        <Route path="admin/login" element={<AdminLoginPage />} />
        <Route path="forbidden" element={<ForbiddenPage />} />

        <Route element={<ProtectedRoute roles={["admin"]} loginPath="/admin/login" />}>
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboardPage />} />
            <Route path="categories" element={<AdminCategoriesPage />} />
            <Route path="bookings" element={<AdminBookingsPage />} />
            <Route path="events" element={<AdminEventsPage />} />
            <Route path="events/new" element={<AdminEventFormPage />} />
            <Route path="events/:id/edit" element={<AdminEventFormPage />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute roles={["customer"]} />}>
          <Route path="wishlist" element={<WishlistPage />} />
          <Route path="bookings" element={<BookingsPage />} />
          <Route path="bookings/:id" element={<TicketPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}