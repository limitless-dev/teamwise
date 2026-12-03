import { existsSync } from "node:fs";
import path from "node:path";
import { config as loadDotenv } from "dotenv";

/**
 * All configuration lives in one .env at the monorepo root. Imported first by
 * main.ts so the variables exist before anything reads them.
 */
const candidates = [
  path.resolve(process.cwd(), "../../.env"),
  path.resolve(process.cwd(), ".env"),
];

for (const file of candidates) {
  if (existsSync(file)) {
    loadDotenv({ path: file, quiet: true });
    break;
  }
}
