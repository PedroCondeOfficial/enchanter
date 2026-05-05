const PYODIDE_URL  = 'https://cdn.jsdelivr.net/pyodide/v0.27.0/full/pyodide.mjs'
const DEFAULT_CODE = `# 'text' holds the input string\n# Set 'result' to the output — or use print()\n\nresult = text\n`

// ── State ──────────────────────────────────────────────────────────────────
let _pyodide        = null
let _pyodidePromise = null
let pyStatus        = 'idle'
let isRunning       = false
let castId          = 0
let savedScripts    = []
let showLibrary     = true
let showExamples    = false

// ── DOM refs ───────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id)

const inputEl        = $('input-text')
const outputEl       = $('output-text')
const scriptNameEl   = $('script-name')
const scriptCodeEl   = $('script-code')
const castBtn        = $('cast-btn')
const interruptBtn   = $('interrupt-btn')
const saveBtn        = $('save-btn')
const clearBtn       = $('clear-btn')
const autoCheck      = $('auto-check')
const pyStatusEl     = $('py-status')
const errorEl        = $('error-msg')
const statusEl       = $('status-msg')
const inputStats     = $('input-stats')
const outputStats    = $('output-stats')
const copyBtn        = $('copy-btn')
const libToggle      = $('lib-toggle')
const libTitle       = $('lib-title')
const libArrow       = $('lib-arrow')
const libBody        = $('lib-body')
const examplesToggle = $('examples-toggle')
const examplesList   = $('examples-list')
const libEmpty       = $('lib-empty')
const scriptsList    = $('scripts-list')
const folderBtn      = $('folder-btn')
const libPath        = $('lib-path')

scriptCodeEl.value = DEFAULT_CODE

// ── Pyodide ────────────────────────────────────────────────────────────────
async function getPyodide() {
  if (_pyodide) return _pyodide
  if (!_pyodidePromise) {
    setPyStatus('loading')
    _pyodidePromise = import(PYODIDE_URL)
      .then(({ loadPyodide }) => loadPyodide())
      .then(py => { _pyodide = py; setPyStatus('ready'); return py })
      .catch(err => { setPyStatus('error'); _pyodidePromise = null; throw err })
  }
  return _pyodidePromise
}

async function runPython(code, inputStr) {
  const py = await getPyodide()
  py.globals.set('_enchanter_text', inputStr)
  py.globals.set('_enchanter_code', code)
  await py.runPythonAsync(`
import sys as _sys
from io import StringIO as _IO

_buf  = _IO()
_save = _sys.stdout
_sys.stdout = _buf
_ns  = {'text': _enchanter_text}
_enchanter_exc = None

try:
    exec(compile(_enchanter_code, '<enchanter>', 'exec'), _ns)
except Exception as _e:
    _enchanter_exc = f'{type(_e).__name__}: {_e}'
finally:
    _sys.stdout = _save

_printed = _buf.getvalue()

if _enchanter_exc:
    _enchanter_result = ''
elif 'result' in _ns and _ns['result'] is not None:
    _enchanter_result = str(_ns['result'])
elif _printed:
    _enchanter_result = _printed.rstrip('\\n')
else:
    _enchanter_result = ''
`)
  const exc = py.globals.get('_enchanter_exc')
  if (exc) throw new Error(exc)
  return String(py.globals.get('_enchanter_result') ?? '')
}

// ── Core actions ───────────────────────────────────────────────────────────
async function castSpell() {
  if (isRunning) return
  const id = ++castId
  setError(null)
  setStatus('')
  setRunning(true)
  try {
    const result = await runPython(scriptCodeEl.value, inputEl.value)
    if (id !== castId) return
    outputEl.value = result
    updateOutputStats()
    setStatus('✦ Spell cast ✦')
  } catch (e) {
    if (id !== castId) return
    setError(e.message)
    outputEl.value = ''
    updateOutputStats()
  } finally {
    if (id === castId) setRunning(false)
  }
}

function interrupt() {
  castId++
  setRunning(false)
  setStatus('✦ Cast interrupted ✦')
}

function clearAll() {
  inputEl.value      = ''
  outputEl.value     = ''
  scriptNameEl.value = ''
  scriptCodeEl.value = DEFAULT_CODE
  setError(null)
  setStatus('')
  updateInputStats()
  updateOutputStats()
  updateSaveBtn()
}

async function saveScript() {
  const name = scriptNameEl.value.trim()
  if (!name) return
  const script = { name, code: scriptCodeEl.value, saved: new Date().toISOString() }
  const idx = savedScripts.findIndex(s => s.name === name)
  if (idx >= 0) savedScripts[idx] = script
  else savedScripts.push(script)
  await window.electronAPI.saveScript(script)
  renderLibrary()
  setStatus(`✦ "${name}" bound to tome ✦`)
}

function loadScript(script) {
  scriptNameEl.value = script.name ?? ''
  scriptCodeEl.value = script.code ?? ''
  setError(null)
  setStatus(`✦ "${script.name}" conjured ✦`)
  updateSaveBtn()
}

async function deleteScript(name) {
  savedScripts = savedScripts.filter(s => s.name !== name)
  await window.electronAPI.deleteScript(name)
  renderLibrary()
  setStatus(`✦ "${name}" dissolved ✦`)
}

async function copyOutput() {
  if (!outputEl.value) return
  await navigator.clipboard.writeText(outputEl.value)
  copyBtn.textContent = '✓ COPIED'
  setTimeout(() => { copyBtn.textContent = '⎘ COPY' }, 2000)
}

// ── UI helpers ─────────────────────────────────────────────────────────────
function wordCount(t) {
  return t.trim() ? t.trim().split(/\s+/).length : 0
}

function updateInputStats() {
  inputStats.textContent = `${inputEl.value.length} chars · ${wordCount(inputEl.value)} words`
}

function updateOutputStats() {
  outputStats.textContent = `${outputEl.value.length} chars · ${wordCount(outputEl.value)} words`
  copyBtn.style.display = outputEl.value ? '' : 'none'
}

function updateSaveBtn() {
  saveBtn.disabled = !scriptNameEl.value.trim()
}

function setRunning(v) {
  isRunning       = v
  castBtn.disabled = v
  castBtn.innerHTML = v ? '<span>◌ CASTING…</span>' : '<span>⚡ CAST</span>'
  interruptBtn.style.display = v ? '' : 'none'
}

function setPyStatus(s) {
  pyStatus = s
  if (s === 'loading') {
    pyStatusEl.className   = 'py-status loading'
    pyStatusEl.textContent = '◌ Summoning the Python interpreter… (first cast only)'
    pyStatusEl.style.display = ''
  } else if (s === 'error') {
    pyStatusEl.className   = 'py-status py-err'
    pyStatusEl.textContent = '⚠ Failed to load Python. Check your connection and refresh.'
    pyStatusEl.style.display = ''
  } else {
    pyStatusEl.style.display = 'none'
  }
}

function setError(msg) {
  if (msg) {
    errorEl.textContent    = `⚠ ${msg}`
    errorEl.style.display  = ''
    statusEl.style.display = 'none'
  } else {
    errorEl.style.display = 'none'
  }
}

function setStatus(msg) {
  if (msg && pyStatus !== 'loading') {
    statusEl.textContent   = msg
    statusEl.style.display = ''
    errorEl.style.display  = 'none'
  } else if (!msg) {
    statusEl.style.display = 'none'
  }
}

// ── Library ────────────────────────────────────────────────────────────────
const EXAMPLES = [
  { name: 'UPPERCASE',             code: `result = text.upper()` },
  { name: 'lowercase',             code: `result = text.lower()` },
  { name: 'Title Case',            code: `result = text.title()` },
  { name: 'Reverse',               code: `result = text[::-1]` },
  { name: 'Sort Lines',            code: `result = '\\n'.join(sorted(text.splitlines()))` },
  { name: 'Remove Blank Lines',    code: `result = '\\n'.join(l for l in text.splitlines() if l.strip())` },
  { name: 'Trim Each Line',        code: `result = '\\n'.join(l.strip() for l in text.splitlines())` },
  { name: 'Word Count',            code: `words = text.split()\nresult = f"{len(words)} words, {len(text)} characters"` },
  { name: 'Remove Duplicate Lines', code: `seen = set()\nlines = []\nfor line in text.splitlines():\n    if line not in seen:\n        seen.add(line)\n        lines.append(line)\nresult = '\\n'.join(lines)` },
  { name: 'Caesar Cipher +3',      code: `def shift(c, n=3):\n    if c.isalpha():\n        base = ord('A') if c.isupper() else ord('a')\n        return chr((ord(c) - base + n) % 26 + base)\n    return c\nresult = ''.join(shift(c) for c in text)` },
  { name: 'JSON Prettify',         code: `import json\ntry:\n    result = json.dumps(json.loads(text), indent=2)\nexcept Exception as e:\n    result = f"Invalid JSON: {e}"` },
  { name: 'Wrap in Quotes',        code: `result = '\\n'.join(f'"{l}"' for l in text.splitlines())` },
  { name: 'snake_case',            code: `import re\nresult = re.sub(r'[\\s\\-]+', '_', text.strip()).lower()` },
  { name: 'Count Word Frequency',  code: `from collections import Counter\nwords = text.lower().split()\ncounts = Counter(words).most_common(20)\nresult = '\\n'.join(f'{w}: {n}' for w, n in counts)` },
  { name: 'Extract URLs',          code: `import re\nurls = re.findall(r'https?://[^\\s]+', text)\nresult = '\\n'.join(urls) if urls else '(no URLs found)'` },
]

function makeScriptRow(script, isExample) {
  const row = document.createElement('div')
  row.className = 'script-row' + (isExample ? ' example-row' : '')
  if (!isExample && scriptNameEl.value === script.name) row.classList.add('active')

  const btn = document.createElement('button')
  btn.className   = 'script-btn'
  btn.textContent = script.name
  btn.addEventListener('click', () => loadScript(script))
  row.appendChild(btn)

  if (!isExample) {
    const del = document.createElement('button')
    del.className   = 'del-btn'
    del.title       = 'Delete'
    del.textContent = '✕'
    del.addEventListener('click', () => deleteScript(script.name))
    row.appendChild(del)
  }

  return row
}

function setFolderDisplay(folderPath) {
  const name = folderPath.split(/[\\/]/).pop() || folderPath
  libPath.textContent = folderPath
  libPath.title = folderPath
}

function renderLibrary() {
  libTitle.textContent = `📜 TOME OF SCRIPTS (${savedScripts.length})`

  examplesList.innerHTML = ''
  if (showExamples) EXAMPLES.forEach(ex => examplesList.appendChild(makeScriptRow(ex, true)))
  examplesToggle.textContent = showExamples ? '▲ HIDE' : '▼ EXAMPLES'

  scriptsList.innerHTML = ''
  savedScripts.forEach(s => scriptsList.appendChild(makeScriptRow(s, false)))

  libEmpty.style.display = savedScripts.length === 0 && !showExamples ? '' : 'none'
}

// ── Event wiring ───────────────────────────────────────────────────────────
castBtn.addEventListener('click', castSpell)
interruptBtn.addEventListener('click', interrupt)
saveBtn.addEventListener('click', saveScript)
clearBtn.addEventListener('click', clearAll)
copyBtn.addEventListener('click', copyOutput)

scriptNameEl.addEventListener('input', updateSaveBtn)
scriptNameEl.addEventListener('keyup', e => { if (e.key === 'Enter') castSpell() })

scriptCodeEl.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); castSpell() }
  if ((e.ctrlKey || e.metaKey) && e.key === 's')     { e.preventDefault(); saveScript() }
})
scriptCodeEl.addEventListener('input', () => {
  if (autoCheck.checked && inputEl.value) castSpell()
})

inputEl.addEventListener('input', () => {
  updateInputStats()
  if (autoCheck.checked && scriptCodeEl.value.trim()) castSpell()
})

libToggle.addEventListener('click', () => {
  showLibrary = !showLibrary
  libBody.style.display = showLibrary ? '' : 'none'
  libArrow.textContent  = showLibrary ? '▲' : '▼'
})

examplesToggle.addEventListener('click', () => {
  showExamples = !showExamples
  renderLibrary()
})

folderBtn.addEventListener('click', async () => {
  const folder = await window.electronAPI.pickScriptsFolder()
  if (!folder) return
  setFolderDisplay(folder)
  savedScripts = await window.electronAPI.listScripts()
  renderLibrary()
  setStatus('✦ Scripts folder changed ✦')
})

// ── Init ───────────────────────────────────────────────────────────────────
;(async () => {
  try {
    const [folder, data] = await Promise.all([
      window.electronAPI.getScriptsFolder(),
      window.electronAPI.listScripts(),
    ])
    setFolderDisplay(folder)
    if (Array.isArray(data)) savedScripts = data
  } catch { /* unavailable */ }
  renderLibrary()
  updateInputStats()
  updateOutputStats()
  updateSaveBtn()
})()
