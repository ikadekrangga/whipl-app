import { AppError } from '../../../common/errors/app-error.js';

/** 404 when the row is gone, 409 when the client edited an older version. */
export function assertVersion<T extends { version: number }>(
  current: T | null,
  version: number,
): asserts current is T {
  if (current === null) throw new AppError('not_found');
  if (current.version !== version) {
    throw new AppError('version_conflict', {
      detail: 'Data sudah diubah oleh pihak lain. Muat ulang lalu ulangi perubahan.',
    });
  }
}

/** updateVersioned returned false: another write got in between the read and the update. */
export function assertUpdated(updated: boolean): void {
  if (!updated)
    throw new AppError('version_conflict', { detail: 'Data sudah diubah oleh pihak lain.' });
}
