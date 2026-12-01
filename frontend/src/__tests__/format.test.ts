import { describe, expect, it } from 'vitest';
import type { Environment } from '../types/api';
import {
  buildUrlWithParams,
  detectResponseLanguage,
  formatBytes,
  formatDuration,
  interpolateWithEnv,
  parseQueryFromUrl,
  tryFormatJson,
} from '../utils/format';

describe('format utilities', () => {
  it('parses and rebuilds query params in URLs', () => {
    const params = parseQueryFromUrl('https://api.example.com/users?page=2&sort=asc');
    expect(params).toHaveLength(2);
    expect(params[0]).toMatchObject({ key: 'page', value: '2', enabled: true });

    const rebuilt = buildUrlWithParams('https://api.example.com/users?old=1', [
      { key: 'page', value: '3', enabled: true },
      { key: 'skip', value: '10', enabled: false },
    ]);
    expect(rebuilt).toBe('https://api.example.com/users?page=3');
  });

  it('interpolates environment variables and leaves unknown ones intact', () => {
    const env: Environment = {
      id: '1',
      name: 'Dev',
      is_active: true,
      variables: [
        { key: 'host', value: 'https://dev.api.com', enabled: true, is_secret: false },
        { key: 'disabledVar', value: 'nope', enabled: false, is_secret: false },
      ],
      created_at: '',
      updated_at: '',
    };

    expect(interpolateWithEnv('{{host}}/v1/{{missing}}/{{disabledVar}}', env)).toBe(
      'https://dev.api.com/v1/{{missing}}/{{disabledVar}}'
    );
  });

  it('detects response language and formats JSON', () => {
    expect(detectResponseLanguage('application/json; charset=utf-8', '{}')).toBe('json');
    expect(detectResponseLanguage('text/plain', '{"ok":true}')).toBe('json');
    expect(detectResponseLanguage('text/html', '<html></html>')).toBe('html');
    expect(tryFormatJson('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(tryFormatJson('not-json')).toBe('not-json');
  });

  it('formats bytes and durations', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatDuration(45)).toBe('45 ms');
    expect(formatDuration(1500)).toBe('1.50 s');
  });
});
