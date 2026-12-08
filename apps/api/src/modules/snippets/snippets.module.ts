import { Module } from '@nestjs/common';

import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { SnippetsController } from './snippets.controller.js';
import { SnippetsRepository } from './snippets.repository.js';
import { SnippetsService } from './snippets.service.js';

@Module({
  controllers: [SnippetsController],
  providers: [SnippetsService, SnippetsRepository, IdempotencyService],
})
export class SnippetsModule {}
