import "reflect-metadata";
import app from "./app.js";
import { AppDataSource } from "./config/data-source.js";
import { env } from "./config/env.js";
import { startBookingSweeper } from "./services/payments.js";

async function start() {
  try {
    await AppDataSource.initialize();
    console.log("MySQL connected (TypeORM)");
    startBookingSweeper();
    
    app.listen(env.port, () => {
      console.log(`Server running on http://localhost:${env.port}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
}

start();
