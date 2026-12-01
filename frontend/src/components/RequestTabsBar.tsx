import { Plus, X } from 'lucide-react';
import type { WorkspaceTab } from '../types/api';
import { methodColorClass } from '../utils/format';

interface RequestTabsBarProps {
  tabs: WorkspaceTab[];
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
}

export function RequestTabsBar({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onNewTab,
}: RequestTabsBarProps) {
  return (
    <div className="flex h-9 shrink-0 items-center overflow-x-auto border-b border-zinc-800 bg-zinc-950 px-2">
      <div className="flex items-center gap-1">
        {tabs.map((tab) => {
          const isActive = tab.tabId === activeTabId;
          return (
            <div
              key={tab.tabId}
              onClick={() => onSelectTab(tab.tabId)}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onSelectTab(tab.tabId);
              }}
              className={`group flex h-7 max-w-[200px] cursor-pointer items-center gap-2 rounded-t border px-2.5 text-xs transition-colors ${
                isActive
                  ? 'border-zinc-700 border-b-zinc-900 bg-zinc-900 text-zinc-100'
                  : 'border-transparent bg-transparent text-zinc-400 hover:bg-zinc-900/50 hover:text-zinc-200'
              }`}
            >
              <span className={`shrink-0 font-mono text-[10px] font-bold ${methodColorClass(tab.draft.method)}`}>
                {tab.draft.method}
              </span>
              <span className="truncate">{tab.draft.name || 'New Request'}</span>
              {tab.dirty && (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" title="Unsaved changes" />
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.tabId);
                }}
                className="ml-auto rounded p-0.5 text-zinc-500 opacity-70 hover:bg-zinc-800 hover:text-zinc-100 group-hover:opacity-100"
                title="Close tab"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={onNewTab}
        className="ml-1 rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
        title="New request tab"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
