# API Playground

A full-featured, Postman-like API testing workspace built with **React 19, TypeScript, Vite, Tailwind CSS, Monaco Editor**, and a **FastAPI + HTTPX + SQLAlchemy + SQLite** backend featuring **SSRF and DNS rebinding protection**...

## Purpose

API Playground is a simple tool for testing APIs without needing to write code. It lets users send different types of HTTP requests, view responses, manage saved requests, and organize their API testing in one place.

It is designed to make API testing easier, faster, and more organized for developers.

## Features

- **Request Builder**:
  - HTTP methods: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`
  - Bi-directional URL & Query Params table synchronization
  - Headers editor with enable/disable toggles
  - Authentication: Bearer Token, Basic Auth, and API Key (Header or Query Param)
  - Request Body modes: `none`, `raw` (JSON, Text, XML, HTML via Monaco Editor with JSON Beautify), `x-www-form-urlencoded`, and `multipart/form-data` (including file uploads)
  - Per-request settings: timeout (`0.5s–60s`), follow redirects toggle, and SSL verification toggle
- **Response Viewer**:
  - Status badge, duration (`ms`/`s`), payload size, and redirect count
  - Pretty/Raw Monaco Editor with syntax detection, word wrap, Copy, and Download
  - Response Headers and Cookies inspection tables
- **Multi-Tab Workspace & Shortcuts**:
  - Open multiple requests in tabs with dirty-state indicators
  - `Ctrl/Cmd + Enter` to send, `Ctrl/Cmd + S` to save
- **SQLite Persistence**:
  - **Collections & Nested Folders**: Create, rename, delete, search, and save requests
  - **Postman Collection v2.1 Import & Export**
  - **Environments & Variables**: `{{variable}}` interpolation in URLs, params, headers, auth, and bodies with secret masking
  - **Request History**: Automatic execution logging with one-click reload into a tab
- **Code Snippet Generator**:
  - Generates ready-to-run `cURL`, `JavaScript (fetch)`, and `Python (httpx)` snippets with environment variable resolution

## Security: SSRF & DNS Rebinding Protection

All outbound proxy requests in `backend/app/services/security.py` and `backend/app/services/proxy.py` enforce:

1. **Scheme & URL Validation**: Only `http://` and `https://` are permitted; embedded credentials and internal hostnames (`localhost`, `*.localhost`, `*.local`, `*.internal`, `metadata.google.internal`) are rejected.
2. **Comprehensive IP Filtering**: Blocks loopback (`127.0.0.0/8`, `::1`), private (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`), link-local / cloud metadata (`169.254.0.0/16`, `fe80::/10`), CGNAT (`100.64.0.0/10`), multicast, unspecified, and IPv4-mapped IPv6 (`::ffff:0:0/96`) addresses.
3. **DNS Pinning (Anti-DNS-Rebinding)**: DNS is resolved once, every returned IP is validated, and HTTPX connects directly to the pinned IP while preserving the `Host` header and TLS `sni_hostname`.
4. **Redirect Re-Validation**: Automatic redirects are disabled in HTTPX; each redirect hop (`Location`) is manually resolved and re-validated against the SSRF policy before following.
5. **Resource Limits**: Enforces configurable request timeouts and a `10 MB` maximum response size.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, `@monaco-editor/react`, `lucide-react`, Vitest
- **Backend**: FastAPI, HTTPX, SQLAlchemy 2, SQLite, Pydantic v2, Pytest

## Getting Started

### 1. Backend (FastAPI)

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The backend API runs at `http://127.0.0.1:8000` (interactive docs at `/docs`).

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

The frontend runs at `http://localhost:5173` and proxies `/api` requests to `http://127.0.0.1:8000`.

## Running Tests

### Backend (`pytest`)

```bash
backend\.venv\Scripts\pytest.exe backend\tests -v
```

### Frontend (`vitest` & production build)

```bash
cd frontend
npm test
npm run build
```
