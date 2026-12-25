import { Module } from '@nestjs/common';
import { JournalModule } from '../journal/journal.module.js';
import { OrdresModule } from '../ordres/ordres.module.js';
import { PdfController } from './pdf.controller.js';
import { PdfService } from './pdf.service.js';

@Module({
  imports: [JournalModule, OrdresModule],
  controllers: [PdfController],
  providers: [PdfService],
})
export class PdfModule {}
