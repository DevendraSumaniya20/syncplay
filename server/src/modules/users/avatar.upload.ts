import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { AppError } from '../../utils/errors';

/**
 * Avatars land on local disk under `uploads/avatars` and are served statically.
 *
 * That is the right size of solution for a room-sharing app on one box: no
 * bucket, no credentials, no signed URLs. It is also the first thing to replace
 * if this ever runs on more than one instance — two servers do not share a
 * disk, so a second instance would serve 404s for the first one's uploads. S3
 * or a shared volume is the swap, and only this file has to change.
 */
export const AVATAR_DIR = path.resolve(process.cwd(), 'uploads', 'avatars');
export const AVATAR_URL_PREFIX = '/uploads/avatars';

fs.mkdirSync(AVATAR_DIR, { recursive: true });

const ALLOWED = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export const avatarUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, done) => done(null, AVATAR_DIR),
    filename: (_req, file, done) => {
      // The client's filename never reaches the disk. It is attacker-controlled
      // and the only thing standing between it and path traversal would be a
      // sanitiser that has to be right every time.
      const extension = ALLOWED.get(file.mimetype) ?? '.jpg';
      done(null, `${crypto.randomUUID()}${extension}`);
    },
  }),
  limits: { fileSize: MAX_AVATAR_BYTES, files: 1 },
  fileFilter: (_req, file, done) => {
    if (!ALLOWED.has(file.mimetype)) {
      done(new AppError(400, 'UNSUPPORTED_IMAGE', 'Avatars must be a JPEG, PNG or WebP image'));
      return;
    }
    done(null, true);
  },
});

/** Removes a previous avatar. A missing file is not a problem worth raising. */
export function deleteAvatarFile(avatarUrl: string | null): void {
  if (!avatarUrl?.startsWith(`${AVATAR_URL_PREFIX}/`)) return;

  const filename = path.basename(avatarUrl);
  const target = path.join(AVATAR_DIR, filename);

  // Re-resolved and re-checked: basename should make traversal impossible, and
  // this is what makes sure a change to the line above cannot quietly undo it.
  if (path.dirname(path.resolve(target)) !== AVATAR_DIR) return;

  fs.promises.unlink(target).catch(() => undefined);
}
