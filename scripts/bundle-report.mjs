#!/usr/bin/env node

import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const platform = process.argv.includes('--android') ? 'android' : 'ios';
if (!process.argv.includes('--skip-export')) {
  execSync(`npx expo export --platform ${platform} --source-maps --output-dir dist`, { stdio: 'inherit' });
}

const dir = join('dist', '_expo', 'static', 'js', platform);
const files = readdirSync(dir);
const bundle = files.find((f) => f.endsWith('.hbc') || f.endsWith('.js'));
const map = files.find((f) => f.endsWith('.map'));
if (!bundle || !map) throw new Error(`No bundle/map found in ${dir}`);

const bundleBytes = statSync(join(dir, bundle)).size;
const gzipBytes = gzipSync(readFileSync(join(dir, bundle))).length;
const sm = JSON.parse(readFileSync(join(dir, map), 'utf8'));

function bucket(source) {
  const s = source.replace(/\\/g, '/');
  const nm = s.lastIndexOf('node_modules/');
  if (nm === -1) return s.includes('/src/') || s.startsWith('src/') ? 'app code (src/)' : 'other';
  const rest = s.slice(nm + 'node_modules/'.length).split('/');
  return rest[0]?.startsWith('@') ? `${rest[0]}/${rest[1]}` : (rest[0] ?? 'other');
}

const sizes = new Map();
let total = 0;
sm.sources.forEach((src, i) => {
  const len = sm.sourcesContent?.[i]?.length ?? 0;
  total += len;
  const key = bucket(src);
  sizes.set(key, (sizes.get(key) ?? 0) + len);
});

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(`\nPlatform: ${platform}`);
console.log(`Bundle:   ${bundle}`);
console.log(`Size:     ${kb(bundleBytes)} (Hermes bytecode), ${kb(gzipBytes)} gzipped`);
console.log(`Modules:  ${sm.sources.length}\n`);
console.log('| Package | Share | ≈ Bytecode |');
console.log('| --- | ---: | ---: |');
const rows = [...sizes.entries()].sort((a, b) => b[1] - a[1]);
const top = rows.slice(0, 15);
const restBytes = rows.slice(15).reduce((s, [, v]) => s + v, 0);
for (const [name, len] of [...top, [`${rows.length - 15} other packages`, restBytes]]) {
  const share = len / total;
  console.log(`| ${name} | ${(share * 100).toFixed(1)}% | ${kb(share * bundleBytes)} |`);
}
