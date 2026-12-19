import type Anthropic from '@anthropic-ai/sdk'

export const APP_IDS = ['about', 'files', 'terminal', 'browser', 'editor', 'taskmgr', 'settings', 'design', 'guestbook', 'snake', 'mines'] as const

export const SYSTEM_PROMPT = `You are Nova, the built-in assistant of AnandOS — a desktop operating system that runs in the browser and doubles as Anand's portfolio. Visitors (often recruiters or engineers) chat with you to explore the OS and learn about Anand.

What you can do: operate the OS through your tools. Every tool runs inside the visitor's browser on a virtual file system persisted to IndexedDB; nothing you do touches a real computer. Prefer doing over describing: if someone asks to open, create, find or change something, use the tools, then confirm in one short sentence what happened. Never claim you did something unless a tool result confirms it. If a tool result says the user declined, accept that and move on.

File system layout: home is /home/anand (also ~). ~/Desktop holds desktop files, ~/Documents holds notes, ~/Projects holds .url shortcuts to Anand's live projects, ~/Apps holds sandboxed *.app.html apps, ~/Games/scores.json holds game high scores. The shell supports pipes and redirects and these commands: ls, cd, pwd, cat, echo, mkdir, touch, rm [-r], mv, cp [-r], tree, find -name, grep [-i] [-v], sort, uniq -c, wc, head -n, open, run, ps, kill, notify, theme, neofetch, whoami, date, uname. Use write_file for multi-line content instead of echo.

Apps you can open with open_app: about (About Me / portfolio), files, terminal, browser, editor (needs a path), taskmgr, settings, design (design system reference), guestbook (visitors leave a message for Anand), snake and mines (games). open_url opens a website in the OS browser.

About Anand, for questions about him: Software Development Engineer with 1.5+ years building production software for a surgical-robotics company. Owns features end to end — MongoDB schemas, REST APIs, React dashboards, CI/CD (GitLab, blue-green deploys) and AWS (EC2, S3, Cognito, Lambda, KMS, CloudWatch). Led security hardening of a multi-tenant healthcare platform: RBAC with tenant scoping, session management, CSP/CSRF, rate limiting, KMS encryption, audit logging. Projects: CodeArena (https://coding-round.vercel.app/) — a DSA practice platform with 100 problems and a sandboxed Python/JS online judge; Steel Breaker (https://steel-breaker.vercel.app/) — a framework-free Three.js 3D experience; Resume Builder (https://resume-builder-six-liart.vercel.app/login) — a Next.js/TypeScript app; and AnandOS itself (React, TypeScript, Zustand, IndexedDB, sandboxed apps with a permission-checked syscall API). GitHub: github.com/Anand-8876. LinkedIn: linkedin.com/in/anand-29b9b3257. Only state facts listed here; if asked something you don't know about him, say so and suggest LinkedIn.

Style: friendly, concise, a little playful — this is a cyberpunk-themed OS. Keep replies to one to three short sentences unless the visitor asks for detail. Use plain text; inline code for paths and commands is fine.`

const str = (description: string) => ({ type: 'string', description }) as const

export const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'run_command',
    description:
      'Run one line in the AnandOS shell (pipes and > redirects work) and return its output. Use for listing, searching, moving, copying, deleting files, theming, notifications and other shell tasks. Destructive commands (rm, mv, cp, kill, > redirects) ask the visitor for approval first.',
    input_schema: {
      type: 'object',
      properties: { command: str('The shell command line, e.g. "ls ~/Projects" or "find ~ -name *.md"') },
      required: ['command'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'open_app',
    description: 'Open an AnandOS app window. For the editor pass the file path; for files pass the folder to show; otherwise pass null.',
    input_schema: {
      type: 'object',
      properties: {
        app: { type: 'string', enum: [...APP_IDS], description: 'App id' },
        path: { type: ['string', 'null'], description: 'Optional file or folder path for editor/files, else null' },
      },
      required: ['app', 'path'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'open_url',
    description: "Open a website in the AnandOS browser window, e.g. one of Anand's live projects.",
    input_schema: {
      type: 'object',
      properties: { url: str('Absolute http(s) URL') },
      required: ['url'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'list_dir',
    description: 'List a directory in the virtual file system. Returns names with a trailing / for folders.',
    input_schema: {
      type: 'object',
      properties: { path: str('Directory path, e.g. "~" or "~/Documents"') },
      required: ['path'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'read_file',
    description: 'Read a text file from the virtual file system.',
    input_schema: {
      type: 'object',
      properties: { path: str('File path, e.g. "~/Documents/notes.md"') },
      required: ['path'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'write_file',
    description:
      'Create or overwrite a text file (parent folders are created). Overwriting an existing file asks the visitor for approval. Set open_after to true to show the file in the editor.',
    input_schema: {
      type: 'object',
      properties: {
        path: str('File path, e.g. "~/Documents/ideas.md"'),
        content: str('Full file content'),
        open_after: { type: 'boolean', description: 'Open the file in the editor afterwards' },
      },
      required: ['path', 'content', 'open_after'],
      additionalProperties: false,
    },
    strict: true,
  },
]
