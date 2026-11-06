import { Module } from '@nestjs/common';
import { OrdresModule } from '../ordres/ordres.module.js';
import { PdfController } from './pdf.controller.js';
import { PdfService } from './pdf.service.js';

@Module({
  imports: [OrdresModule],
  controllers: [PdfController],
  providers: [PdfService],
})
export class PdfModule {}
