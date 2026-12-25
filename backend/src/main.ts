import 'dotenv/config';
import type { ServerResponse } from 'node:http';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { artworkDirectory, artworkPrefix } from './admin/movie-artwork';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.use(cookieParser());
  app.enableShutdownHooks();
  app.useStaticAssets(artworkDirectory, {
    prefix: artworkPrefix,
    index: false,
    redirect: false,
    immutable: true,
    maxAge: '1y',
    setHeaders: (response: ServerResponse) => {
      response.setHeader('X-Content-Type-Options', 'nosniff');
    },
  });

  const frontendUrl = process.env.FRONTEND_URL;
  if (frontendUrl) app.enableCors({ origin: frontendUrl, credentials: true });

  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap();
