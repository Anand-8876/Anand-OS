# Figma Make prompt — AnandOS (maroon & black cyberpunk theme)

Paste everything below the line into Figma Make. Attach a screenshot of the CodeArena problems page as a style reference if you can.

---

Design **AnandOS**, a desktop operating system that runs in a web browser and doubles as a developer's portfolio. Desktop viewport is 1440×900, with a 390×844 mobile variant for the lock screen and the desktop.

## Visual direction

Use the layout and component style of the existing **CodeArena** product (a hacker-terminal look on pure black), but recolour it **maroon and black** instead of green, then push it about 20% further toward **cyberpunk**. It should feel like a premium tool, not a costume: clean grids, crisp type, glow used sparingly on what matters (focus, active state, primary actions).

- Base: pure black (#000000) with very dark maroon-tinted surfaces. No grey UI chrome anywhere.
- Primary accent: bright maroon-crimson (#E0315F) for text, icons, borders and glow, used only on focused and active elements. Deep true maroon (#800020) for filled surfaces such as primary buttons, the avatar and selections. Do not use pure #800000 for text: it is unreadable on black.
- Secondary colours, used rarely: amber (#FFB020) for errors, warnings, denied states and badges, so they stand out from the maroon; soft rose (#FF8FA3) for links and file paths. No green, cyan or purple anywhere.
- Shapes: 6–10px radii on cards and windows. Buttons, chips and tags get **chamfered (45° cut) corners** on the top-right and bottom-left. Windows get thin **HUD corner brackets** (small L-shaped marks just outside each corner) when focused.
- Texture: a subtle horizontal scanline overlay across the whole screen (2px lines at about 1.5% opacity) and a faint matrix-rain option for the wallpaper.
- Motion notes (add as annotations): windows fade and scale in from 97% over 160ms; focused borders pulse their glow once; app titles get a 2-frame RGB-split glitch on hover; the cursor in the terminal is a blinking block (▋).

## Design tokens (create these as Figma variables)

Colours
- bg/base #000000
- bg/surface #0D0507 (cards, windows)
- bg/raised #1A080D (hover, selected rows)
- bg/input #080304
- border/default #2E1016
- border/strong #451722
- text/primary #FFE8EC
- text/muted #9A5A66
- text/dim #5A2D36
- accent/crimson #E0315F (text, glow), accent/maroon #800020 (fills), accent/maroon-deep #3D0A14
- accent/amber #FFB020 (alerts), accent/rose #FF8FA3 (links)
- status/red #FF4444 (close button hover only)
- glow/crimson: 0 0 8px rgba(224,49,95,.35), 0 0 24px rgba(224,49,95,.15)
- glow/amber: 0 0 8px rgba(255,176,32,.4)

Type
- Mono (all UI labels, titles, numbers, terminal, code): JetBrains Mono, 400/500/600/700
- Sans (long body text only, e.g. About Me paragraphs): Inter 400/500
- Scale: 11 (labels, uppercase, +8% letter spacing), 12, 13 (default UI), 15, 20, 28, 40 (lock-screen clock)

Spacing: 4-point grid. Window padding 16, toolbar height 40, titlebar height 36, taskbar height 52.

## Components (build each as a component with variants)

1. **Window chrome.** Titlebar with an app glyph, an UPPERCASE mono title, a muted `[PID 104]` tag, and three square 28×24 controls (minimize, maximize, close; close turns red on hover). Variants: focused (crimson border plus glow plus HUD corner brackets), unfocused (default border, 70% title opacity), maximized (no radius, no brackets), snapped-left and snapped-right.
2. **Buttons.** Primary (solid maroon #800020 fill, crimson border, white text; brightens to crimson with glow on hover), secondary (transparent, crimson text, strong border, crimson border on hover), ghost (muted text that turns crimson on hover), danger (amber tint; amber glow on hover). All have chamfered corners; sizes sm, md.
3. **Input and search field.** `bg/input` background with a crimson focus ring and an optional `>` prompt prefix.
4. **Chip and pill.** Status pills (crimson, rose, amber) plus a neutral tag chip with a crimson outline.
5. **Taskbar item.** Icon plus truncated title, with states: running (small muted underline), focused (crimson 18px underline with glow, raised background), minimized (60% opacity).
6. **Desktop icon.** 32px glyph with a 2-line label, in default, hover and selected states (maroon tint plus crimson border).
7. **Toast notification.** Left colour bar (crimson success, rose info, amber error), mono title, body, app name and time.
8. **Context menu item, list row, table row, toggle and progress bar** (thin 4px bar with a glowing fill).

## Screens and frames

1. **Boot sequence.** A black screen with a systemd-style log typing in (`[ OK ] Mounting virtual file system`, `[ OK ] Starting window manager`, ...), a small ASCII logo, and a thin crimson progress bar.
2. **Lock / login.** A large mono clock and date top-centre, then a centred card styled like CodeArena's login card: avatar monogram "A", username `anand`, a password-style field with a blinking cursor, a primary "ENTER ▸" button, and a caption "guest access · press Enter". Faint crimson matrix rain behind.
3. **Desktop (empty).** Neon perspective-grid wallpaper, a desktop icon column on the left (About Me, Files, Terminal, Browser, Notes), and the taskbar at the bottom: a left logo button `A//OS`, a search/command button, running apps, then on the right a notification bell with a count badge, a CPU-style tiny sparkline, and a mono clock.
4. **Desktop (busy).** Three overlapping windows (Terminal focused, Files, About Me), one window snapped right, a toast in the bottom-right, and the right-click context menu open.
5. **Launcher.** A panel rising from the start button: search field, a 4-column grid of system apps, a section "INSTALLED · SANDBOXED" with user apps marked by a small lock badge, and a footer with user and shortcut hints.
6. **Command palette (Ctrl+K).** A centred floating panel with a search input and grouped results (Apps, Files, Actions, and a "Run in shell" row when the query starts with `>`). Show keyboard hints (↑↓ ↵ esc) and the selected row in a raised maroon style.
7. **Window switcher (Alt+`).** A horizontal row of window cards in the centre of the screen; the selected card has a crimson glow.
8. **Terminal app.** A black pane with a crimson `anand@anandos` user, rose path, and off-white command text. Show `neofetch` output with ASCII art, a piped command, and an amber error line.
9. **Files app.** A left sidebar of places, an address bar, and a toolbar (+ Folder, + File, Rename, Delete, Open terminal). The list has icon, name, size and modified columns, one row selected, and a status bar at the bottom.
10. **Text editor.** Line numbers, a mono text area, an unsaved-changes dot in the title, and a status bar (lines, chars, "Ctrl+S to save").
11. **Sandboxed app window.** Same chrome, plus a slim permission strip under the titlebar: a lock icon, the word "SANDBOXED", permission chips (`fs:read` `fs:write` `notify`), and a "syscalls (12)" toggle that opens a log drawer listing calls with ALLOWED (crimson) or DENIED (amber) tags.
12. **Task manager.** Stat cards like CodeArena's progress cards (big mono number / total, label, thin bar), then a process table (PID, app, title, state pill, End task danger button).
13. **Settings.** Wallpaper swatches (Neon Grid, Matrix, Blood Moon, Circuit, Void), accent dots (crimson, raspberry, rose-red, blood red, pink, amber), and a System section with danger actions.
14. **About Me (portfolio).** A hero with the monogram, name "Anand", the role line "Software Development Engineer · Full-stack · Cloud & Application Security", and GitHub/LinkedIn links. Below it, project cards in CodeArena card style (title, tag chip, two-line blurb, stack line, "Open here" primary and "New tab ↗" secondary buttons), then skill chips.
15. **Notification center.** A right-side drawer listing the history of toasts, with a "Clear all" ghost button.

## Deliverables

- A components page with all variants, auto-layout throughout, and named layers.
- A tokens page that shows every colour and type style.
- Prototype links: boot → lock → desktop; launcher open and close; Ctrl+K palette; open Terminal from the desktop icon.
- Keep it accessible: body text contrast at least 4.5:1, and focus states visible without relying on colour alone (add the HUD brackets or a 2px outline).
