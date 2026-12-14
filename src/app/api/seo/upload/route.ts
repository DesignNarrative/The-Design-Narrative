import crypto from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import sharp from 'sharp';
import { clientIp, consumeRateLimit } from '@/lib/seo/auth';
import { fail, guard, json, safeServerError } from '@/lib/seo/api';

const UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'assets', 'seo');
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_DIMENSION_PX = 8000;
const MAX_TOTAL_PIXELS = 40_000_000;

const FORMAT_TO_EXT: Record<string, string> = {
  jpeg: '.jpg',
  png: '.png',
  webp: '.webp',
  gif: '.gif',
};

/** Inspect binary magic bytes before passing buffer to image decoder. Disallows SVG/HTML/scripts. */
function detectMagicFormat(buf: Buffer): 'jpeg' | 'png' | 'webp' | 'gif' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  // GIF: GIF87a or GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return 'gif';
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

export async function POST(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;

  const ip = clientIp(req);
  const rl = consumeRateLimit(ip, 'upload', 20, 10 * 60 * 1000);
  if (!rl.ok) {
    return fail('Upload rate limit exceeded. Please try again shortly.', 429, {
      'Retry-After': String(rl.retryAfterSec),
    });
  }

  try {
    const formData = await req.formData();
    const entry = formData.get('file');

    if (!entry || typeof entry === 'string' || !(entry instanceof File)) {
      return fail('No valid file uploaded.', 400);
    }

    if (entry.size <= 0 || entry.size > MAX_UPLOAD_BYTES) {
      return fail('Image size must be between 1 byte and 5MB.', 413);
    }

    const buffer = Buffer.from(await entry.arrayBuffer());
    if (buffer.length > MAX_UPLOAD_BYTES) {
      return fail('Image size exceeds 5MB limit.', 413);
    }

    const magicFormat = detectMagicFormat(buffer);
    if (!magicFormat) {
      return fail('Invalid image format. Only verified JPG, PNG, WebP, or GIF raster images are allowed (SVG is blocked for security).', 415);
    }

    // Decode & verify image structure and dimensions using sharp (blocks polyglots and pixel bombs)
    let ext: string;
    try {
      const meta = await sharp(buffer, { limitInputPixels: MAX_TOTAL_PIXELS }).metadata();
      if (!meta.format || meta.format !== magicFormat || !(meta.format in FORMAT_TO_EXT)) {
        return fail('File contents do not match a valid raster image format.', 415);
      }
      if (!meta.width || !meta.height || meta.width > MAX_DIMENSION_PX || meta.height > MAX_DIMENSION_PX) {
        return fail('Image dimensions exceed maximum allowed bounds (8000x8000px).', 400);
      }
      ext = FORMAT_TO_EXT[meta.format];
    } catch {
      return fail('Uploaded image appears corrupted or malformed.', 415);
    }

    await fs.mkdir(UPLOAD_DIR, { recursive: true });

    // Generate cryptographically random filename; never derive extension from client filename
    const fileName = `seo-${crypto.randomUUID()}${ext}`;
    const filePath = path.resolve(UPLOAD_DIR, fileName);

    // Path traversal containment assertion
    if (!filePath.startsWith(UPLOAD_DIR + path.sep)) {
      return fail('Invalid upload target.', 400);
    }

    await fs.writeFile(filePath, buffer, { flag: 'wx', mode: 0o644 });

    const publicUrl = `/assets/seo/${fileName}`;
    return json({ ok: true, url: publicUrl, fileName });
  } catch (e) {
    return safeServerError(e, 'File upload failed.');
  }
}
