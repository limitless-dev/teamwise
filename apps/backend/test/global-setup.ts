import { execFileSync } from "node:child_process";
import path from "node:path";
import { Client } from "pg";

import {
  ADMIN_DATABASE_URL,
  TEST_DATABASE,
  TEST_DATABASE_URL,
} from "./test-env";

/** Recreates the test database and applies every migration to it. */
export default async function setup() {
  const admin = new Client({ connectionString: ADMIN_DATABASE_URL });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error(
      'The e2e tests need the Postgres container. Run "pnpm docker:up" first.',
      { cause: error }
    );
  }
  await admin.query(`DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${TEST_DATABASE}`);
  await admin.end();

  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    cwd: path.resolve(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: "pipe",
  });
}
