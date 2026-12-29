import { expect, it } from '@jest/globals';

/* eslint-disable @typescript-eslint/no-require-imports */
declare const __dirname: string;
type Entry = { name: string; isDirectory: () => boolean };
const { readdirSync, readFileSync } = require('fs') as { readdirSync: (dir: string, o: { withFileTypes: true }) => Entry[]; readFileSync: (file: string, e: 'utf8') => string };
const { join } = require('path') as { join: (...parts: string[]) => string };

/** Skriftstørrelsene i appen, de samme som i iOS (se AGENTS.md). En ny størrelse skal være et valg, ikke et uhell. */
const SIZES = [12, 13, 15, 16, 17, 20, 22, 34];

const tsx = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? tsx(join(dir, f.name)) : f.name.endsWith('.tsx') ? [join(dir, f.name)] : []));

it('appen bruker bare de faste skriftstørrelsene', () => {
  const src = join(__dirname, '../..');
  const odd = [...tsx(join(src, 'app')), ...tsx(join(src, 'components'))].flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/fontSize: ([\d.]+)/g)].filter((m) => !SIZES.includes(Number(m[1]))).map((m) => `${file.slice(src.length + 1)}: ${m[1]}`)
  );
  expect(odd).toEqual([]);
});
