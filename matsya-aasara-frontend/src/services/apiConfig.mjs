const DEVELOPMENT_API_URL = 'http://127.0.0.1:5000';
const PRODUCTION_API_URL = 'https://aasara-ai-hji1.onrender.com';

export function normalizeApiBaseUrl(value, isProduction = false) {
  const fallback = isProduction ? PRODUCTION_API_URL : DEVELOPMENT_API_URL;
  return (typeof value === 'string' && value.trim() ? value.trim() : fallback)
    .replace(/\/+$/, '');
}

export function buildApiUrl(baseUrl, path) {
  const base = normalizeApiBaseUrl(baseUrl);
  const normalizedPath = `/${String(path || '').replace(/^\/+/, '')}`;
  if (base.endsWith('/api') && normalizedPath.startsWith('/api/')) {
    return `${base}${normalizedPath.slice(4)}`;
  }
  return `${base}${normalizedPath}`;
}
