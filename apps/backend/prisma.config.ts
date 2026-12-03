import path from "node:path";
import { config as loadDotenv } from "dotenv";
import { defineConfig } from "prisma/config";

// All configuration lives in the monorepo root .env.
loadDotenv({ path: path.resolve(__dirname, "../../.env"), quiet: true });

function databaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const {
    DATABASE_HOST: host = "localhost",
    DATABASE_PORT: port = "35432",
    DATABASE_USERNAME: username = "postgres",
    DATABASE_PASSWORD: password = "postgres",
    DATABASE_NAME: database = "teamwise",
  } = process.env;
  return `postgresql://${username}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: databaseUrl() },
});
