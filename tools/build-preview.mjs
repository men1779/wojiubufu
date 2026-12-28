import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const game = new URL('../game/', import.meta.url);
execFileSync(process.execPath, ['tools/build-web.mjs'], { cwd: fileURLToPath(game), stdio: 'inherit' });
copyFileSync(new URL('web/play.html', game), new URL('../index.html', import.meta.url));
