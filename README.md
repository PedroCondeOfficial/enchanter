# Enchanter

A desktop text transformation tool powered by Python. Write Python scripts, run them instantly against any input, and save them to a local script library.

---

## How it works

Enchanter is an Electron app. The renderer runs a full Python interpreter via [Pyodide](https://pyodide.org) (Python compiled to WebAssembly) — no server, no Python install required. Scripts are plain `.py` files stored in the `scripts/` folder on your machine, read and written by the Electron main process over IPC.

---

## Getting started

```bash
npm install
npm start
```

> The first time you run a script, Pyodide downloads (~30 MB). This takes a moment — subsequent casts are instant.

---

## Using the app

The workspace has three panels:

| Panel | Purpose |
|---|---|
| **Scroll of Input** | Paste or type the text you want to transform |
| **Arcane Script** | Write or load a Python script |
| **Scroll of Output** | The transformed result, ready to copy |

### Running a script

1. Put text in the **Input** panel.
2. Write or load a script in the **Script** panel.
3. Press **⚡ CAST** (or `Ctrl+Enter` / `Cmd+Enter`).

If a cast is taking too long, press **✕ INTERRUPT** to free the UI. The Python runtime can't be stopped mid-execution, but the result will be discarded and you can cast again.

Toggle **AUTO** to re-run the script automatically whenever the input or script changes.

### Saving a script

1. Type a name in the name field at the top of the Script panel.
2. Press **⬡ BIND** (or `Ctrl+S` / `Cmd+S`).

The script is saved to `scripts/<name>.py` and appears in the **Tome of Scripts** immediately.

### Loading a script

Click any entry in the **Tome of Scripts**. Use **▼ EXAMPLES** to browse built-in examples without saving them.

---

## Writing scripts

Every script receives one variable and is expected to produce one output:

| Variable | Type | Description |
|---|---|---|
| `text` | `str` | The full contents of the Input panel |
| `result` | `str` | Set this to whatever you want in the Output panel |

If you don't set `result`, anything printed with `print()` is used instead.

### Minimal example

```python
result = text.upper()
```

### Multi-line example

```python
lines = text.splitlines()
result = '\n'.join(reversed(lines))
```

### Using print

```python
words = text.split()
print(f"{len(words)} words")
print(f"{len(text)} characters")
```

### Importing modules

All of Python's standard library is available. Third-party packages available in Pyodide (numpy, pandas, etc.) can be loaded with `micropip` if needed.

```python
import json
result = json.dumps(json.loads(text), indent=2)
```

---

## Script files

Scripts are stored in `scripts/` as `.py` files with a small header:

```python
# === Enchanter Script ===
# name: My Script
# saved: 2026-01-01T00:00:00.000Z
# ========================
# Available: text (str) — the input string
# Output: set 'result', or use print()

result = text.upper()
```

You can add scripts to the folder manually — they'll appear in the Tome on the next launch. The `scripts/` folder is gitignored so personal scripts aren't committed.

You can also choose a custom folder for your scripts via **⚙ Settings**. This lets you point Enchanter at any directory — useful for keeping scripts in a synced folder (e.g. Dropbox or a git repo).

---

## Packaging

```bash
npm run dist
```

Produces a platform-native installer in `release/` via [electron-builder](https://www.electron.build). In a packaged build, scripts are stored in the OS user-data directory instead of the project folder.

---

## Tech stack

- [Electron 34](https://www.electronjs.org) — desktop shell
- [Pyodide 0.27](https://pyodide.org) — Python in the renderer (WASM)
