import { Plus, Trash2 } from 'lucide-react';
import type { KeyValuePair } from '../types/api';

interface KeyValueTableProps {
  items: KeyValuePair[];
  onChange: (items: KeyValuePair[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  showDescription?: boolean;
  readOnly?: boolean;
}

export function KeyValueTable({
  items,
  onChange,
  keyPlaceholder = 'Key',
  valuePlaceholder = 'Value',
  showDescription = false,
  readOnly = false,
}: KeyValueTableProps) {
  const handleUpdate = (index: number, patch: Partial<KeyValuePair>) => {
    const next = items.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  const handleDelete = (index: number) => {
    onChange(items.filter((_, i) => i !== index));
  };

  const handleAdd = () => {
    onChange([...items, { key: '', value: '', enabled: true, description: '' }]);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto rounded-md border border-zinc-800 bg-zinc-900/50">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-800 bg-zinc-900 text-zinc-400">
              {!readOnly && <th className="w-9 px-2 py-2 text-center">On</th>}
              <th className="px-3 py-2 font-medium">Key</th>
              <th className="px-3 py-2 font-medium">Value</th>
              {showDescription && <th className="px-3 py-2 font-medium">Description</th>}
              {!readOnly && <th className="w-9 px-2 py-2" />}
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={readOnly ? 2 : showDescription ? 5 : 4}
                  className="px-3 py-5 text-center text-xs text-zinc-500"
                >
                  No entries yet.
                </td>
              </tr>
            ) : (
              items.map((item, index) => (
                <tr
                  key={index}
                  className="border-b border-zinc-800/70 last:border-b-0 hover:bg-zinc-800/30"
                >
                  {!readOnly && (
                    <td className="px-2 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) => handleUpdate(index, { enabled: e.target.checked })}
                        className="h-3.5 w-3.5 cursor-pointer accent-indigo-500"
                        aria-label={`Enable row ${index + 1}`}
                      />
                    </td>
                  )}
                  <td className="px-2 py-1">
                    {readOnly ? (
                      <span className="font-mono text-zinc-200">{item.key}</span>
                    ) : (
                      <input
                        type="text"
                        value={item.key}
                        onChange={(e) => handleUpdate(index, { key: e.target.value })}
                        placeholder={keyPlaceholder}
                        className="w-full rounded bg-transparent px-1.5 py-1 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:bg-zinc-950 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    )}
                  </td>
                  <td className="px-2 py-1">
                    {readOnly ? (
                      <span className="break-all font-mono text-zinc-300">{item.value}</span>
                    ) : (
                      <input
                        type="text"
                        value={item.value}
                        onChange={(e) => handleUpdate(index, { value: e.target.value })}
                        placeholder={valuePlaceholder}
                        className="w-full rounded bg-transparent px-1.5 py-1 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:bg-zinc-950 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    )}
                  </td>
                  {showDescription && (
                    <td className="px-2 py-1">
                      <input
                        type="text"
                        value={item.description ?? ''}
                        onChange={(e) => handleUpdate(index, { description: e.target.value })}
                        placeholder="Description"
                        className="w-full rounded bg-transparent px-1.5 py-1 text-xs text-zinc-300 placeholder-zinc-600 focus:bg-zinc-950 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </td>
                  )}
                  {!readOnly && (
                    <td className="px-2 py-1 text-center">
                      <button
                        type="button"
                        onClick={() => handleDelete(index)}
                        className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                        title="Remove row"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {!readOnly && (
        <div>
          <button
            type="button"
            onClick={handleAdd}
            className="inline-flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Row
          </button>
        </div>
      )}
    </div>
  );
}
