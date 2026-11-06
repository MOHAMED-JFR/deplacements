// Les dates sont des heures marocaines "murales" : on fixe UTC pour éviter tout décalage.
process.env.TZ = 'UTC';

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configurerApp } from './configurer-app.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  configurerApp(app);

  // API_PORT (et non PORT) : PORT est souvent imposé par d'autres outils
  const port = Number(app.get(ConfigService).get('API_PORT') ?? 3000);
  await app.listen(port, '127.0.0.1');
  Logger.log(`Serveur démarré sur http://127.0.0.1:${port}`, 'Démarrage');
}

await bootstrap();
