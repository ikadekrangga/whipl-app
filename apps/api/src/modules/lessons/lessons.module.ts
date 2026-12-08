import { Module } from '@nestjs/common';

import { LessonsPublicController } from './lessons.public.controller.js';
import { LessonsRepository } from './lessons.repository.js';
import { LessonsService } from './lessons.service.js';

@Module({
  controllers: [LessonsPublicController],
  providers: [LessonsService, LessonsRepository],
})
export class LessonsModule {}
