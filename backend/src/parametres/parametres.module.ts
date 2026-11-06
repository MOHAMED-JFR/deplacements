import { Module } from '@nestjs/common';
import { BaremesService } from './baremes.service.js';
import { ComptesService } from './comptes.service.js';
import { ParametresController } from './parametres.controller.js';

@Module({
  controllers: [ParametresController],
  providers: [BaremesService, ComptesService],
})
export class ParametresModule {}
