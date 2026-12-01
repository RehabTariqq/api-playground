import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Folder as FolderIcon,
  FolderPlus,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { Collection, Folder, HistoryEntry, SavedRequest } from '../types/api';
import { formatDuration, methodColorClass, statusColorClass } from '../utils/format';

interface SidebarProps {
  collections: Collection[];
  history: HistoryEntry[];
  onOpenSavedRequest: (req: SavedRequest) => void;
  onOpenHistoryEntry: (entry: HistoryEntry) => void;
  onCreateCollection: (name: string) => Promise<void>;
  onRenameCollection: (id: string, name: string) => Promise<void>;
  onDeleteCollection: (id: string) => Promise<void>;
  onExportCollection: (id: string, name: string) => Promise<void>;
  onCreateFolder: (collectionId: string, name: string, parentId?: string | null) => Promise<void>;
  onRenameFolder: (id: string, name: string) => Promise<void>;
  onDeleteFolder: (id: string) => Promise<void>;
  onDeleteRequest: (id: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
  onDeleteHistoryEntry: (id: string) => Promise<void>;
}

export function Sidebar({
  collections,
  history,
  onOpenSavedRequest,
  onOpenHistoryEntry,
  onCreateCollection,
  onRenameCollection,
  onDeleteCollection,
  onExportCollection,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onDeleteRequest,
  onClearHistory,
  onDeleteHistoryEntry,
}: SidebarProps) {
  const [activeSection, setActiveSection] = useState<'collections' | 'history'>('collections');
  const [search, setSearch] = useState('');
  const [expandedCols, setExpandedCols] = useState<Record<string, boolean>>({});
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [creatingCol, setCreatingCol] = useState(false);
  const [newColName, setNewColName] = useState('');

  const query = search.trim().toLowerCase();

  const toggleCol = (id: string) =>
    setExpandedCols((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  const toggleFolder = (id: string) =>
    setExpandedFolders((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));

  const handleCreateColSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    await onCreateCollection(newColName.trim());
    setNewColName('');
    setCreatingCol(false);
  };

  const renderFolderTree = (
    col: Collection,
    parentId: string | null,
    depth: number
  ) => {
    const folders = col.folders.filter((f: Folder) => (f.parent_id ?? null) === parentId);
    const requests = col.requests.filter(
      (r: SavedRequest) =>
        (r.folder_id ?? null) === parentId &&
        (!query ||
          r.name.toLowerCase().includes(query) ||
          r.url.toLowerCase().includes(query) ||
          r.method.toLowerCase().includes(query))
    );

    return (
      <>
        {folders.map((folder) => {
          const isOpen = expandedFolders[folder.id] ?? true;
          return (
            <div key={folder.id}>
              <div
                className="group flex items-center justify-between rounded px-1.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800/70"
                style={{ paddingLeft: `${depth * 12 + 6}px` }}
              >
                <button
                  type="button"
                  onClick={() => toggleFolder(folder.id)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  {isOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  )}
                  <FolderIcon className="h-3.5 w-3.5 shrink-0 text-amber-400/80" />
                  <span className="truncate font-medium">{folder.name}</span>
                </button>
                <div className="hidden items-center gap-0.5 group-hover:flex">
                  <button
                    type="button"
                    onClick={() => {
                      const name = window.prompt('Subfolder name:');
                      if (name?.trim()) void onCreateFolder(col.id, name.trim(), folder.id);
                    }}
                    className="rounded p-0.5 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-100"
                    title="New subfolder"
                  >
                    <FolderPlus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const name = window.prompt('Rename folder:', folder.name);
                      if (name?.trim()) void onRenameFolder(folder.id, name.trim());
                    }}
                    className="rounded p-0.5 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-100"
                    title="Rename folder"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete folder "${folder.name}"?`)) {
                        void onDeleteFolder(folder.id);
                      }
                    }}
                    className="rounded p-0.5 text-zinc-400 hover:bg-zinc-700 hover:text-rose-400"
                    title="Delete folder"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
              {isOpen && renderFolderTree(col, folder.id, depth + 1)}
            </div>
          );
        })}

        {requests.map((req) => (
          <div
            key={req.id}
            className="group flex items-center justify-between rounded px-1.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800/70"
            style={{ paddingLeft: `${depth * 12 + 18}px` }}
          >
            <button
              type="button"
              onClick={() => onOpenSavedRequest(req)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <span
                className={`w-10 shrink-0 font-mono text-[10px] font-bold ${methodColorClass(req.method)}`}
              >
                {req.method}
              </span>
              <span className="truncate">{req.name}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Delete request "${req.name}"?`)) {
                  void onDeleteRequest(req.id);
                }
              }}
              className="hidden rounded p-0.5 text-zinc-500 hover:bg-zinc-700 hover:text-rose-400 group-hover:block"
              title="Delete request"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ))}
      </>
    );
  };

  const filteredHistory = history.filter(
    (h) =>
      !query ||
      h.url.toLowerCase().includes(query) ||
      h.method.toLowerCase().includes(query) ||
      String(h.status_code ?? '').includes(query)
  );

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r border-zinc-800 bg-zinc-900/60">
      <div className="flex border-b border-zinc-800">
        <button
          type="button"
          onClick={() => setActiveSection('collections')}
          className={`flex-1 py-2 text-xs font-medium transition-colors ${
            activeSection === 'collections'
              ? 'border-b-2 border-indigo-500 text-zinc-100'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Collections ({collections.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('history')}
          className={`flex-1 py-2 text-xs font-medium transition-colors ${
            activeSection === 'history'
              ? 'border-b-2 border-indigo-500 text-zinc-100'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          History ({history.length})
        </button>
      </div>

      <div className="border-b border-zinc-800 p-2">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              activeSection === 'collections' ? 'Filter requests...' : 'Filter history...'
            }
            className="w-full rounded-md border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-2.5 text-xs text-zinc-200 placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {activeSection === 'collections' ? (
        <div className="flex flex-1 flex-col overflow-y-auto p-2">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Saved Collections
            </span>
            <button
              type="button"
              onClick={() => setCreatingCol((v) => !v)}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-indigo-400 hover:bg-indigo-500/10"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
          </div>

          {creatingCol && (
            <form onSubmit={handleCreateColSubmit} className="mb-2 flex gap-1 px-1">
              <input
                type="text"
                autoFocus
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="Collection name..."
                className="min-w-0 flex-1 rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded bg-indigo-600 px-2 py-1 text-xs font-medium text-white hover:bg-indigo-500"
              >
                Add
              </button>
            </form>
          )}

          {collections.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-zinc-500">
              No collections yet. Create one or import a Postman v2.1 JSON file.
            </p>
          ) : (
            <div className="space-y-1">
              {collections.map((col) => {
                const isOpen = expandedCols[col.id] ?? true;
                return (
                  <div key={col.id} className="rounded-md">
                    <div className="group flex items-center justify-between rounded px-1.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800/70">
                      <button
                        type="button"
                        onClick={() => toggleCol(col.id)}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                      >
                        {isOpen ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                        )}
                        <span className="truncate">{col.name}</span>
                      </button>
                      <div className="hidden items-center gap-0.5 group-hover:flex">
                        <button
                          type="button"
                          onClick={() => {
                            const name = window.prompt('New folder name:');
                            if (name?.trim()) void onCreateFolder(col.id, name.trim(), null);
                          }}
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-100"
                          title="New folder"
                        >
                          <FolderPlus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onExportCollection(col.id, col.name)}
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-100"
                          title="Export Postman v2.1 JSON"
                        >
                          <Download className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const name = window.prompt('Rename collection:', col.name);
                            if (name?.trim()) void onRenameCollection(col.id, name.trim());
                          }}
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-100"
                          title="Rename collection"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete collection "${col.name}" and all its requests?`)) {
                              void onDeleteCollection(col.id);
                            }
                          }}
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-700 hover:text-rose-400"
                          title="Delete collection"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    {isOpen && (
                      <div className="mt-0.5 space-y-0.5">
                        {renderFolderTree(col, null, 1)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-y-auto p-2">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Recent Executions
            </span>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Clear all request history?')) {
                    void onClearHistory();
                  }
                }}
                className="text-[11px] text-rose-400 hover:underline"
              >
                Clear All
              </button>
            )}
          </div>
          {filteredHistory.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-zinc-500">
              No request history yet.
            </p>
          ) : (
            <div className="space-y-1">
              {filteredHistory.map((entry) => (
                <div
                  key={entry.id}
                  className="group flex items-start justify-between gap-1 rounded-md border border-transparent px-2 py-1.5 hover:border-zinc-800 hover:bg-zinc-800/50"
                >
                  <button
                    type="button"
                    onClick={() => onOpenHistoryEntry(entry)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-mono text-[10px] font-bold ${methodColorClass(entry.method)}`}
                      >
                        {entry.method}
                      </span>
                      {entry.status_code !== null ? (
                        <span
                          className={`rounded border px-1 text-[10px] font-medium ${statusColorClass(entry.status_code)}`}
                        >
                          {entry.status_code}
                        </span>
                      ) : (
                        <span className="rounded border border-rose-500/30 bg-rose-500/15 px-1 text-[10px] text-rose-400">
                          ERR
                        </span>
                      )}
                      <span className="ml-auto flex items-center gap-0.5 text-[10px] text-zinc-500">
                        <Clock className="h-2.5 w-2.5" />
                        {formatDuration(entry.duration_ms)}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[11px] text-zinc-300">
                      {entry.url}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteHistoryEntry(entry.id)}
                    className="hidden rounded p-1 text-zinc-500 hover:bg-zinc-700 hover:text-rose-400 group-hover:block"
                    title="Delete entry"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
