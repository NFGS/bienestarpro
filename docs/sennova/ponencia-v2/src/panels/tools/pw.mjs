// Resuelve playwright@1.64 desde el store de pnpm del repo (no está enlazado en la raíz).
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../..');
const require = createRequire(path.join(repo, 'node_modules/.pnpm/playwright@1.64.0/node_modules/playwright/package.json'));
export const { chromium } = require('playwright');
export const REPO = repo;
