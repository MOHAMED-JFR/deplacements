import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CreditsModule } from './credits/credits.module.js';
import { validerEnv } from './config/env.js';
import { ParametresModule } from './parametres/parametres.module.js';
import { PdfModule } from './pdf/pdf.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { FonctionnairesModule } from './fonctionnaires/fonctionnaires.module.js';
import { JournalModule } from './journal/journal.module.js';
import { OrdresModule } from './ordres/ordres.module.js';
import { ReferentielsModule } from './referentiels/referentiels.module.js';
import { SituationModule } from './situation/situation.module.js';
import { SanteController } from './sante.controller.js';
import { FiltreErreursPrisma } from './securite/filtre-erreurs-prisma.js';

const production = process.env.NODE_ENV === 'production';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validerEnv }),
    // Limite générale : 300 requêtes / minute / adresse IP
    // (sauf pendant les tests automatiques, qui enchaînent volontairement les connexions)
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 300 }],
      skipIf: () => process.env.NODE_ENV === 'test',
    }),
    // En production, le serveur sert aussi l'application React compilée
    ...(production
      ? [
          ServeStaticModule.forRoot({
            rootPath: join(import.meta.dirname, '..', '..', 'frontend', 'dist'),
            exclude: ['/api/{*chemin}'],
          }),
        ]
      : []),
    PrismaModule,
    AuditModule,
    AuthModule,
    ReferentielsModule,
    FonctionnairesModule,
    CreditsModule,
    OrdresModule,
    SituationModule,
    ParametresModule,
    JournalModule,
    PdfModule,
  ],
  controllers: [SanteController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: FiltreErreursPrisma },
  ],
})
export class AppModule {}
