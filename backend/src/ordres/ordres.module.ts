import { Module } from '@nestjs/common';
import { OrdresController } from './ordres.controller.js';
import { OrdresService } from './ordres.service.js';

@Module({
  controllers: [OrdresController],
  providers: [OrdresService],
  exports: [OrdresService],
})
export class OrdresModule {}
