#!/usr/bin/env node
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const cliEntryUrl = new URL('../dist/cli.js', import.meta.url);
if (!fs.existsSync(fileURLToPath(cliEntryUrl))) {
  console.error(
    '[Artistic-PPT] 未检测到编译产物 dist/cli.js。首次克隆后请先在仓库根目录执行: npm ci && npm run build'
  );
  process.exit(1);
}

await import(cliEntryUrl.href);
