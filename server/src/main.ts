import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { SERVER_CONFIG } from './server-config';

async function startServer(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  app.setGlobalPrefix(SERVER_CONFIG.apiPrefix);
  // Feedback arrives with a screenshot, well over Express's 100 KB default.
  app.useBodyParser('json', { limit: SERVER_CONFIG.maxBodySize });
  // No CORS restrictions: the feedback widget posts from the apps' own sites, on the internal network.
  app.enableCors();

  await app.listen(SERVER_CONFIG.port, SERVER_CONFIG.host);

  new Logger('Postcard').log(
    `Running on http://localhost:${SERVER_CONFIG.port} (mock data, no login)`,
  );
}

void startServer();
