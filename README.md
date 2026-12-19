# Anand-OS

A desktop operating system that runs in the browser: windowed apps, a Unix-style shell, a persistent virtual file system, sandboxed user apps, and an AI assistant that can operate the OS through tool calls.

Built with React, TypeScript and Zustand. Vite for the frontend, Vercel serverless functions for the backend.

## Features

**Desktop and window manager (`src/wm/`)**
- Draggable, focusable windows with a taskbar, app launcher and window switcher
- Command palette (`Ctrl+K`), notifications, lock screen and themes
- Keyboard shortcuts: `Ctrl+Alt+T` opens the terminal, `Ctrl+Alt+L` locks the screen

**Shell (`src/shell/shell.ts`)**
- 35+ commands: `ls cd pwd cat echo mkdir touch rm mv cp tree find grep wc head sort uniq ps kill open apps history neofetch theme …`
- Pipes (`|`) and output redirection (`>`, `>>`)
- Works on the same virtual file system as the Files app

**Virtual file system (`src/fs/vfs.ts`)**
- An in-memory directory tree, persisted to IndexedDB (`idb-keyval`) so files survive reloads

**Sandboxed user apps (`src/kernel/sandbox.ts`)**
- Any HTML file in `~/Apps` can be launched as an app
- It runs in an `<iframe sandbox="allow-scripts">` with a strict CSP (`default-src 'none'`), so it can't reach the network or the parent page
- Apps declare permissions in a `<meta>` manifest (`fs:read`, `fs:write`, `notify`, `launch`). Every system call goes over `postMessage` and is checked against those permissions, and the Task Manager logs each call as allowed or denied.

**AI assistant (`src/apps/Assistant.tsx`, `api/assistant.ts`)**
- Built on the Claude API with tool use: `run_command`, `open_app`, `open_url`, `list_dir`, `read_file`, `write_file`
- The tool loop runs in the browser and **asks the user before running actions**; declined actions go back to the model as errors
- The serverless endpoint validates message shape and size, checks same-origin requests, uses prompt caching, and has per-visitor hourly and global daily rate limits (Upstash Redis)
- An offline fallback answers common questions when no API key is configured

**Built-in apps:** Terminal, Files, Editor, Browser, Settings, Task Manager, Guestbook, About, Snake, Minesweeper, Design System

**Guestbook (`api/guestbook.ts`):** entries stored in Redis, with input sanitising, a honeypot field, same-origin checks and rate limiting

## Run locally

```bash
npm install
cp .env.example .env    # optional: the OS works without it
npm run dev
```

### Environment variables

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Enables the AI assistant (otherwise the offline fallback answers) |
| `ASSISTANT_MODEL` | Model ID for the assistant |
| `ASSISTANT_VISITOR_LIMIT` / `ASSISTANT_DAILY_LIMIT` | Rate limits per visitor per hour, and in total per day |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Redis for rate limiting and the guestbook |
| `GUESTBOOK_ADMIN_TOKEN` | Admin token for moderating guestbook entries |
| `RATE_LIMIT_SALT` | Salt for hashing visitor identifiers |

## Project structure

```
api/            Vercel serverless functions (assistant, guestbook, shared helpers)
src/
  wm/           window manager: desktop, windows, taskbar, launcher, command palette
  kernel/       OS state, app registry, sandbox + syscalls, assistant tools, themes
  shell/        command parser and built-in commands
  fs/           virtual file system (IndexedDB-backed)
  apps/         built-in applications
```

## Stack

React 18 · TypeScript · Zustand · Vite · IndexedDB (idb-keyval) · Vercel Functions · Claude API (`@anthropic-ai/sdk`) · Upstash Redis
