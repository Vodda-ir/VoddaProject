import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

async function sourceFiles(dir) {
  const entries = await readdir(new URL(`../${dir}/`, import.meta.url), { recursive: true });
  return entries.filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `${dir}/${f}`);
}

test('universal-app has no next/* imports (framework independence)', async () => {
  const files = await sourceFiles('src/universal-app');
  assert.ok(files.length > 50, 'expected a meaningful universal-app source set');
  for (const file of files) {
    const source = await read(file);
    assert.doesNotMatch(source, /from\s+["']next\//, `${file} must not import next/*`);
  }
});

test('universal-app does not hardcode /panel routes', async () => {
  const files = await sourceFiles('src/universal-app');
  for (const file of files) {
    const source = await read(file);
    assert.doesNotMatch(source, /\/panel/, `${file} must not reference /panel`);
  }
});

test('router.ts is the central route contract', async () => {
  const router = await read('src/universal-app/router.ts');
  for (const name of ['home', 'login', 'search', 'teacher', 'book', 'sessions', 'wallet', 'profile']) {
    assert.match(router, new RegExp(`"${name}"`), `route "${name}" missing from contract`);
  }
});

test('app shells consume the central router instead of hardcoded paths', async () => {
  const shells = await read('src/universal-app/ui/shells.tsx');
  assert.match(shells, /from\s+["']\.\.\/router["']/);
});

test('platform/api.ts centralizes the response envelope and coercion helpers', async () => {
  const api = await read('src/universal-app/platform/api.ts');
  assert.match(api, /export type ApiEnvelope/);
  assert.match(api, /export function asRecord/);
  assert.match(api, /export function asArray/);
});

test('errorMessage.ts provides the standard localized error mapping', async () => {
  const errorMessage = await read('src/universal-app/ui/errorMessage.ts');
  assert.match(errorMessage, /defaultErrorMessage/);
  assert.match(errorMessage, /phraseMap/);
});

test('WalletTransactionCard is shared by learner and teacher wallets', async () => {
  const [learner, teacher] = await Promise.all([
    read('src/universal-app/features/wallet/LearnerWalletScreen.tsx'),
    read('src/universal-app/features/teacher/TeacherWalletScreen.tsx'),
  ]);
  assert.match(learner, /WalletTransactionCard/);
  assert.match(teacher, /WalletTransactionCard/);
});

test('native wrapper keeps the local bundle contract (appId, webDir, no server.url)', async () => {
  const cap = await read('native/capacitor.config.ts');
  assert.match(cap, /appId:\s*"ir\.vodda\.vodda"/);
  assert.match(cap, /webDir:\s*"dist"/);
  assert.doesNotMatch(cap, /url:\s*["']https?:\/\//, 'server.url must not point to a remote bundle');
});

test('platform auth adapters never use localStorage for tokens', async () => {
  for (const file of [
    'src/universal-app/platform/web.ts',
    'src/universal-app/platform/auth.ts',
    'src/universal-app/platform/native.ts',
  ]) {
    const source = await read(file);
    assert.doesNotMatch(source, /localStorage/, `${file} must not use localStorage`);
  }
});
