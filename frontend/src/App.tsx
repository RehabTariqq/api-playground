import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from './api/client';
import { CodeSnippetModal } from './components/CodeSnippetModal';
import { EnvironmentModal } from './components/EnvironmentModal';
import { RequestBuilder } from './components/RequestBuilder';
import { RequestTabsBar } from './components/RequestTabsBar';
import { ResponseViewer } from './components/ResponseViewer';
import { SaveRequestModal } from './components/SaveRequestModal';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import type {
  Collection,
  Environment,
  EnvironmentVariable,
  HistoryEntry,
  RequestDraft,
  SavedRequest,
  WorkspaceTab,
} from './types/api';
import { createEmptyDraft } from './utils/format';

function makeNewTab(partial?: Partial<WorkspaceTab>): WorkspaceTab {
  return {
    tabId: crypto.randomUUID(),
    savedRequestId: null,
    collectionId: null,
    folderId: null,
    dirty: false,
    loading: false,
    draft: createEmptyDraft(),
    response: null,
    ...partial,
  };
}

export function App() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [environments, setEnvironments] = useState<Environment[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [backendHealthy, setBackendHealthy] = useState<boolean | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);

  const [tabs, setTabs] = useState<WorkspaceTab[]>(() => [makeNewTab()]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].tabId);

  const [envModalOpen, setEnvModalOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [codeModalOpen, setCodeModalOpen] = useState(false);

  const showError = useCallback((err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    setToastError(msg);
    setTimeout(() => setToastError((cur) => (cur === msg ? null : cur)), 5000);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      await apiClient.health();
      setBackendHealthy(true);
      const [cols, envs, hist] = await Promise.all([
        apiClient.listCollections(),
        apiClient.listEnvironments(),
        apiClient.listHistory(),
      ]);
      setCollections(cols);
      setEnvironments(envs);
      setHistory(hist);
    } catch (err) {
      setBackendHealthy(false);
      showError(err);
    }
  }, [showError]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const activeTab = useMemo(
    () => tabs.find((t) => t.tabId === activeTabId) ?? tabs[0],
    [tabs, activeTabId]
  );

  const activeEnv = useMemo(
    () => environments.find((e) => e.is_active) ?? null,
    [environments]
  );

  const updateTab = useCallback(
    (tabId: string, updater: (prev: WorkspaceTab) => WorkspaceTab) => {
      setTabs((prev) => prev.map((t) => (t.tabId === tabId ? updater(t) : t)));
    },
    []
  );

  const handleDraftChange = useCallback(
    (updater: (prev: RequestDraft) => RequestDraft) => {
      updateTab(activeTab.tabId, (tab) => ({
        ...tab,
        dirty: true,
        draft: updater(tab.draft),
      }));
    },
    [activeTab.tabId, updateTab]
  );

  const handleSend = useCallback(async () => {
    if (!activeTab.draft.url.trim() || activeTab.loading) return;
    const targetTabId = activeTab.tabId;
    const draftSnapshot = activeTab.draft;
    updateTab(targetTabId, (t) => ({ ...t, loading: true }));
    try {
      const res = await apiClient.executeProxy(draftSnapshot, activeEnv?.id ?? null);
      updateTab(targetTabId, (t) => ({ ...t, loading: false, response: res }));
      const hist = await apiClient.listHistory();
      setHistory(hist);
    } catch (err) {
      updateTab(targetTabId, (t) => ({ ...t, loading: false }));
      showError(err);
    }
  }, [activeTab.tabId, activeTab.draft, activeTab.loading, activeEnv?.id, updateTab, showError]);

  const handleSave = useCallback(async () => {
    if (!activeTab.savedRequestId) {
      setSaveModalOpen(true);
      return;
    }
    try {
      const updated = await apiClient.updateRequest(activeTab.savedRequestId, {
        name: activeTab.draft.name,
        method: activeTab.draft.method,
        url: activeTab.draft.url,
        params: activeTab.draft.params,
        headers: activeTab.draft.headers,
        auth: activeTab.draft.auth,
        body: activeTab.draft.body,
        settings: activeTab.draft.settings,
      });
      updateTab(activeTab.tabId, (t) => ({ ...t, dirty: false }));
      const cols = await apiClient.listCollections();
      setCollections(cols);
      void updated;
    } catch (err) {
      showError(err);
    }
  }, [activeTab, updateTab, showError]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleSend();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, handleSend]);

  const handleSaveModalSubmit = async (data: {
    name: string;
    collectionId: string;
    folderId: string | null;
    newCollectionName?: string;
  }) => {
    try {
      let targetCollectionId = data.collectionId;
      if (data.newCollectionName) {
        const createdCol = await apiClient.createCollection(data.newCollectionName);
        targetCollectionId = createdCol.id;
      }
      const saved = await apiClient.createRequest({
        collection_id: targetCollectionId,
        folder_id: data.folderId,
        name: data.name,
        method: activeTab.draft.method,
        url: activeTab.draft.url,
        params: activeTab.draft.params,
        headers: activeTab.draft.headers,
        auth: activeTab.draft.auth,
        body: activeTab.draft.body,
        settings: activeTab.draft.settings,
      });
      updateTab(activeTab.tabId, (t) => ({
        ...t,
        savedRequestId: saved.id,
        collectionId: saved.collection_id,
        folderId: saved.folder_id,
        dirty: false,
        draft: { ...t.draft, name: saved.name },
      }));
      setCollections(await apiClient.listCollections());
    } catch (err) {
      showError(err);
    }
  };

  const handleOpenSavedRequest = (req: SavedRequest) => {
    const existing = tabs.find((t) => t.savedRequestId === req.id);
    if (existing) {
      setActiveTabId(existing.tabId);
      return;
    }
    const base = createEmptyDraft();
    const newTab = makeNewTab({
      savedRequestId: req.id,
      collectionId: req.collection_id,
      folderId: req.folder_id,
      dirty: false,
      draft: {
        name: req.name,
        method: req.method,
        url: req.url,
        params: req.params ?? [],
        headers: req.headers ?? [],
        auth: { ...base.auth, ...(req.auth ?? {}) },
        body: { ...base.body, ...(req.body ?? {}) },
        settings: { ...base.settings, ...(req.settings ?? {}) },
      },
    });
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.tabId);
  };

  const handleOpenHistoryEntry = (entry: HistoryEntry) => {
    const base = createEmptyDraft();
    const snap = entry.request_snapshot;
    const newTab = makeNewTab({
      dirty: false,
      draft: {
        name: `${entry.method} ${entry.url}`.slice(0, 48),
        method: snap.method ?? entry.method,
        url: snap.url ?? entry.url,
        params: snap.params ?? [],
        headers: snap.headers ?? [],
        auth: { ...base.auth, ...(snap.auth ?? {}) },
        body: { ...base.body, ...(snap.body ?? {}) },
        settings: { ...base.settings, ...(snap.settings ?? {}) },
      },
      response: entry.response_snapshot ?? null,
    });
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.tabId);
  };

  const handleCloseTab = (tabId: string) => {
    if (tabs.length === 1) {
      const fresh = makeNewTab();
      setTabs([fresh]);
      setActiveTabId(fresh.tabId);
      return;
    }
    const idx = tabs.findIndex((t) => t.tabId === tabId);
    const next = tabs.filter((t) => t.tabId !== tabId);
    setTabs(next);
    if (activeTabId === tabId) {
      const fallback = next[Math.max(0, idx - 1)] ?? next[0];
      setActiveTabId(fallback.tabId);
    }
  };

  const handleNewTab = () => {
    const fresh = makeNewTab();
    setTabs((prev) => [...prev, fresh]);
    setActiveTabId(fresh.tabId);
  };

  const handleSelectEnvironment = async (envId: string | null) => {
    try {
      if (envId) {
        await apiClient.activateEnvironment(envId);
      } else if (activeEnv) {
        await apiClient.updateEnvironment(activeEnv.id, { is_active: false });
      }
      setEnvironments(await apiClient.listEnvironments());
    } catch (err) {
      showError(err);
    }
  };

  const handleImportCollection = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      await apiClient.importCollection(parsed);
      setCollections(await apiClient.listCollections());
    } catch (err) {
      showError(err);
    }
  };

  const handleExportCollection = async (id: string, name: string) => {
    try {
      const data = await apiClient.exportCollection(id);
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${name.replace(/[^a-z0-9_-]+/gi, '_')}.postman_collection.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showError(err);
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100">
      <TopBar
        environments={environments}
        activeEnvId={activeEnv?.id ?? null}
        onSelectEnvironment={(id) => void handleSelectEnvironment(id)}
        onOpenEnvModal={() => setEnvModalOpen(true)}
        onImportCollectionFile={(file) => void handleImportCollection(file)}
        backendHealthy={backendHealthy}
      />

      {toastError && (
        <div className="flex items-center justify-between border-b border-rose-500/30 bg-rose-500/15 px-4 py-1.5 text-xs text-rose-300">
          <span>{toastError}</span>
          <button
            type="button"
            onClick={() => setToastError(null)}
            className="text-rose-200 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <Sidebar
          collections={collections}
          history={history}
          onOpenSavedRequest={handleOpenSavedRequest}
          onOpenHistoryEntry={handleOpenHistoryEntry}
          onCreateCollection={async (name) => {
            try {
              await apiClient.createCollection(name);
              setCollections(await apiClient.listCollections());
            } catch (err) {
              showError(err);
            }
          }}
          onRenameCollection={async (id, name) => {
            try {
              await apiClient.updateCollection(id, { name });
              setCollections(await apiClient.listCollections());
            } catch (err) {
              showError(err);
            }
          }}
          onDeleteCollection={async (id) => {
            try {
              await apiClient.deleteCollection(id);
              setCollections(await apiClient.listCollections());
            } catch (err) {
              showError(err);
            }
          }}
          onExportCollection={handleExportCollection}
          onCreateFolder={async (colId, name, parentId = null) => {
            try {
              await apiClient.createFolder(colId, name, parentId);
              setCollections(await apiClient.listCollections());
            } catch (err) {
              showError(err);
            }
          }}
          onRenameFolder={async (id, name) => {
            try {
              await apiClient.updateFolder(id, { name });
              setCollections(await apiClient.listCollections());
            } catch (err) {
              showError(err);
            }
          }}
          onDeleteFolder={async (id) => {
            try {
              await apiClient.deleteFolder(id);
              setCollections(await apiClient.listCollections());
            } catch (err) {
              showError(err);
            }
          }}
          onDeleteRequest={async (id) => {
            try {
              await apiClient.deleteRequest(id);
              setCollections(await apiClient.listCollections());
              setTabs((prev) =>
                prev.map((t) =>
                  t.savedRequestId === id ? { ...t, savedRequestId: null, dirty: true } : t
                )
              );
            } catch (err) {
              showError(err);
            }
          }}
          onClearHistory={async () => {
            try {
              await apiClient.clearHistory();
              setHistory([]);
            } catch (err) {
              showError(err);
            }
          }}
          onDeleteHistoryEntry={async (id) => {
            try {
              await apiClient.deleteHistoryEntry(id);
              setHistory((prev) => prev.filter((h) => h.id !== id));
            } catch (err) {
              showError(err);
            }
          }}
        />

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <RequestTabsBar
            tabs={tabs}
            activeTabId={activeTab.tabId}
            onSelectTab={setActiveTabId}
            onCloseTab={handleCloseTab}
            onNewTab={handleNewTab}
          />

          <RequestBuilder
            draft={activeTab.draft}
            activeEnv={activeEnv}
            loading={activeTab.loading}
            dirty={activeTab.dirty}
            isSaved={Boolean(activeTab.savedRequestId)}
            onChange={handleDraftChange}
            onSend={() => void handleSend()}
            onSave={() => void handleSave()}
            onOpenCodeModal={() => setCodeModalOpen(true)}
          />

          <ResponseViewer response={activeTab.response} loading={activeTab.loading} />
        </main>
      </div>

      <EnvironmentModal
        open={envModalOpen}
        environments={environments}
        onClose={() => setEnvModalOpen(false)}
        onCreate={async (name, variables: EnvironmentVariable[]) => {
          const created = await apiClient.createEnvironment({ name, variables });
          setEnvironments(await apiClient.listEnvironments());
          return created;
        }}
        onUpdate={async (id, patch) => {
          try {
            await apiClient.updateEnvironment(id, patch);
            setEnvironments(await apiClient.listEnvironments());
          } catch (err) {
            showError(err);
          }
        }}
        onActivate={async (id) => {
          try {
            await apiClient.activateEnvironment(id);
            setEnvironments(await apiClient.listEnvironments());
          } catch (err) {
            showError(err);
          }
        }}
        onDelete={async (id) => {
          try {
            await apiClient.deleteEnvironment(id);
            setEnvironments(await apiClient.listEnvironments());
          } catch (err) {
            showError(err);
          }
        }}
      />

      <SaveRequestModal
        open={saveModalOpen}
        defaultName={activeTab.draft.name}
        collections={collections}
        onClose={() => setSaveModalOpen(false)}
        onSave={handleSaveModalSubmit}
      />

      <CodeSnippetModal
        open={codeModalOpen}
        draft={activeTab.draft}
        activeEnv={activeEnv}
        onClose={() => setCodeModalOpen(false)}
      />
    </div>
  );
}

export default App;
