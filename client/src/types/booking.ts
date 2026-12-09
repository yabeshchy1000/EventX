import type { EventItem } from "./event";

export type BookingStatus = "pending" | "confirmed" | "cancelled";

export interface Booking {
  id: number;
  reference: string;
  quantity: number;
  unitPrice: string;
  totalAmount: string;
  status: BookingStatus;
  expiresAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  event: EventItem;
}

export interface BookingReceipt {
  id: number;
  reference: string;
  quantity: number;
  unitPrice: string;
  totalAmount: string;
  status: BookingStatus;
}

export interface AdminBooking {
  id: number;
  reference: string;
  status: BookingStatus;
  quantity: number;
  unitPrice: string;
  totalAmount: string;
  paymentIntentId: string | null;
  paidAt: string | null;
  refundedAt: string | null;
  createdAt: string;
  customer: { name: string; email: string };
  event: { id: number; title: string; eventDate: string };
}