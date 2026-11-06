import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { PrismaService } from './prisma/prisma.service.js';
import { antiCsrf } from './securite/anti-csrf.middleware.js';
import { creerSession } from './session.js';

/**
 * Réglages de sécurité communs au serveur réel ET aux tests automatiques
 * (les tests vérifient donc exactement la même configuration).
 */
export function configurerApp(app: NestExpressApplication) {
  const config = app.get(ConfigService);
  const production = config.get('NODE_ENV') === 'production';

  // Ne pas révéler la technologie du serveur
  app.disable('x-powered-by');
  // Derrière un proxy (Nginx/IIS) : nécessaire pour lire la vraie IP et le HTTPS
  if (production) app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'"],
          fontSrc: ["'self'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: production ? [] : null,
        },
      },
      hsts: production,
    }),
  );

  const sessions = creerSession({
    prisma: app.get(PrismaService),
    secret: config.getOrThrow('SESSION_SECRET'),
    dureeMinutes: Number(config.get('SESSION_DUREE_MINUTES') ?? 60),
    production,
  });
  app.use(sessions.middleware);

  app.setGlobalPrefix('api');
  app.use('/api', antiCsrf);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // supprime les champs non déclarés
      forbidNonWhitelisted: true, // refuse les champs inconnus
      transform: true,
    }),
  );
  app.enableShutdownHooks();

  /** Ferme les connexions des sessions (utilisé par les tests) */
  return { fermer: sessions.fermer };
}
