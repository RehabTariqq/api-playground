import { useState } from 'react';
import Editor from '@monaco-editor/react';
import { AlertTriangle, Check, Copy, Download, WrapText } from 'lucide-react';
import type { ProxyExecuteResponse } from '../types/api';
import {
  detectResponseLanguage,
  formatBytes,
  formatDuration,
  statusColorClass,
  tryFormatJson,
} from '../utils/format';
import { KeyValueTable } from './KeyValueTable';

interface ResponseViewerProps {
  response: ProxyExecuteResponse | null;
  loading: boolean;
}

type RespTab = 'body' | 'headers' | 'cookies';

export function ResponseViewer({ response, loading }: ResponseViewerProps) {
  const [tab, setTab] = useState<RespTab>('body');
  const [viewMode, setViewMode] = useState<'pretty' | 'raw'>('pretty');
  const [wordWrap, setWordWrap] = useState(true);
  const [copied, setCopied] = useState(false);

  if (loading) {
    return (
      <section className="flex flex-1 items-center justify-center bg-zinc-950 text-xs text-zinc-400">
        <div className="flex items-center gap-2.5">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          Executing request through SSRF-safe proxy...
        </div>
      </section>
    );
  }

  if (!response) {
    return (
      <section className="flex flex-1 flex-col items-center justify-center bg-zinc-950 px-6 text-center">
        <p className="text-sm font-medium text-zinc-300">Ready to send a request</p>
        <p className="mt-1 max-w-md text-xs text-zinc-500">
          Enter a URL above and click Send (or press Enter). All outbound requests are
          validated against SSRF and DNS rebinding attacks.
        </p>
      </section>
    );
  }

  const language = detectResponseLanguage(response.content_type, response.body);
  const displayBody =
    response.body_is_base64
      ? `[Binary response (${formatBytes(response.size_bytes)}, ${response.content_type || 'application/octet-stream'}) — click Download to save]`
      : viewMode === 'pretty' && language === 'json'
        ? tryFormatJson(response.body)
        : response.body;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(displayBody);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    let blob: Blob;
    if (response.body_is_base64) {
      const byteChars = atob(response.body);
      const byteNums = new Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        byteNums[i] = byteChars.charCodeAt(i);
      }
      blob = new Blob([new Uint8Array(byteNums)], {
        type: response.content_type || 'application/octet-stream',
      });
    } else {
      blob = new Blob([response.body], {
        type: response.content_type || 'text/plain;charset=utf-8',
      });
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = language === 'json' ? 'response.json' : 'response.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col bg-zinc-950">
      {/* Status & Metrics Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-3 py-2">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-zinc-400">Response</span>
          {response.ok ? (
            <span
              className={`rounded border px-2 py-0.5 font-mono text-xs font-semibold ${statusColorClass(response.status_code)}`}
            >
              {response.status_code} {response.status_text}
            </span>
          ) : (
            <span className="rounded border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-rose-400">
              Request Blocked / Failed
            </span>
          )}
          <span className="text-zinc-400">
            Time: <strong className="text-zinc-200">{formatDuration(response.duration_ms)}</strong>
          </span>
          <span className="text-zinc-400">
            Size: <strong className="text-zinc-200">{formatBytes(response.size_bytes)}</strong>
          </span>
          {response.redirects.length > 0 && (
            <span
              className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-300"
              title={response.redirects.join(' -> ')}
            >
              {response.redirects.length} redirect{response.redirects.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {tab === 'body' && !response.body_is_base64 && response.ok && (
            <>
              <div className="flex rounded border border-zinc-800 bg-zinc-900 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setViewMode('pretty')}
                  className={`rounded px-2 py-0.5 ${
                    viewMode === 'pretty'
                      ? 'bg-zinc-700 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Pretty
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('raw')}
                  className={`rounded px-2 py-0.5 ${
                    viewMode === 'raw'
                      ? 'bg-zinc-700 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Raw
                </button>
              </div>
              <button
                type="button"
                onClick={() => setWordWrap((w) => !w)}
                className={`rounded border p-1 ${
                  wordWrap
                    ? 'border-indigo-500/50 bg-indigo-500/10 text-indigo-300'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                }`}
                title="Toggle word wrap"
              >
                <WrapText className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {response.ok && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
              >
                <Download className="h-3 w-3" />
                Save
              </button>
            </>
          )}
        </div>
      </div>

      {/* Error Banner */}
      {response.error && (
        <div className="m-3 flex items-start gap-2.5 rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>
            <p className="font-semibold text-rose-200">Execution Error</p>
            <p className="mt-0.5 font-mono text-[11px]">{response.error}</p>
          </div>
        </div>
      )}

      {/* Response Tabs */}
      {response.ok && (
        <>
          <div className="flex items-center gap-1 border-b border-zinc-800 px-3">
            {(
              [
                ['body', 'Body'],
                ['headers', `Headers (${response.headers.length})`],
                ['cookies', `Cookies (${response.cookies.length})`],
              ] as [RespTab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`border-b-2 px-3 py-1.5 text-xs font-medium ${
                  tab === key
                    ? 'border-indigo-500 text-zinc-100'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-hidden">
            {tab === 'body' && (
              <Editor
                height="100%"
                language={viewMode === 'raw' ? 'plaintext' : language}
                theme="vs-dark"
                value={displayBody}
                options={{
                  readOnly: true,
                  minimap: { enabled: false },
                  fontSize: 12,
                  wordWrap: wordWrap ? 'on' : 'off',
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                }}
              />
            )}

            {tab === 'headers' && (
              <div className="h-full overflow-y-auto p-3">
                <KeyValueTable items={response.headers} onChange={() => {}} readOnly />
              </div>
            )}

            {tab === 'cookies' && (
              <div className="h-full overflow-y-auto p-3">
                {response.cookies.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">
                    No cookies returned in this response.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-md border border-zinc-800 bg-zinc-900/50">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-zinc-800 bg-zinc-900 text-zinc-400">
                          <th className="px-3 py-2 font-medium">Name</th>
                          <th className="px-3 py-2 font-medium">Value</th>
                          <th className="px-3 py-2 font-medium">Domain</th>
                          <th className="px-3 py-2 font-medium">Path</th>
                          <th className="px-3 py-2 font-medium">Flags</th>
                        </tr>
                      </thead>
                      <tbody>
                        {response.cookies.map((c, i) => (
                          <tr key={i} className="border-b border-zinc-800/70 last:border-b-0">
                            <td className="px-3 py-1.5 font-mono text-zinc-200">{c.name}</td>
                            <td className="px-3 py-1.5 font-mono text-zinc-300">{c.value}</td>
                            <td className="px-3 py-1.5 text-zinc-400">{c.domain ?? '-'}</td>
                            <td className="px-3 py-1.5 text-zinc-400">{c.path ?? '-'}</td>
                            <td className="px-3 py-1.5 text-zinc-400">
                              {[c.http_only && 'HttpOnly', c.secure && 'Secure']
                                .filter(Boolean)
                                .join(', ') || '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
