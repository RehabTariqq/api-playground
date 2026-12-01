import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Collection } from '../types/api';

interface SaveRequestModalProps {
  open: boolean;
  defaultName: string;
  collections: Collection[];
  onClose: () => void;
  onSave: (data: {
    name: string;
    collectionId: string;
    folderId: string | null;
    newCollectionName?: string;
  }) => Promise<void>;
}

export function SaveRequestModal({
  open,
  defaultName,
  collections,
  onClose,
  onSave,
}: SaveRequestModalProps) {
  const [name, setName] = useState(defaultName);
  const [collectionId, setCollectionId] = useState<string>('');
  const [folderId, setFolderId] = useState<string>('');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(defaultName || 'New Request');
      setCollectionId(collections[0]?.id ?? '__new__');
      setFolderId('');
      setNewCollectionName('');
    }
  }, [open, defaultName, collections]);

  if (!open) return null;

  const selectedCol = collections.find((c) => c.id === collectionId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (collectionId === '__new__' && !newCollectionName.trim()) return;
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        collectionId,
        folderId: folderId || null,
        newCollectionName:
          collectionId === '__new__' ? newCollectionName.trim() : undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-lg border border-zinc-800 bg-zinc-900 p-4 shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-100">Save Request</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium text-zinc-400">Request Name</label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block font-medium text-zinc-400">Collection</label>
            <select
              value={collectionId}
              onChange={(e) => {
                setCollectionId(e.target.value);
                setFolderId('');
              }}
              className="w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100 focus:border-indigo-500 focus:outline-none"
            >
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="__new__">+ Create New Collection</option>
            </select>
          </div>

          {collectionId === '__new__' && (
            <div>
              <label className="mb-1 block font-medium text-zinc-400">
                New Collection Name
              </label>
              <input
                type="text"
                required
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="My API Collection"
                className="w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {selectedCol && selectedCol.folders.length > 0 && (
            <div>
              <label className="mb-1 block font-medium text-zinc-400">
                Folder (optional)
              </label>
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100 focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Collection Root</option>
                {selectedCol.folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}
