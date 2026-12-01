import type { Environment, RequestDraft } from '../types/api';
import { interpolateWithEnv } from './format';

export type CodeLanguage = 'curl' | 'javascript' | 'python';

function buildResolvedParts(draft: RequestDraft, env: Environment | null) {
  let url = interpolateWithEnv(draft.url.trim(), env);
  if (url && !url.startsWith('http://') && !url.startsWith('https://') && !url.includes('://')) {
    url = `https://${url}`;
  }

  const queryPairs: [string, string][] = draft.params
    .filter((p) => p.enabled && p.key.trim() !== '')
    .map((p) => [interpolateWithEnv(p.key, env), interpolateWithEnv(p.value, env)]);

  const headers: Record<string, string> = {};
  for (const h of draft.headers) {
    if (h.enabled && h.key.trim() !== '') {
      headers[interpolateWithEnv(h.key.trim(), env)] = interpolateWithEnv(h.value, env);
    }
  }

  if (draft.auth.type === 'bearer' && draft.auth.bearer_token) {
    headers['Authorization'] = `Bearer ${interpolateWithEnv(draft.auth.bearer_token, env)}`;
  } else if (draft.auth.type === 'basic') {
    const user = interpolateWithEnv(draft.auth.basic_username, env);
    const pass = interpolateWithEnv(draft.auth.basic_password, env);
    headers['Authorization'] = `Basic ${btoa(`${user}:${pass}`)}`;
  } else if (draft.auth.type === 'apikey' && draft.auth.apikey_key) {
    const k = interpolateWithEnv(draft.auth.apikey_key, env);
    const v = interpolateWithEnv(draft.auth.apikey_value, env);
    if (draft.auth.apikey_in === 'query') {
      queryPairs.push([k, v]);
    } else {
      headers[k] = v;
    }
  }

  if (queryPairs.length > 0 && url) {
    const sep = url.includes('?') ? '&' : '?';
    url +=
      sep +
      queryPairs
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&');
  }

  return { url: url || 'https://api.example.com', headers };
}

export function generateCodeSnippet(
  lang: CodeLanguage,
  draft: RequestDraft,
  env: Environment | null
): string {
  const { url, headers } = buildResolvedParts(draft, env);
  const hasBody = draft.method !== 'GET' && draft.method !== 'HEAD' && draft.body.mode !== 'none';

  if (lang === 'curl') {
    const lines = [`curl -X ${draft.method} '${url.replace(/'/g, "'\\''")}'`];
    for (const [k, v] of Object.entries(headers)) {
      lines.push(`  -H '${k}: ${v.replace(/'/g, "'\\''")}'`);
    }
    if (hasBody) {
      if (draft.body.mode === 'raw') {
        const raw = interpolateWithEnv(draft.body.raw, env);
        if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
          lines.push(`  -H 'Content-Type: application/${draft.body.raw_language === 'json' ? 'json' : 'octet-stream'}'`);
        }
        lines.push(`  -d '${raw.replace(/'/g, "'\\''")}'`);
      } else if (draft.body.mode === 'urlencoded') {
        for (const item of draft.body.urlencoded.filter((i) => i.enabled && i.key)) {
          lines.push(
            `  --data-urlencode '${interpolateWithEnv(item.key, env)}=${interpolateWithEnv(item.value, env)}'`
          );
        }
      } else if (draft.body.mode === 'formdata') {
        for (const item of draft.body.formdata.filter((i) => i.enabled && i.key)) {
          if (item.type === 'file') {
            lines.push(`  -F '${item.key}=@${item.file_name || 'file.bin'}'`);
          } else {
            lines.push(
              `  -F '${interpolateWithEnv(item.key, env)}=${interpolateWithEnv(item.value, env)}'`
            );
          }
        }
      }
    }
    return lines.join(' \\\n');
  }

  if (lang === 'javascript') {
    const opts: Record<string, unknown> = { method: draft.method };
    const finalHeaders = { ...headers };
    let bodyExpr: string | null = null;

    if (hasBody && draft.body.mode === 'raw') {
      if (!Object.keys(finalHeaders).some((k) => k.toLowerCase() === 'content-type')) {
        finalHeaders['Content-Type'] =
          draft.body.raw_language === 'json' ? 'application/json' : 'text/plain';
      }
      bodyExpr = JSON.stringify(interpolateWithEnv(draft.body.raw, env));
    } else if (hasBody && draft.body.mode === 'urlencoded') {
      const pairs = draft.body.urlencoded
        .filter((i) => i.enabled && i.key)
        .map((i) => [interpolateWithEnv(i.key, env), interpolateWithEnv(i.value, env)]);
      bodyExpr = `new URLSearchParams(${JSON.stringify(pairs)})`;
    }

    if (Object.keys(finalHeaders).length > 0) {
      opts.headers = finalHeaders;
    }

    const optLines = [
      `  method: ${JSON.stringify(draft.method)},`,
      ...(Object.keys(finalHeaders).length > 0
        ? [`  headers: ${JSON.stringify(finalHeaders, null, 2).replace(/\n/g, '\n  ')},`]
        : []),
      ...(bodyExpr ? [`  body: ${bodyExpr},`] : []),
    ];

    return `const response = await fetch(${JSON.stringify(url)}, {\n${optLines.join('\n')}\n});\nconst data = await response.text();\nconsole.log(response.status, data);`;
  }

  // Python (httpx)
  const pyLines = ['import httpx', ''];
  const pyArgs = [`    ${JSON.stringify(draft.method)},`, `    ${JSON.stringify(url)},`];
  if (Object.keys(headers).length > 0) {
    pyArgs.push(`    headers=${JSON.stringify(headers, null, 4).replace(/\n/g, '\n    ')},`);
  }
  if (hasBody) {
    if (draft.body.mode === 'raw') {
      const raw = interpolateWithEnv(draft.body.raw, env);
      if (draft.body.raw_language === 'json') {
        try {
          const parsed = JSON.parse(raw);
          pyArgs.push(`    json=${JSON.stringify(parsed, null, 4).replace(/\n/g, '\n    ')},`);
        } catch {
          pyArgs.push(`    content=${JSON.stringify(raw)},`);
        }
      } else {
        pyArgs.push(`    content=${JSON.stringify(raw)},`);
      }
    } else if (draft.body.mode === 'urlencoded') {
      const obj = Object.fromEntries(
        draft.body.urlencoded
          .filter((i) => i.enabled && i.key)
          .map((i) => [interpolateWithEnv(i.key, env), interpolateWithEnv(i.value, env)])
      );
      pyArgs.push(`    data=${JSON.stringify(obj, null, 4).replace(/\n/g, '\n    ')},`);
    }
  }
  pyLines.push(`response = httpx.request(\n${pyArgs.join('\n')}\n)`);
  pyLines.push('print(response.status_code, response.text)');
  return pyLines.join('\n');
}
