import { tmpdir } from "node:os";
import path from "node:path";
import { config as loadDotenv } from "dotenv";

loadDotenv({ path: path.resolve(__dirname, "../../../.env"), quiet: true });

const {
  DATABASE_HOST: host = "localhost",
  DATABASE_PORT: port = "35432",
  DATABASE_USERNAME: username = "postgres",
  DATABASE_PASSWORD: password = "postgres",
} = process.env;

/** A database of its own, so the tests never touch the one you work in. */
export const TEST_DATABASE = "teamwise_test";
export const TEST_PORT = 4199;

const credentials = `${username}:${encodeURIComponent(password)}@${host}:${port}`;
export const ADMIN_DATABASE_URL = `postgresql://${credentials}/postgres`;
export const TEST_DATABASE_URL = `postgresql://${credentials}/${TEST_DATABASE}`;

// Clones made by the tests stay out of the data folder you work in.
process.env.DATA_DIR = path.join(tmpdir(), "teamwise-e2e-data");
