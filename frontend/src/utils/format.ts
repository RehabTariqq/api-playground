import type { Environment, HttpMethod, KeyValuePair, RequestDraft } from '../types/api';

export const HTTP_METHODS: HttpMethod[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
];

export function methodColorClass(method: string): string {
  switch (method.toUpperCase()) {
    case 'GET':
      return 'text-emerald-400';
    case 'POST':
      return 'text-amber-400';
    case 'PUT':
      return 'text-sky-400';
    case 'PATCH':
      return 'text-violet-400';
    case 'DELETE':
      return 'text-rose-400';
    case 'HEAD':
      return 'text-teal-400';
    case 'OPTIONS':
      return 'text-zinc-400';
    default:
      return 'text-zinc-300';
  }
}

export function statusColorClass(status: number | null): string {
  if (status === null) return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
  if (status >= 200 && status < 300)
    return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
  if (status >= 300 && status < 400)
    return 'bg-sky-500/15 text-sky-400 border-sky-500/30';
  if (status >= 400 && status < 500)
    return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
  return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function createEmptyDraft(): RequestDraft {
  return {
    name: 'New Request',
    method: 'GET',
    url: '',
    params: [],
    headers: [],
    auth: {
      type: 'none',
      bearer_token: '',
      basic_username: '',
      basic_password: '',
      apikey_key: '',
      apikey_value: '',
      apikey_in: 'header',
    },
    body: {
      mode: 'none',
      raw_language: 'json',
      raw: '',
      urlencoded: [],
      formdata: [],
    },
    settings: {
      timeout_seconds: 30,
      follow_redirects: true,
      verify_ssl: true,
    },
  };
}

export function interpolateWithEnv(text: string, env: Environment | null): string {
  if (!text || !env) return text;
  const map = new Map<string, string>();
  for (const v of env.variables) {
    if (v.enabled && v.key) map.set(v.key, v.value);
  }
  return text.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (full, name: string) =>
    map.has(name) ? (map.get(name) as string) : full
  );
}

export function detectResponseLanguage(contentType: string, body: string): string {
  const ct = contentType.toLowerCase();
  if (ct.includes('json')) return 'json';
  if (ct.includes('xml') || ct.includes('svg')) return 'xml';
  if (ct.includes('html')) return 'html';
  if (ct.includes('javascript')) return 'javascript';
  const trimmed = body.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      // not valid json
    }
  }
  if (trimmed.startsWith('<!DOCTYPE html') || trimmed.startsWith('<html')) {
    return 'html';
  }
  if (trimmed.startsWith('<?xml')) {
    return 'xml';
  }
  return 'plaintext';
}

export function tryFormatJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

export function parseQueryFromUrl(url: string): KeyValuePair[] {
  const qIndex = url.indexOf('?');
  if (qIndex === -1) return [];
  const queryStr = url.slice(qIndex + 1).split('#')[0];
  if (!queryStr) return [];
  return queryStr.split('&').map((part) => {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) {
      return { key: decodeURIComponent(part), value: '', enabled: true, description: '' };
    }
    return {
      key: decodeURIComponent(part.slice(0, eqIdx)),
      value: decodeURIComponent(part.slice(eqIdx + 1)),
      enabled: true,
      description: '',
    };
  });
}

export function buildUrlWithParams(baseUrl: string, params: KeyValuePair[]): string {
  const qIndex = baseUrl.indexOf('?');
  const hashIndex = baseUrl.indexOf('#');
  const hash = hashIndex !== -1 ? baseUrl.slice(hashIndex) : '';
  const withoutHash = hashIndex !== -1 ? baseUrl.slice(0, hashIndex) : baseUrl;
  const cleanBase = qIndex !== -1 ? withoutHash.slice(0, qIndex) : withoutHash;

  const active = params.filter((p) => p.enabled && p.key.trim() !== '');
  if (active.length === 0) return `${cleanBase}${hash}`;

  const qs = active
    .map((p) => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`)
    .join('&');
  return `${cleanBase}?${qs}${hash}`;
}
