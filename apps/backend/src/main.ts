// First, deliberately: loads the root .env before anything reads process.env.
import "./config/load-env";

import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  NestFastifyApplication,
} from "@nestjs/platform-fastify";

import { AppModule } from "./app.module";
import { ApiExceptionFilter } from "./common/api-exception.filter";
import { ConfigError, loadConfig } from "./config/config";
import { trustSystemCertificateAuthorities } from "./config/trust-system-ca";

const LOG_LEVELS = ["error", "warn", "log", "debug", "verbose"] as const;

async function bootstrap() {
  const logger = new Logger("Teamwise");

  let config;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      logger.error(error.message);
      process.exit(1);
    }
    throw error;
  }

  const systemCa = trustSystemCertificateAuthorities();

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.register(config),
    new FastifyAdapter(),
    {
      logger: LOG_LEVELS.slice(0, LOG_LEVELS.indexOf(config.app.logLevel) + 1),
    }
  );

  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableCors({
    origin: config.app.corsOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });
  app.enableShutdownHooks();

  // Loopback only: teamwise has no login, so it must not be reachable from
  // other machines on the network.
  await app.listen(config.app.port, "127.0.0.1");

  const { mode, jira, gitlab } = config.integrations;
  logger.log(`${config.app.name} API on http://127.0.0.1:${config.app.port}`);
  logger.log(
    mode === "simulated"
      ? "Integration mode: SIMULATED. Jira, GitLab and the LLM gateway are fake."
      : `Integration mode: LIVE. Jira: ${jira.baseUrl ?? "not configured"}, GitLab: ${gitlab.baseUrl ?? "not configured"}`
  );
  if (mode === "live" && systemCa !== "added") {
    logger.warn(
      `System certificate authorities were not added (${systemCa}). If requests fail with certificate errors, set NODE_EXTRA_CA_CERTS.`
    );
  }
}

void bootstrap();
