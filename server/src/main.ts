import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { SERVER_CONFIG } from './server-config';

async function startServer(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix(SERVER_CONFIG.apiPrefix);

  await app.listen(SERVER_CONFIG.port, SERVER_CONFIG.host);

  new Logger('Postcard').log(
    `Running on http://localhost:${SERVER_CONFIG.port} (mock data, no login)`,
  );
}

void startServer();
