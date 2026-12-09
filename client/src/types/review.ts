export interface ReviewItem {
  id: number;
  rating: number;
  comment: string | null;
  createdAt: string;
  author: string;
}

export interface ReviewSummary {
  count: number;
  average: number;
  reviews: ReviewItem[];
}

export interface ReviewState {
  canReview: boolean;
  reason: string | null;
}