import { mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

const srcDir = join(process.cwd(), 'src', 'core');
const destDir = join(process.cwd(), 'public', 'core');

mkdirSync(destDir, { recursive: true });
for (const file of readdirSync(srcDir)) {
  if (file.endsWith('.js')) {
    copyFileSync(join(srcDir, file), join(destDir, file));
  }
}
