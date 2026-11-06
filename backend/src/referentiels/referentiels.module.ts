import { Module } from '@nestjs/common';
import { ReferentielsController } from './referentiels.controller.js';

@Module({ controllers: [ReferentielsController] })
export class ReferentielsModule {}
