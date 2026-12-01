export type HttpMethod =
  | 'GET'
  | 'POST'
  | 'PUT'
  | 'PATCH'
  | 'DELETE'
  | 'HEAD'
  | 'OPTIONS';

export interface KeyValuePair {
  key: string;
  value: string;
  enabled: boolean;
  description?: string;
}

export interface FormDataItem {
  key: string;
  value: string;
  type: 'text' | 'file';
  enabled: boolean;
  file_name?: string | null;
  file_content_base64?: string | null;
  content_type?: string | null;
}

export interface AuthConfig {
  type: 'none' | 'bearer' | 'basic' | 'apikey';
  bearer_token: string;
  basic_username: string;
  basic_password: string;
  apikey_key: string;
  apikey_value: string;
  apikey_in: 'header' | 'query';
}

export interface BodyConfig {
  mode: 'none' | 'raw' | 'urlencoded' | 'formdata';
  raw_language: 'json' | 'text' | 'xml' | 'html';
  raw: string;
  urlencoded: KeyValuePair[];
  formdata: FormDataItem[];
}

export interface RequestSettings {
  timeout_seconds: number;
  follow_redirects: boolean;
  verify_ssl: boolean;
}

export interface SavedRequest {
  id: string;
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
  created_at: string;
  updated_at: string;
}

export interface Folder {
  id: string;
  collection_id: string;
  parent_id: string | null;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface Collection {
  id: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
  folders: Folder[];
  requests: SavedRequest[];
}

export interface EnvironmentVariable {
  key: string;
  value: string;
  enabled: boolean;
  is_secret: boolean;
}

export interface Environment {
  id: string;
  name: string;
  is_active: boolean;
  variables: EnvironmentVariable[];
  created_at: string;
  updated_at: string;
}

export interface CookieItem {
  name: string;
  value: string;
  domain?: string | null;
  path?: string | null;
  expires?: string | null;
  http_only: boolean;
  secure: boolean;
}

export interface ProxyExecuteResponse {
  ok: boolean;
  status_code: number | null;
  status_text: string;
  headers: KeyValuePair[];
  cookies: CookieItem[];
  body: string;
  body_is_base64: boolean;
  content_type: string;
  size_bytes: number;
  duration_ms: number;
  resolved_url: string;
  redirects: string[];
  error: string | null;
  history_id: string | null;
}

export interface HistoryEntry {
  id: string;
  method: HttpMethod;
  url: string;
  resolved_url: string;
  status_code: number | null;
  status_text: string;
  duration_ms: number;
  size_bytes: number;
  error: string | null;
  request_snapshot: {
    method: HttpMethod;
    url: string;
    params?: KeyValuePair[];
    headers?: KeyValuePair[];
    auth?: AuthConfig;
    body?: BodyConfig;
    settings?: RequestSettings;
  };
  response_snapshot: ProxyExecuteResponse;
  executed_at: string;
}

export interface RequestDraft {
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValuePair[];
  headers: KeyValuePair[];
  auth: AuthConfig;
  body: BodyConfig;
  settings: RequestSettings;
}

export interface WorkspaceTab {
  tabId: string;
  savedRequestId: string | null;
  collectionId: string | null;
  folderId: string | null;
  dirty: boolean;
  loading: boolean;
  draft: RequestDraft;
  response: ProxyExecuteResponse | null;
}
