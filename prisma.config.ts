// prisma.config.ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config"; // Added 'env' import

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Prisma 7 reads database URLs via the internal env() wrapper here
    url: env("DATABASE_URL"),
  },
});
