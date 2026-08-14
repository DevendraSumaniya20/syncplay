import crypto from 'node:crypto';

/**
 * Ambiguous glyphs are excluded (0/O, 1/I/L) — room codes get read aloud and
 * typed by hand, so B8 vs BB confusion costs more than the extra entropy.
 */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;

export function generateRoomCode(): string {
  const bytes = crypto.randomBytes(CODE_LENGTH);
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    // Modulo bias here is negligible: 256 % 31 skews the first 8 symbols by ~0.4%.
    code += ALPHABET[bytes[i]! % ALPHABET.length];
  }
  return code;
}

export function normalizeRoomCode(input: string): string {
  return input.trim().toUpperCase();
}
