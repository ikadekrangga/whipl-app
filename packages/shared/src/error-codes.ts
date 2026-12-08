/**
 * API error codes, their HTTP status and a default title (API_SPECIFICATION.md §2).
 * Shared by the API (AppError, problem+json) and the web client (ApiError).
 */
export const ERROR_CODES = {
  bad_request: { status: 400, title: 'Permintaan tidak valid' },
  unauthenticated: { status: 401, title: 'Perlu masuk terlebih dahulu' },
  invalid_credentials: { status: 401, title: 'Email atau password salah' },
  forbidden: { status: 403, title: 'Akses ditolak' },
  csrf_invalid: { status: 403, title: 'Token CSRF tidak valid' },
  account_disabled: { status: 403, title: 'Akun dinonaktifkan' },
  not_found: { status: 404, title: 'Tidak ditemukan' },
  conflict: { status: 409, title: 'Terjadi konflik data' },
  slug_taken: { status: 409, title: 'Slug sudah dipakai' },
  version_conflict: { status: 409, title: 'Data sudah diubah oleh pihak lain' },
  last_admin: { status: 409, title: 'Admin terakhir tidak dapat diubah' },
  payload_too_large: { status: 413, title: 'Ukuran data terlalu besar' },
  validation_failed: { status: 422, title: 'Validasi gagal' },
  quota_exceeded: { status: 422, title: 'Kuota terlampaui' },
  token_invalid: { status: 422, title: 'Token tidak valid atau sudah kedaluwarsa' },
  unknown_visualizer: { status: 422, title: 'Visualizer type tidak dikenal' },
  rate_limited: { status: 429, title: 'Terlalu banyak permintaan' },
  internal_error: { status: 500, title: 'Terjadi kesalahan pada server' },
  unavailable: { status: 503, title: 'Layanan sedang tidak tersedia' },
} as const satisfies Record<string, { status: number; title: string }>;

export type ErrorCode = keyof typeof ERROR_CODES;

export interface FieldError {
  path: string;
  message: string;
}

/** RFC 9457 problem details body returned by every API error. */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: ErrorCode;
  detail?: string;
  errors?: FieldError[];
  requestId: string;
}
