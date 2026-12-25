#!/usr/bin/env node
/**
 * Owner photo import script:
 * Reads .jpg/.jpeg/.png/.webp files from <input_dir>, strips ALL EXIF/GPS metadata
 * by re-encoding through an offscreen browser canvas, and compresses each image
 * under 200 KB as JPEG into <output_dir>.
 *
 * Usage:
 *   node scripts/import-photos.mjs <input_dir> <output_dir>
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
import { chromium } from 'playwright';

const MAX_BYTES = 200 * 1024;
const [inputDir, outputDir] = process.argv.slice(2);

if (!inputDir || !outputDir) {
  console.error('Usage: node scripts/import-photos.mjs <input_dir> <output_dir>');
  process.exit(1);
}

mkdirSync(outputDir, { recursive: true });
const files = readdirSync(inputDir).filter((f) =>
  ['.jpg', '.jpeg', '.png', '.webp'].includes(extname(f).toLowerCase())
);

if (files.length === 0) {
  console.log('No image files found in', inputDir);
  process.exit(0);
}

const browser = await chromium.launch({ headless: true, channel: 'msedge' });
const page = await browser.newPage();

try {
  for (const file of files) {
    const raw = readFileSync(join(inputDir, file));
    const ext = extname(file).toLowerCase().slice(1);
    const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
    const dataUri = `data:${mime};base64,${raw.toString('base64')}`;

    const outBase64 = await page.evaluate(
      async ({ src, maxBytes }) => {
        const img = new Image();
        img.src = src;
        await new Promise((res, rej) => {
          img.onload = res;
          img.onerror = rej;
        });

        // Cap max dimension to 1280px
        const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        // Canvas export strips all EXIF/GPS metadata; binary-search / step quality under maxBytes
        for (let q = 0.85; q >= 0.35; q -= 0.1) {
          const url = canvas.toDataURL('image/jpeg', q);
          const b64 = url.split(',')[1];
          const approxBytes = Math.floor((b64.length * 3) / 4);
          if (approxBytes <= maxBytes) return b64;
        }
        return canvas.toDataURL('image/jpeg', 0.3).split(',')[1];
      },
      { src: dataUri, maxBytes: MAX_BYTES }
    );

    const outBuf = Buffer.from(outBase64, 'base64');
    const outName = `${basename(file, extname(file))}.jpg`;
    writeFileSync(join(outputDir, outName), outBuf);
    console.log(`Processed ${file} -> ${outName} (${(outBuf.length / 1024).toFixed(1)} KB, EXIF/GPS stripped)`);
  }
} finally {
  await browser.close();
}
