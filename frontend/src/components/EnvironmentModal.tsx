import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Plus, Trash2, X } from 'lucide-react';
import type { Environment, EnvironmentVariable } from '../types/api';

interface EnvironmentModalProps {
  open: boolean;
  environments: Environment[];
  onClose: () => void;
  onCreate: (name: string, variables: EnvironmentVariable[]) => Promise<Environment>;
  onUpdate: (
    id: string,
    patch: { name?: string; variables?: EnvironmentVariable[] }
  ) => Promise<void>;
  onActivate: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function EnvironmentModal({
  open,
  environments,
  onClose,
  onCreate,
  onUpdate,
  onActivate,
  onDelete,
}: EnvironmentModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editVars, setEditVars] = useState<EnvironmentVariable[]>([]);
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [newEnvName, setNewEnvName] = useState('');
  const [saving, setSaving] = useState(false);

  const selected = environments.find((e) => e.id === selectedId) ?? environments[0] ?? null;

  useEffect(() => {
    if (selected) {
      setSelectedId(selected.id);
      setEditName(selected.name);
      setEditVars(selected.variables.map((v) => ({ ...v })));
      setRevealed({});
    } else {
      setSelectedId(null);
      setEditName('');
      setEditVars([]);
    }
  }, [selected?.id, open]);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEnvName.trim()) return;
    const created = await onCreate(newEnvName.trim(), []);
    setNewEnvName('');
    setSelectedId(created.id);
  };

  const handleSave = async () => {
    if (!selected || !editName.trim()) return;
    setSaving(true);
    try {
      await onUpdate(selected.id, { name: editName.trim(), variables: editVars });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="flex h-[540px] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <h2 className="text-sm font-semibold text-zinc-100">Manage Environments</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1">
          {/* Left list */}
          <div className="flex w-60 shrink-0 flex-col border-r border-zinc-800 bg-zinc-950/60 p-3">
            <form onSubmit={handleCreate} className="mb-3 flex gap-1.5">
              <input
                type="text"
                value={newEnvName}
                onChange={(e) => setNewEnvName(e.target.value)}
                placeholder="New environment..."
                className="min-w-0 flex-1 rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded bg-indigo-600 px-2 py-1 text-xs font-medium text-white hover:bg-indigo-500"
                title="Create environment"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>

            <div className="flex-1 space-y-1 overflow-y-auto">
              {environments.length === 0 ? (
                <p className="py-4 text-center text-xs text-zinc-500">No environments yet.</p>
              ) : (
                environments.map((env) => (
                  <div
                    key={env.id}
                    className={`flex items-center justify-between rounded px-2.5 py-1.5 text-xs ${
                      selected?.id === env.id
                        ? 'bg-indigo-600/20 text-indigo-300'
                        : 'text-zinc-300 hover:bg-zinc-800/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(env.id)}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    >
                      {env.is_active && (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      )}
                      <span className="truncate">{env.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Delete environment "${env.name}"?`)) {
                          void onDelete(env.id);
                        }
                      }}
                      className="rounded p-0.5 text-zinc-500 hover:text-rose-400"
                      title="Delete environment"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right editor */}
          <div className="flex min-w-0 flex-1 flex-col p-4">
            {!selected ? (
              <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
                Create or select an environment to edit its variables.
              </div>
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs font-semibold text-zinc-100 focus:border-indigo-500 focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    {!selected.is_active && (
                      <button
                        type="button"
                        onClick={() => void onActivate(selected.id)}
                        className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                      >
                        Set Active
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleSave()}
                      disabled={saving}
                      className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : 'Save Variables'}
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto rounded-md border border-zinc-800 bg-zinc-950/40">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-zinc-800 bg-zinc-900 text-zinc-400">
                        <th className="w-9 px-2 py-2 text-center">On</th>
                        <th className="px-3 py-2 font-medium">Variable</th>
                        <th className="px-3 py-2 font-medium">Value</th>
                        <th className="w-20 px-2 py-2 text-center font-medium">Secret</th>
                        <th className="w-9 px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {editVars.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-3 py-6 text-center text-zinc-500">
                            No variables defined. Use {'{{variableName}}'} in URLs, headers, or body.
                          </td>
                        </tr>
                      ) : (
                        editVars.map((v, idx) => (
                          <tr key={idx} className="border-b border-zinc-800/70 last:border-b-0">
                            <td className="px-2 py-1.5 text-center">
                              <input
                                type="checkbox"
                                checked={v.enabled}
                                onChange={(e) =>
                                  setEditVars((prev) =>
                                    prev.map((it, i) =>
                                      i === idx ? { ...it, enabled: e.target.checked } : it
                                    )
                                  )
                                }
                                className="h-3.5 w-3.5 accent-indigo-500"
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="text"
                                value={v.key}
                                onChange={(e) =>
                                  setEditVars((prev) =>
                                    prev.map((it, i) =>
                                      i === idx ? { ...it, key: e.target.value } : it
                                    )
                                  )
                                }
                                placeholder="baseUrl"
                                className="w-full rounded bg-transparent px-1.5 py-1 font-mono text-xs text-zinc-100 focus:bg-zinc-950 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1">
                              <div className="flex items-center gap-1">
                                <input
                                  type={v.is_secret && !revealed[idx] ? 'password' : 'text'}
                                  value={v.value}
                                  onChange={(e) =>
                                    setEditVars((prev) =>
                                      prev.map((it, i) =>
                                        i === idx ? { ...it, value: e.target.value } : it
                                      )
                                    )
                                  }
                                  placeholder="https://api.example.com"
                                  className="w-full rounded bg-transparent px-1.5 py-1 font-mono text-xs text-zinc-100 focus:bg-zinc-950 focus:outline-none"
                                />
                                {v.is_secret && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealed((r) => ({ ...r, [idx]: !r[idx] }))
                                    }
                                    className="rounded p-1 text-zinc-400 hover:text-zinc-200"
                                  >
                                    {revealed[idx] ? (
                                      <EyeOff className="h-3.5 w-3.5" />
                                    ) : (
                                      <Eye className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <input
                                type="checkbox"
                                checked={v.is_secret}
                                onChange={(e) =>
                                  setEditVars((prev) =>
                                    prev.map((it, i) =>
                                      i === idx ? { ...it, is_secret: e.target.checked } : it
                                    )
                                  )
                                }
                                className="h-3.5 w-3.5 accent-indigo-500"
                              />
                            </td>
                            <td className="px-2 py-1 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditVars((prev) => prev.filter((_, i) => i !== idx))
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

                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditVars((prev) => [
                        ...prev,
                        { key: '', value: '', enabled: true, is_secret: false },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Variable
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
