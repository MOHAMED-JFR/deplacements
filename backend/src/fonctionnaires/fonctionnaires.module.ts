import { Module } from '@nestjs/common';
import { FonctionnairesController } from './fonctionnaires.controller.js';
import { FonctionnairesService } from './fonctionnaires.service.js';

@Module({
  controllers: [FonctionnairesController],
  providers: [FonctionnairesService],
})
export class FonctionnairesModule {}
