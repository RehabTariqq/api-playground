import { useState } from 'react';
import Editor from '@monaco-editor/react';
import { Code2, Play, Plus, Save, Sparkles, Trash2, Upload } from 'lucide-react';
import type {
  AuthConfig,
  BodyConfig,
  Environment,
  FormDataItem,
  HttpMethod,
  KeyValuePair,
  RequestDraft,
} from '../types/api';
import {
  HTTP_METHODS,
  buildUrlWithParams,
  interpolateWithEnv,
  methodColorClass,
  parseQueryFromUrl,
  tryFormatJson,
} from '../utils/format';
import { KeyValueTable } from './KeyValueTable';

interface RequestBuilderProps {
  draft: RequestDraft;
  activeEnv: Environment | null;
  loading: boolean;
  dirty: boolean;
  isSaved: boolean;
  onChange: (updater: (prev: RequestDraft) => RequestDraft) => void;
  onSend: () => void;
  onSave: () => void;
  onOpenCodeModal: () => void;
}

type BuilderTab = 'params' | 'headers' | 'auth' | 'body' | 'settings';

export function RequestBuilder({
  draft,
  activeEnv,
  loading,
  dirty,
  isSaved,
  onChange,
  onSend,
  onSave,
  onOpenCodeModal,
}: RequestBuilderProps) {
  const [activeTab, setActiveTab] = useState<BuilderTab>('params');

  const resolvedUrlPreview =
    activeEnv && draft.url.includes('{{')
      ? interpolateWithEnv(draft.url, activeEnv)
      : null;

  const handleUrlChange = (newUrl: string) => {
    const parsedParams = parseQueryFromUrl(newUrl);
    onChange((prev) => ({
      ...prev,
      url: newUrl,
      params: newUrl.includes('?') ? parsedParams : prev.params,
    }));
  };

  const handleParamsChange = (newParams: KeyValuePair[]) => {
    onChange((prev) => ({
      ...prev,
      params: newParams,
      url: prev.url ? buildUrlWithParams(prev.url, newParams) : prev.url,
    }));
  };

  const updateAuth = (patch: Partial<AuthConfig>) => {
    onChange((prev) => ({ ...prev, auth: { ...prev.auth, ...patch } }));
  };

  const updateBody = (patch: Partial<BodyConfig>) => {
    onChange((prev) => ({ ...prev, body: { ...prev.body, ...patch } }));
  };

  const handleFormDataFile = (index: number, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      const next = draft.body.formdata.map((item, i) =>
        i === index
          ? {
              ...item,
              type: 'file' as const,
              file_name: file.name,
              file_content_base64: base64,
              content_type: file.type || 'application/octet-stream',
            }
          : item
      );
      updateBody({ formdata: next });
    };
    reader.readAsDataURL(file);
  };

  const enabledParamsCount = draft.params.filter((p) => p.enabled && p.key).length;
  const enabledHeadersCount = draft.headers.filter((h) => h.enabled && h.key).length;

  return (
    <section className="flex flex-col border-b border-zinc-800 bg-zinc-900/40">
      {/* URL Bar */}
      <div className="flex flex-wrap items-center gap-2 p-3">
        <div className="flex min-w-0 flex-1 items-center rounded-md border border-zinc-700 bg-zinc-950 focus-within:border-indigo-500">
          <select
            value={draft.method}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, method: e.target.value as HttpMethod }))
            }
            className={`h-9 rounded-l-md border-r border-zinc-800 bg-zinc-900 px-2.5 font-mono text-xs font-bold focus:outline-none ${methodColorClass(draft.method)}`}
            aria-label="HTTP Method"
          >
            {HTTP_METHODS.map((m) => (
              <option key={m} value={m} className="bg-zinc-900 text-zinc-100">
                {m}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={draft.url}
            onChange={(e) => handleUrlChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
                e.preventDefault();
                onSend();
              }
            }}
            placeholder="https://api.example.com/v1/resource or {{baseUrl}}/users"
            className="h-9 min-w-0 flex-1 bg-transparent px-3 font-mono text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none"
            aria-label="Request URL"
          />
        </div>

        <button
          type="button"
          onClick={onSend}
          disabled={loading || !draft.url.trim()}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-indigo-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          {loading ? 'Sending...' : 'Send'}
        </button>

        <button
          type="button"
          onClick={onSave}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-800 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
          title="Save request (Ctrl+S)"
        >
          <Save className="h-3.5 w-3.5" />
          {isSaved ? (dirty ? 'Save*' : 'Saved') : 'Save'}
        </button>

        <button
          type="button"
          onClick={onOpenCodeModal}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-800 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
          title="Generate cURL / JS / Python snippet"
        >
          <Code2 className="h-3.5 w-3.5" />
          Code
        </button>
      </div>

      {resolvedUrlPreview && resolvedUrlPreview !== draft.url && (
        <div className="mx-3 mb-2 rounded border border-zinc-800 bg-zinc-950/80 px-2.5 py-1 font-mono text-[11px] text-zinc-400">
          <span className="text-zinc-500">Resolved: </span>
          <span className="text-indigo-300">{resolvedUrlPreview}</span>
        </div>
      )}

      {/* Request Config Tabs */}
      <div className="flex items-center gap-1 border-b border-zinc-800 px-3">
        {(
          [
            ['params', `Params${enabledParamsCount ? ` (${enabledParamsCount})` : ''}`],
            ['headers', `Headers${enabledHeadersCount ? ` (${enabledHeadersCount})` : ''}`],
            ['auth', `Auth${draft.auth.type !== 'none' ? ` (${draft.auth.type})` : ''}`],
            ['body', `Body${draft.body.mode !== 'none' ? ` (${draft.body.mode})` : ''}`],
            ['settings', 'Settings'],
          ] as [BuilderTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              activeTab === key
                ? 'border-indigo-500 text-zinc-100'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="max-h-72 min-h-[210px] overflow-y-auto p-3">
        {activeTab === 'params' && (
          <KeyValueTable
            items={draft.params}
            onChange={handleParamsChange}
            keyPlaceholder="Query param"
            valuePlaceholder="Value"
            showDescription
          />
        )}

        {activeTab === 'headers' && (
          <KeyValueTable
            items={draft.headers}
            onChange={(headers) => onChange((prev) => ({ ...prev, headers }))}
            keyPlaceholder="Header name (e.g. X-Custom-Header)"
            valuePlaceholder="Header value"
            showDescription
          />
        )}

        {activeTab === 'auth' && (
          <div className="flex flex-col gap-3 text-xs">
            <div className="flex items-center gap-3">
              <label className="w-28 font-medium text-zinc-400">Auth Type</label>
              <select
                value={draft.auth.type}
                onChange={(e) =>
                  updateAuth({ type: e.target.value as AuthConfig['type'] })
                }
                className="rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
              >
                <option value="none">No Auth</option>
                <option value="bearer">Bearer Token</option>
                <option value="basic">Basic Auth</option>
                <option value="apikey">API Key</option>
              </select>
            </div>

            {draft.auth.type === 'bearer' && (
              <div className="flex items-center gap-3">
                <label className="w-28 font-medium text-zinc-400">Token</label>
                <input
                  type="text"
                  value={draft.auth.bearer_token}
                  onChange={(e) => updateAuth({ bearer_token: e.target.value })}
                  placeholder="Enter token or {{token}}"
                  className="max-w-md flex-1 rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}

            {draft.auth.type === 'basic' && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-3">
                  <label className="w-28 font-medium text-zinc-400">Username</label>
                  <input
                    type="text"
                    value={draft.auth.basic_username}
                    onChange={(e) => updateAuth({ basic_username: e.target.value })}
                    placeholder="Username"
                    className="max-w-md flex-1 rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <label className="w-28 font-medium text-zinc-400">Password</label>
                  <input
                    type="password"
                    value={draft.auth.basic_password}
                    onChange={(e) => updateAuth({ basic_password: e.target.value })}
                    placeholder="Password"
                    className="max-w-md flex-1 rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {draft.auth.type === 'apikey' && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-3">
                  <label className="w-28 font-medium text-zinc-400">Key</label>
                  <input
                    type="text"
                    value={draft.auth.apikey_key}
                    onChange={(e) => updateAuth({ apikey_key: e.target.value })}
                    placeholder="X-API-Key"
                    className="max-w-md flex-1 rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <label className="w-28 font-medium text-zinc-400">Value</label>
                  <input
                    type="text"
                    value={draft.auth.apikey_value}
                    onChange={(e) => updateAuth({ apikey_value: e.target.value })}
                    placeholder="API Key value or {{apiKey}}"
                    className="max-w-md flex-1 rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <label className="w-28 font-medium text-zinc-400">Add to</label>
                  <select
                    value={draft.auth.apikey_in}
                    onChange={(e) =>
                      updateAuth({ apikey_in: e.target.value as 'header' | 'query' })
                    }
                    className="rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="header">Header</option>
                    <option value="query">Query Params</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'body' && (
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 text-xs">
                {(
                  [
                    ['none', 'None'],
                    ['raw', 'Raw'],
                    ['urlencoded', 'x-www-form-urlencoded'],
                    ['formdata', 'form-data'],
                  ] as [BodyConfig['mode'], string][]
                ).map(([mode, label]) => (
                  <label key={mode} className="flex cursor-pointer items-center gap-1.5 text-zinc-300">
                    <input
                      type="radio"
                      name="body-mode"
                      checked={draft.body.mode === mode}
                      onChange={() => updateBody({ mode })}
                      className="accent-indigo-500"
                    />
                    {label}
                  </label>
                ))}
              </div>

              {draft.body.mode === 'raw' && (
                <div className="flex items-center gap-2">
                  <select
                    value={draft.body.raw_language}
                    onChange={(e) =>
                      updateBody({
                        raw_language: e.target.value as BodyConfig['raw_language'],
                      })
                    }
                    className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 focus:outline-none"
                  >
                    <option value="json">JSON</option>
                    <option value="text">Text</option>
                    <option value="xml">XML</option>
                    <option value="html">HTML</option>
                  </select>
                  {draft.body.raw_language === 'json' && (
                    <button
                      type="button"
                      onClick={() => updateBody({ raw: tryFormatJson(draft.body.raw) })}
                      className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-700"
                    >
                      <Sparkles className="h-3 w-3 text-indigo-400" />
                      Beautify
                    </button>
                  )}
                </div>
              )}
            </div>

            {draft.body.mode === 'none' && (
              <p className="py-6 text-center text-xs text-zinc-500">
                This request does not have a body.
              </p>
            )}

            {draft.body.mode === 'raw' && (
              <div className="h-44 overflow-hidden rounded-md border border-zinc-800">
                <Editor
                  height="100%"
                  language={draft.body.raw_language === 'text' ? 'plaintext' : draft.body.raw_language}
                  theme="vs-dark"
                  value={draft.body.raw}
                  onChange={(val) => updateBody({ raw: val ?? '' })}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 12,
                    lineNumbers: 'on',
                    scrollBeyondLastLine: false,
                    tabSize: 2,
                    automaticLayout: true,
                  }}
                />
              </div>
            )}

            {draft.body.mode === 'urlencoded' && (
              <KeyValueTable
                items={draft.body.urlencoded}
                onChange={(urlencoded) => updateBody({ urlencoded })}
                keyPlaceholder="Field key"
                valuePlaceholder="Field value"
              />
            )}

            {draft.body.mode === 'formdata' && (
              <div className="flex flex-col gap-2">
                <div className="overflow-x-auto rounded-md border border-zinc-800 bg-zinc-900/50">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-zinc-800 bg-zinc-900 text-zinc-400">
                        <th className="w-9 px-2 py-2 text-center">On</th>
                        <th className="px-3 py-2 font-medium">Key</th>
                        <th className="w-24 px-3 py-2 font-medium">Type</th>
                        <th className="px-3 py-2 font-medium">Value / File</th>
                        <th className="w-9 px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {draft.body.formdata.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-3 py-5 text-center text-xs text-zinc-500">
                            No form-data fields yet.
                          </td>
                        </tr>
                      ) : (
                        draft.body.formdata.map((item: FormDataItem, idx: number) => (
                          <tr key={idx} className="border-b border-zinc-800/70 last:border-b-0">
                            <td className="px-2 py-1.5 text-center">
                              <input
                                type="checkbox"
                                checked={item.enabled}
                                onChange={(e) => {
                                  const next = draft.body.formdata.map((it, i) =>
                                    i === idx ? { ...it, enabled: e.target.checked } : it
                                  );
                                  updateBody({ formdata: next });
                                }}
                                className="h-3.5 w-3.5 accent-indigo-500"
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="text"
                                value={item.key}
                                onChange={(e) => {
                                  const next = draft.body.formdata.map((it, i) =>
                                    i === idx ? { ...it, key: e.target.value } : it
                                  );
                                  updateBody({ formdata: next });
                                }}
                                placeholder="Field name"
                                className="w-full rounded bg-transparent px-1.5 py-1 font-mono text-xs text-zinc-100 focus:bg-zinc-950 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1">
                              <select
                                value={item.type}
                                onChange={(e) => {
                                  const next = draft.body.formdata.map((it, i) =>
                                    i === idx
                                      ? { ...it, type: e.target.value as 'text' | 'file' }
                                      : it
                                  );
                                  updateBody({ formdata: next });
                                }}
                                className="rounded border border-zinc-700 bg-zinc-950 px-1.5 py-1 text-xs text-zinc-200"
                              >
                                <option value="text">Text</option>
                                <option value="file">File</option>
                              </select>
                            </td>
                            <td className="px-2 py-1">
                              {item.type === 'file' ? (
                                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-700">
                                  <Upload className="h-3 w-3" />
                                  <span>{item.file_name || 'Choose file...'}</span>
                                  <input
                                    type="file"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) handleFormDataFile(idx, f);
                                    }}
                                  />
                                </label>
                              ) : (
                                <input
                                  type="text"
                                  value={item.value}
                                  onChange={(e) => {
                                    const next = draft.body.formdata.map((it, i) =>
                                      i === idx ? { ...it, value: e.target.value } : it
                                    );
                                    updateBody({ formdata: next });
                                  }}
                                  placeholder="Value"
                                  className="w-full rounded bg-transparent px-1.5 py-1 font-mono text-xs text-zinc-100 focus:bg-zinc-950 focus:outline-none"
                                />
                              )}
                            </td>
                            <td className="px-2 py-1 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  updateBody({
                                    formdata: draft.body.formdata.filter((_, i) => i !== idx),
                                  })
                                }
                                className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      updateBody({
                        formdata: [
                          ...draft.body.formdata,
                          { key: '', value: '', type: 'text', enabled: true },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Field
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="flex flex-col gap-3 text-xs">
            <div className="flex items-center gap-3">
              <label className="w-40 font-medium text-zinc-400">Request Timeout (sec)</label>
              <input
                type="number"
                min={0.5}
                max={60}
                step={0.5}
                value={draft.settings.timeout_seconds}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      timeout_seconds: Math.min(60, Math.max(0.5, Number(e.target.value) || 30)),
                    },
                  }))
                }
                className="w-24 rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
              <span className="text-zinc-500">(0.5s – 60s)</span>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
              <input
                type="checkbox"
                checked={draft.settings.follow_redirects}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, follow_redirects: e.target.checked },
                  }))
                }
                className="accent-indigo-500"
              />
              Follow HTTP redirects (each hop is SSRF-validated)
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
              <input
                type="checkbox"
                checked={draft.settings.verify_ssl}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, verify_ssl: e.target.checked },
                  }))
                }
                className="accent-indigo-500"
              />
              Verify TLS/SSL certificates
            </label>
          </div>
        )}
      </div>
    </section>
  );
}
