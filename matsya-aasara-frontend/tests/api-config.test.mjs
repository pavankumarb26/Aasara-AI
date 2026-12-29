import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildApiUrl, normalizeApiBaseUrl } from '../src/services/apiConfig.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('development and production environment files use the supplied backend URLs', () => {
  assert.match(read('../.env.development'), /^VITE_API_BASE_URL=http:\/\/127\.0\.0\.1:5000\s*$/);
  const production = read('../.env.production');
  assert.match(production, /^VITE_API_BASE_URL=https:\/\/aasara-ai-hji1\.onrender\.com\s*$/);
  assert.doesNotMatch(production, /localhost|127\.0\.0\.1/);
});

test('API URL handling removes trailing slashes and avoids duplicate api prefixes', () => {
  assert.equal(normalizeApiBaseUrl(' https://api.example/ '), 'https://api.example');
  assert.equal(buildApiUrl('https://api.example/', '/api/auth/login'), 'https://api.example/api/auth/login');
  assert.equal(buildApiUrl('https://api.example/api/', '/api/auth/login'), 'https://api.example/api/auth/login');
});

test('production fallback uses the Aasara-AI backend and local fallback uses localhost', () => {
  assert.equal(normalizeApiBaseUrl(undefined, true), 'https://aasara-ai-hji1.onrender.com');
  assert.equal(normalizeApiBaseUrl(undefined, false), 'http://127.0.0.1:5000');
});

test('Render SPA fallback is present for Vite public assets', () => {
  assert.equal(read('../public/_redirects').trim(), '/* /index.html 200');
});
