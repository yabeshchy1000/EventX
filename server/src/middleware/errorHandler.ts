import type { Request, Response, NextFunction } from "express";

export function notFound (_req: Request, res: Response) {
  res.status(404).json({ message: "Route not found" });
}

export function errorHandler (err: unknown, _req: Request, res: Response, _next: NextFunction) {
  const status = 
    typeof err === "object" && 
    err !== null &&
    "status" in err &&
    typeof err.status === "number" ? err.status : 500;

  if (status >= 500) console.error(err);

  res.status(status).json({
    message: status >= 500 ? "Internal server error" : "Invalid request",
  });  
}