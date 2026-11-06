import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client.js';

/** Accès à MySQL. Toutes les requêtes passent par Prisma (paramétrées → pas d'injection SQL). */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService) {
    super({ adapter: new PrismaMariaDb(config.getOrThrow<string>('DATABASE_URL')) });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
