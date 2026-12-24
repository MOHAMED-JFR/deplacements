import { Module } from '@nestjs/common';
import { CreditsModule } from '../credits/credits.module.js';
import { OrdresController } from './ordres.controller.js';
import { OrdresService } from './ordres.service.js';

@Module({
  imports: [CreditsModule],
  controllers: [OrdresController],
  providers: [OrdresService],
  exports: [OrdresService],
})
export class OrdresModule {}
