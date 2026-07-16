/**
 * TASK-003 — Frontend environment configuration tests.
 *
 * Verifies that the required configuration files exist with correct content
 * and that no real secrets are accidentally committed.
 *
 * Usage:
 *   node tests/test_environment.mjs
 *
 * Exit code 0 = all tests passed.
 * Exit code 1 = one or more tests failed.
 *
 * No npm dependencies — uses Node.js built-in modules only (fs, path, url).
 * Compatible with Node 18+, which is the minimum version required by Vite 5.
 */

import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

// ─── Path resolution ─────────────────────────────────────────────────────────

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

// ─── Minimal test harness ────────────────────────────────────────────────────

let _passed = 0;
let _failed = 0;

/**
 * Run a single test case.
 * @param {string} name - Human-readable test description.
 * @param {() => void} fn - Test body; throw an Error to signal failure.
 */
function test(name, fn) {
  try {
    fn();
    console.log(`  ✅  ${name}`);
    _passed += 1;
  } catch (/** @type {any} */ err) {
    console.log(`  ❌  ${name}`);
    console.log(`       → ${err.message}`);
    _failed += 1;
  }
}

/**
 * Assert that a condition is true.
 * @param {boolean} condition
 * @param {string} message - Failure message shown when condition is false.
 */
function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

// ─── Test helpers ─────────────────────────────────────────────────────────────

/**
 * Read a file from the repo root, returning its content as a string.
 * @param {string} relativePath - Path relative to the repo root.
 * @returns {string}
 */
function readRepoFile(relativePath) {
  return readFileSync(resolve(REPO_ROOT, relativePath), 'utf-8');
}

/**
 * Parse non-comment, non-empty lines from a dotenv file.
 * @param {string} content - Raw file content.
 * @returns {string[]} Array of "KEY=value" lines (trimmed, comment-stripped).
 */
function parseDotenvKeys(content) {
  return content
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}

/**
 * Parse non-comment, non-empty lines from a .gitignore file.
 * @param {string} content - Raw file content.
 * @returns {string[]} Array of gitignore patterns (trimmed).
 */
function parseGitignorePatterns(content) {
  return content
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}

// ─── .env.example tests ──────────────────────────────────────────────────────

console.log('\n.env.example');

test('file exists at repo root', () => {
  assert(existsSync(resolve(REPO_ROOT, '.env.example')), '.env.example must exist at the repo root');
});

test('VITE_API_BASE_URL variable is declared', () => {
  const keys = parseDotenvKeys(readRepoFile('.env.example'));
  const hasKey = keys.some((line) => line.startsWith('VITE_API_BASE_URL='));
  assert(hasKey, 'VITE_API_BASE_URL must be declared in .env.example');
});

test('VITE_API_BASE_URL has a non-empty placeholder value', () => {
  const keys = parseDotenvKeys(readRepoFile('.env.example'));
  const entry = keys.find((line) => line.startsWith('VITE_API_BASE_URL='));
  assert(entry !== undefined, 'VITE_API_BASE_URL entry not found');
  const value = entry.split('=').slice(1).join('=').trim();
  assert(value.length > 0, 'VITE_API_BASE_URL must have a non-empty placeholder value');
});

test('VITE_API_BASE_URL placeholder is a valid local API URL', () => {
  const keys = parseDotenvKeys(readRepoFile('.env.example'));
  const entry = keys.find((line) => line.startsWith('VITE_API_BASE_URL='));
  assert(entry !== undefined, 'VITE_API_BASE_URL entry not found');
  const value = entry.split('=').slice(1).join('=').trim();
  assert(
    value.startsWith('http://localhost') || value.startsWith('http://127.0.0.1'),
    `VITE_API_BASE_URL placeholder should point to localhost for local dev; got: ${value}`,
  );
});

test('all declared variables use the VITE_ prefix (browser-safe convention)', () => {
  const keys = parseDotenvKeys(readRepoFile('.env.example'));
  const nonViteKeys = keys
    .map((line) => line.split('=')[0])
    .filter((key) => !key.startsWith('VITE_'));
  assert(
    nonViteKeys.length === 0,
    `Non-VITE_ variables found (they won't be exposed to browser code): ${nonViteKeys.join(', ')}`,
  );
});

test('does not contain real production infrastructure URLs', () => {
  const content = readRepoFile('.env.example');
  // Patterns that would indicate a real (non-placeholder) secret is committed
  const suspiciousPatterns = [
    /railway\.app\//i,
    /render\.com\//i,
    /supabase\.co\//i,
    /vercel\.app\//i,
    /herokuapp\.com\//i,
  ];
  for (const pattern of suspiciousPatterns) {
    assert(
      !pattern.test(content),
      `.env.example must not contain real infrastructure URLs (matched: ${pattern})`,
    );
  }
});

// ─── .gitignore tests ────────────────────────────────────────────────────────

console.log('\n.gitignore');

test('file exists at repo root', () => {
  assert(existsSync(resolve(REPO_ROOT, '.gitignore')), '.gitignore must exist at the repo root');
});

test('.env.local is excluded from git tracking', () => {
  const patterns = parseGitignorePatterns(readRepoFile('.gitignore'));
  const excluded = patterns.some(
    (p) => p === '.env.local' || p === '*.local' || p === '.env.*.local',
  );
  assert(
    excluded,
    '.gitignore must contain ".env.local", "*.local", or ".env.*.local" to exclude environment secrets',
  );
});

test('.env is excluded from git tracking', () => {
  const patterns = parseGitignorePatterns(readRepoFile('.gitignore'));
  const excluded = patterns.some((p) => p === '.env' || p === '.env*');
  assert(
    excluded,
    '.gitignore must exclude ".env" to prevent real secrets from being committed',
  );
});

test('node_modules is excluded', () => {
  const patterns = parseGitignorePatterns(readRepoFile('.gitignore'));
  const excluded = patterns.some((p) => p === 'node_modules' || p === 'node_modules/');
  assert(excluded, '.gitignore must exclude "node_modules"');
});

test('build output (dist) is excluded', () => {
  const patterns = parseGitignorePatterns(readRepoFile('.gitignore'));
  const excluded = patterns.some((p) => p === 'dist' || p === 'dist/');
  assert(excluded, '.gitignore must exclude "dist" build output');
});

test('.env.example itself is NOT excluded (it must be committed)', () => {
  const content = readRepoFile('.gitignore');
  // Ensure no pattern explicitly excludes .env.example
  const patterns = parseGitignorePatterns(content);
  const blocksExample = patterns.some((p) => p === '.env.example');
  assert(
    !blocksExample,
    '.env.example must NOT be in .gitignore — it is the safe template file that developers commit',
  );
});

// ─── Summary ─────────────────────────────────────────────────────────────────

const _total = _passed + _failed;
console.log(`\n${_total} test${_total !== 1 ? 's' : ''} — ${_passed} passed, ${_failed} failed\n`);

if (_failed > 0) {
  process.exit(1);
}
