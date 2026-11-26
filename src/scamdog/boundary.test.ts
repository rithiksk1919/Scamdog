import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Architecture rules, checked by reading the source files:
 *  - Scamdog never imports bank code (only its own files and npm packages).
 *  - Bank code may only import Scamdog through src/scamdog/index.ts.
 */
const SRC = resolve(__dirname, '..');
const SCAMDOG = resolve(__dirname);

function allSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return allSourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

function importsOf(file: string): string[] {
  const code = readFileSync(file, 'utf8');
  const found = [...code.matchAll(/(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)];
  return found.map((m) => m[1] ?? m[2]);
}

describe('architecture boundary', () => {
  it('Scamdog files never import from outside src/scamdog', () => {
    for (const file of allSourceFiles(SCAMDOG)) {
      for (const spec of importsOf(file)) {
        if (!spec.startsWith('.')) continue; // npm packages / node built-ins are fine
        const target = resolve(join(file, '..'), spec);
        expect(target.startsWith(SCAMDOG), `${file} imports ${spec}`).toBe(true);
      }
    }
  });

  it('bank code imports Scamdog only through src/scamdog/index.ts', () => {
    const bankFiles = allSourceFiles(SRC).filter((f) => !f.startsWith(SCAMDOG));
    for (const file of bankFiles) {
      for (const spec of importsOf(file)) {
        if (!spec.startsWith('.')) continue;
        const target = resolve(join(file, '..'), spec);
        if (target.startsWith(SCAMDOG)) {
          expect([SCAMDOG, join(SCAMDOG, 'index'), join(SCAMDOG, 'index.ts')], `${file} imports ${spec}`).toContain(target);
        }
      }
    }
  });
});
