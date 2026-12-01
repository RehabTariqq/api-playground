import { useState } from 'react';
import Editor from '@monaco-editor/react';
import { Check, Copy, X } from 'lucide-react';
import type { Environment, RequestDraft } from '../types/api';
import { type CodeLanguage, generateCodeSnippet } from '../utils/codegen';

interface CodeSnippetModalProps {
  open: boolean;
  draft: RequestDraft;
  activeEnv: Environment | null;
  onClose: () => void;
}

export function CodeSnippetModal({
  open,
  draft,
  activeEnv,
  onClose,
}: CodeSnippetModalProps) {
  const [lang, setLang] = useState<CodeLanguage>('curl');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const code = generateCodeSnippet(lang, draft, activeEnv);
  const monacoLang =
    lang === 'curl' ? 'shell' : lang === 'javascript' ? 'javascript' : 'python';

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="flex h-[460px] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <h2 className="text-sm font-semibold text-zinc-100">Code Snippet</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2">
          <div className="flex gap-1.5 text-xs">
            {(
              [
                ['curl', 'cURL'],
                ['javascript', 'JavaScript (fetch)'],
                ['python', 'Python (httpx)'],
              ] as [CodeLanguage, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLang(key)}
                className={`rounded px-2.5 py-1 font-medium ${
                  lang === key
                    ? 'bg-indigo-600 text-white'
                    : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-700"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        <div className="min-h-0 flex-1">
          <Editor
            height="100%"
            language={monacoLang}
            theme="vs-dark"
            value={code}
            options={{
              readOnly: true,
              minimap: { enabled: false },
              fontSize: 12,
              wordWrap: 'on',
              scrollBeyondLastLine: false,
              automaticLayout: true,
            }}
          />
        </div>
      </div>
    </div>
  );
}
