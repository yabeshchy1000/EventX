import type { EventItem } from "./event";

export type BookingStatus = "confirmed" | "cancelled";

export interface Booking {
  id: number;
  reference: string;
  quantity: number;
  unitPrice: string;
  totalAmount: string;
  status: BookingStatus;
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