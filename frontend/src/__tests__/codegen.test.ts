import { describe, expect, it } from 'vitest';
import type { Environment } from '../types/api';
import { generateCodeSnippet } from '../utils/codegen';
import { createEmptyDraft } from '../utils/format';

describe('generateCodeSnippet', () => {
  const env: Environment = {
    id: 'env-1',
    name: 'Prod',
    is_active: true,
    variables: [
      { key: 'baseUrl', value: 'https://api.example.com', enabled: true, is_secret: false },
      { key: 'apiToken', value: 'tok_123', enabled: true, is_secret: true },
    ],
    created_at: '',
    updated_at: '',
  };

  it('generates cURL, JS fetch, and Python httpx snippets with env interpolation', () => {
    const draft = createEmptyDraft();
    draft.method = 'POST';
    draft.url = '{{baseUrl}}/v1/orders';
    draft.auth = { ...draft.auth, type: 'bearer', bearer_token: '{{apiToken}}' };
    draft.body = { ...draft.body, mode: 'raw', raw_language: 'json', raw: '{"item":"book"}' };

    const curl = generateCodeSnippet('curl', draft, env);
    expect(curl).toContain("curl -X POST 'https://api.example.com/v1/orders'");
    expect(curl).toContain("Authorization: Bearer tok_123");
    expect(curl).toContain('-d \'{"item":"book"}\'');

    const js = generateCodeSnippet('javascript', draft, env);
    expect(js).toContain('await fetch("https://api.example.com/v1/orders"');
    expect(js).toContain('"Authorization": "Bearer tok_123"');

    const py = generateCodeSnippet('python', draft, env);
    expect(py).toContain('import httpx');
    expect(py).toContain('"https://api.example.com/v1/orders"');
    expect(py).toContain('json={');
  });
});
