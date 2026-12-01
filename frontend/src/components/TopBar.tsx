import { useRef } from 'react';
import { Globe, Layers, ShieldCheck, Upload } from 'lucide-react';
import type { Environment } from '../types/api';

interface TopBarProps {
  environments: Environment[];
  activeEnvId: string | null;
  onSelectEnvironment: (envId: string | null) => void;
  onOpenEnvModal: () => void;
  onImportCollectionFile: (file: File) => void;
  backendHealthy: boolean | null;
}

export function TopBar({
  environments,
  activeEnvId,
  onSelectEnvironment,
  onOpenEnvModal,
  onImportCollectionFile,
  backendHealthy,
}: TopBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-4">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-indigo-600 text-xs font-bold text-white shadow-sm">
            AP
          </div>
          <span className="text-sm font-semibold tracking-tight text-zinc-100">
            API Playground
          </span>
        </div>
        <span
          className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400"
          title="Outbound requests are validated against SSRF and DNS rebinding"
        >
          <ShieldCheck className="h-3 w-3" />
          SSRF Protected
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onImportCollectionFile(file);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700/80 bg-zinc-800/80 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700/80"
          title="Import Postman Collection v2.1 JSON"
        >
          <Upload className="h-3.5 w-3.5" />
          Import
        </button>

        <div className="flex items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-950/70 px-2 py-1">
          <Globe className="h-3.5 w-3.5 text-zinc-400" />
          <select
            value={activeEnvId ?? ''}
            onChange={(e) => onSelectEnvironment(e.target.value || null)}
            className="bg-transparent text-xs text-zinc-200 focus:outline-none"
            aria-label="Active environment"
          >
            <option value="" className="bg-zinc-900">
              No Environment
            </option>
            {environments.map((env) => (
              <option key={env.id} value={env.id} className="bg-zinc-900">
                {env.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onOpenEnvModal}
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700/80 bg-zinc-800/80 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700/80"
        >
          <Layers className="h-3.5 w-3.5" />
          Environments
        </button>

        <div
          className="flex items-center gap-1.5 pl-1 text-[11px] text-zinc-400"
          title={
            backendHealthy === true
              ? 'Backend connected'
              : backendHealthy === false
                ? 'Backend unreachable'
                : 'Checking backend...'
          }
        >
          <span
            className={`h-2 w-2 rounded-full ${
              backendHealthy === true
                ? 'bg-emerald-400'
                : backendHealthy === false
                  ? 'bg-rose-500'
                  : 'bg-amber-400'
            }`}
          />
          <span className="hidden sm:inline">
            {backendHealthy === true ? 'API Ready' : backendHealthy === false ? 'Offline' : '...'}
          </span>
        </div>
      </div>
    </header>
  );
}
