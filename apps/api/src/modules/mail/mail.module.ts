import { Global, Module } from '@nestjs/common';

import { MailQueue } from './mail.queue.js';

/** Enqueueing side of mail (api). Sending happens in the worker (src/worker.ts). */
@Global()
@Module({ providers: [MailQueue], exports: [MailQueue] })
export class MailModule {}
