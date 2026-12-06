import type { UserRole } from "../entities/User.ts";

declare global {
  namespace Express {
    interface Request {
      user?: { id: number; role: UserRole };
    }
  }
}

export {};