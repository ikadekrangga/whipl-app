// Web Crypto is available in Node and browsers; declared here because this package
// compiles against ES2022 only (no DOM or Node typings).
declare const crypto: { getRandomValues<T extends Uint8Array>(array: T): T };

/**
 * RFC 9562 UUID version 7: 48-bit Unix millisecond timestamp followed by random bits,
 * so ids sort by creation time (DATABASE_DESIGN.md: primary keys are UUID v7).
 */
export function uuidv7(timestampMs: number = Date.now()): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let timestamp = timestampMs;
  for (let i = 5; i >= 0; i -= 1) {
    bytes[i] = timestamp % 256;
    timestamp = Math.floor(timestamp / 256);
  }
  const view = new DataView(bytes.buffer);
  view.setUint8(6, 0x70 | (view.getUint8(6) & 0x0f)); // version 7
  view.setUint8(8, 0x80 | (view.getUint8(8) & 0x3f)); // RFC 9562 variant
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
