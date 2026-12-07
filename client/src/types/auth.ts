export type UserRole = "customer" | "admin";

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  avatar: string | null;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
}