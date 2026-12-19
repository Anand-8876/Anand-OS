const NOTES = `<!doctype html>
<html>
<head>
<title>Notes</title>
<meta name="os-icon" content="notes">
<meta name="os-permissions" content="fs:read,fs:write,notify">
<style>
  body { display: flex; height: 100vh; }
  aside { width: 180px; border-right: 1px solid var(--border); padding: 10px; display: flex; flex-direction: column; gap: 4px; overflow-y: auto; }
  aside button { text-align: left; overflow: hidden; text-overflow: ellipsis; }
  aside button.active { color: var(--accent); background: var(--raised); border-color: var(--accent); }
  main { flex: 1; display: flex; flex-direction: column; }
  header { display: flex; gap: 8px; padding: 8px; border-bottom: 1px solid var(--border); align-items: center; }
  header span { flex: 1; color: var(--muted); }
  textarea { flex: 1; resize: none; border: 0; padding: 14px; background: transparent; color: var(--text); font: 13px/1.6 var(--mono); outline: none; }
</style>
</head>
<body>
<aside id="list"></aside>
<main>
  <header><span id="name">Pick a note</span><button id="new">+ New</button><button id="save" class="primary">Save</button></header>
  <textarea id="text" placeholder="Select or create a note…" disabled></textarea>
</main>
<script>
  const DIR = '~/Documents'
  let current = null
  const $ = (id) => document.getElementById(id)

  async function refresh() {
    const entries = await os.fs.list(DIR)
    const notes = entries.filter((e) => e.type === 'file' && /\\.(md|txt)$/.test(e.name))
    $('list').innerHTML = ''
    for (const n of notes) {
      const b = document.createElement('button')
      b.textContent = n.name
      b.className = n.name === current ? 'active' : ''
      b.onclick = () => open(n.name)
      $('list').append(b)
    }
  }

  async function open(name) {
    current = name
    $('text').value = await os.fs.read(DIR + '/' + name)
    $('text').disabled = false
    $('name').textContent = name
    os.setTitle('Notes — ' + name)
    refresh()
  }

  $('save').onclick = async () => {
    if (!current) return
    await os.fs.write(DIR + '/' + current, $('text').value)
    os.notify('Note saved', current)
  }

  $('new').onclick = async () => {
    const name = 'note-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.md'
    await os.fs.write(DIR + '/' + name, '# New note\\n')
    await open(name)
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); $('save').click() }
  })

  refresh()
</script>
</body>
</html>
`

const HELLO = `<!doctype html>
<html>
<head>
<title>Syscall Lab</title>
<meta name="os-icon" content="flask">
<meta name="os-permissions" content="fs:read,notify">
<style>
  body { padding: 18px; display: flex; flex-direction: column; gap: 14px; }
  h1 { margin: 0; font-size: 16px; color: var(--accent); }
  p { margin: 0; color: var(--muted); line-height: 1.6; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; }
  pre { margin: 0; padding: 12px; background: var(--input); border: 1px solid var(--border); border-radius: 8px; min-height: 120px; white-space: pre-wrap; font: 12px/1.6 var(--mono); }
  .ok { color: var(--accent); } .err { color: var(--alert); }
</style>
</head>
<body>
<h1>&gt; syscall_lab</h1>
<p>This app runs in a sandboxed iframe with no access to the page, cookies or storage.
It can only talk to the OS through <code>window.os</code>, and only with the permissions in its manifest:
<b>fs:read</b> and <b>notify</b>. Try the calls below and watch the syscall log in the strip above.</p>
<div class="row">
  <button data-run="read">Read ~/Desktop/welcome.txt</button>
  <button data-run="list">List ~/Projects</button>
  <button data-run="notify">Send notification</button>
  <button data-run="write" class="danger">Write a file (no permission)</button>
  <button data-run="escape" class="danger">Read /etc/os-release (outside home)</button>
</div>
<pre id="out">ready.</pre>
<script>
  const out = document.getElementById('out')
  const log = (text, cls) => { out.innerHTML += '\\n<span class="' + cls + '">' + text.replace(/</g, '&lt;') + '</span>' }
  const calls = {
    read: () => os.fs.read('~/Desktop/welcome.txt'),
    list: async () => (await os.fs.list('~/Projects')).map((e) => e.name).join('\\n'),
    notify: () => os.notify('Hello from the sandbox', 'Delivered via postMessage'),
    write: () => os.fs.write('~/Documents/hack.txt', 'should fail'),
    escape: () => os.fs.read('/etc/os-release'),
  }
  document.querySelectorAll('[data-run]').forEach((b) => {
    b.onclick = async () => {
      const name = b.dataset.run
      try { log('✔ ' + name + ': ' + ((await calls[name]()) ?? 'ok'), 'ok') }
      catch (e) { log('✘ ' + name + ': ' + e.message, 'err') }
    }
  })
</script>
</body>
</html>
`

export const APP_SOURCES: Record<string, string> = {
  'notes.app.html': NOTES,
  'syscall-lab.app.html': HELLO,
}
