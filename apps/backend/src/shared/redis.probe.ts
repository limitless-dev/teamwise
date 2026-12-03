import Redis from "ioredis";

import type { AppConfig } from "../config/config";

/** Resolves when Redis answers a PING, rejects otherwise. Opens no lasting connection. */
export async function pingRedis(config: AppConfig["redis"]): Promise<void> {
  const client = new Redis({
    host: config.host,
    port: config.port,
    password: config.password ?? undefined,
    lazyConnect: true,
    connectTimeout: 3000,
    maxRetriesPerRequest: 0,
    enableOfflineQueue: false,
    retryStrategy: () => null,
  });
  // Without a listener ioredis prints connection errors to the console.
  client.on("error", () => undefined);
  try {
    await client.connect();
    await client.ping();
  } finally {
    client.disconnect();
  }
}
