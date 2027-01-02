import "reflect-metadata";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module.js";
import { isDevOriginAllowed } from "./config/dev-origins.js";

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ trustProxy: true }),
  );

  const configService = app.get(ConfigService);
  const port = configService.get<number>("PORT") ?? 3000;
  const version = configService.get<string>("APP_VERSION") ?? "0.1.0";
  const allowedOrigins = (configService.get<string>("CORS_ORIGIN") ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  const isProduction = configService.get<string>("NODE_ENV") === "production";

  app.setGlobalPrefix("api/v1");
  app.enableCors({
    origin: isProduction
      ? allowedOrigins
      : (origin, callback) => {
          if (!origin || allowedOrigins.includes(origin) || isDevOriginAllowed(origin)) {
            callback(null, true);
          } else {
            callback(null, false);
          }
        },
    credentials: true,
  });
  app.enableShutdownHooks();

  await app.register(cookie);
  await app.register(multipart, {
    limits: {
      fileSize: configService.get<number>("MAX_UPLOAD_FILE_BYTES") ?? 25 * 1024 * 1024,
      files: 10,
    },
  });
  await app.register(helmet);

  const swaggerConfig = new DocumentBuilder()
    .setTitle("ENC LMS API")
    .setDescription("API for the ENC learning management system.")
    .setVersion(version)
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("api/docs", app, document);

  await app.listen({ port, host: "0.0.0.0" });
}

void bootstrap();
