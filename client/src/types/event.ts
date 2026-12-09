export interface Category {
  id: number;
  name: string;
}

export interface EventItem {
  id: number;
  title: string;
  description: string;
  venue: string;
  eventDate: string;
  price: string;
  totalTickets: number;
  availableTickets: number;
  imageUrl: string | null;
  category: Category;
  createdAt: string;
}

export interface EventListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface EventFilters {
  search: string;
  categoryId: number | null;
  from: string;
  to: string;
  includePast: boolean;
  page: number;
  limit: number;
}