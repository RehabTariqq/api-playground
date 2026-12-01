import type {
  AuthConfig,
  BodyConfig,
  Collection,
  Environment,
  EnvironmentVariable,
  Folder,
  HistoryEntry,
  HttpMethod,
  KeyValuePair,
  ProxyExecuteResponse,
  RequestDraft,
  RequestSettings,
  SavedRequest,
} from '../types/api';

const RAW_API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
const API_BASE = RAW_API_URL
  ? `${RAW_API_URL.replace(/\/+$/, '')}/api`
  : '/api';

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { detail?: string };
      if (data?.detail) detail = data.detail;
    } catch {
      // ignore non-json error body
    }
    throw new Error(detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export const apiClient = {
  health: () => requestJson<{ status: string }>('/health'),

  // Collections
  listCollections: () => requestJson<Collection[]>('/collections'),
  createCollection: (name: string, description = '') =>
    requestJson<Collection>('/collections', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    }),
  updateCollection: (id: string, data: { name?: string; description?: string }) =>
    requestJson<Collection>(`/collections/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteCollection: (id: string) =>
    requestJson<void>(`/collections/${id}`, { method: 'DELETE' }),
  exportCollection: (id: string) =>
    requestJson<Record<string, unknown>>(`/collections/${id}/export`),
  importCollection: (payload: Record<string, unknown>) =>
    requestJson<Collection>('/collections/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Folders
  createFolder: (collection_id: string, name: string, parent_id: string | null = null) =>
    requestJson<Folder>('/folders', {
      method: 'POST',
      body: JSON.stringify({ collection_id, name, parent_id }),
    }),
  updateFolder: (id: string, data: { name?: string; parent_id?: string | null }) =>
    requestJson<Folder>(`/folders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteFolder: (id: string) =>
    requestJson<void>(`/folders/${id}`, { method: 'DELETE' }),

  // Saved Requests
  createRequest: (payload: {
    collection_id: string;
    folder_id: string | null;
    name: string;
    method: HttpMethod;
    url: string;
    params: KeyValuePair[];
    headers: KeyValuePair[];
    auth: AuthConfig;
    body: BodyConfig;
    settings: RequestSettings;
  }) =>
    requestJson<SavedRequest>('/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateRequest: (
    id: string,
    payload: Partial<{
      folder_id: string | null;
      name: string;
      method: HttpMethod;
      url: string;
      params: KeyValuePair[];
      headers: KeyValuePair[];
      auth: AuthConfig;
      body: BodyConfig;
      settings: RequestSettings;
    }>
  ) =>
    requestJson<SavedRequest>(`/requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteRequest: (id: string) =>
    requestJson<void>(`/requests/${id}`, { method: 'DELETE' }),

  // Environments
  listEnvironments: () => requestJson<Environment[]>('/environments'),
  createEnvironment: (data: {
    name: string;
    is_active?: boolean;
    variables?: EnvironmentVariable[];
  }) =>
    requestJson<Environment>('/environments', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateEnvironment: (
    id: string,
    data: {
      name?: string;
      is_active?: boolean;
      variables?: EnvironmentVariable[];
    }
  ) =>
    requestJson<Environment>(`/environments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  activateEnvironment: (id: string) =>
    requestJson<Environment>(`/environments/${id}/activate`, { method: 'POST' }),
  deleteEnvironment: (id: string) =>
    requestJson<void>(`/environments/${id}`, { method: 'DELETE' }),

  // History
  listHistory: (limit = 100) =>
    requestJson<HistoryEntry[]>(`/history?limit=${limit}`),
  deleteHistoryEntry: (id: string) =>
    requestJson<void>(`/history/${id}`, { method: 'DELETE' }),
  clearHistory: () => requestJson<void>('/history', { method: 'DELETE' }),

  // Proxy Execute
  executeProxy: (draft: RequestDraft, environmentId: string | null) =>
    requestJson<ProxyExecuteResponse>('/proxy/execute', {
      method: 'POST',
      body: JSON.stringify({
        method: draft.method,
        url: draft.url,
        params: draft.params,
        headers: draft.headers,
        auth: draft.auth,
        body: draft.body,
        settings: draft.settings,
        environment_id: environmentId,
        save_history: true,
      }),
    }),
};
