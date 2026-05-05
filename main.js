const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const { readdir, readFile, writeFile, unlink, mkdir } = require('fs/promises')
const { join } = require('path')

const SEP = '# ========================'

function parseScriptFile(content, filename) {
  const nameMatch  = content.match(/^# name: (.+)$/m)
  const savedMatch = content.match(/^# saved: (.+)$/m)
  const sepIdx     = content.indexOf(SEP)
  return {
    name:  nameMatch  ? nameMatch[1].trim()  : filename.replace(/\.py$/, ''),
    saved: savedMatch ? savedMatch[1].trim() : new Date().toISOString(),
    code:  sepIdx >= 0 ? content.slice(sepIdx + SEP.length).trim() : content,
  }
}

function formatScript(name, code, saved) {
  return (
    `# === Enchanter Script ===\n` +
    `# name: ${name}\n` +
    `# saved: ${saved}\n` +
    `${SEP}\n` +
    `# Available: text (str) — the input string\n` +
    `# Output: set 'result', or use print()\n\n` +
    code
  )
}

function toSafeFilename(name) {
  return name.replace(/[^\w\s-]/g, '').replace(/\s+/g, '_') + '.py'
}

function defaultScriptsDir() {
  return app.isPackaged
    ? join(app.getPath('userData'), 'scripts')
    : join(app.getAppPath(), 'scripts')
}

let SCRIPTS_DIR

const CONFIG_PATH = () => join(app.getPath('userData'), 'config.json')

async function loadConfig() {
  try { return JSON.parse(await readFile(CONFIG_PATH(), 'utf-8')) } catch { return {} }
}

async function saveConfig(data) {
  await writeFile(CONFIG_PATH(), JSON.stringify(data, null, 2), 'utf-8')
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    backgroundColor: '#030008',
    title: 'ENCHANTER',
    autoHideMenuBar: true,
  })

  win.loadFile(join(__dirname, 'renderer/index.html'))
}

ipcMain.handle('scripts:list', async () => {
  try {
    const files = (await readdir(SCRIPTS_DIR)).filter(f => f.endsWith('.py'))
    return Promise.all(
      files.map(async f => parseScriptFile(await readFile(join(SCRIPTS_DIR, f), 'utf-8'), f))
    )
  } catch {
    return []
  }
})

ipcMain.handle('scripts:save', async (_e, { name, code, saved }) => {
  await writeFile(
    join(SCRIPTS_DIR, toSafeFilename(name)),
    formatScript(name, code, saved),
    'utf-8',
  )
  return { ok: true }
})

ipcMain.handle('scripts:delete', async (_e, name) => {
  await unlink(join(SCRIPTS_DIR, toSafeFilename(name)))
  return { ok: true }
})

ipcMain.handle('scripts:get-folder', () => SCRIPTS_DIR)

ipcMain.handle('scripts:pick-folder', async () => {
  const { filePaths, canceled } = await dialog.showOpenDialog({
    title: 'Choose Scripts Folder',
    defaultPath: SCRIPTS_DIR,
    properties: ['openDirectory', 'createDirectory'],
  })
  if (canceled || !filePaths.length) return null
  SCRIPTS_DIR = filePaths[0]
  await mkdir(SCRIPTS_DIR, { recursive: true })
  await saveConfig({ scriptsDir: SCRIPTS_DIR })
  return SCRIPTS_DIR
})

app.whenReady().then(async () => {
  const config = await loadConfig()
  SCRIPTS_DIR = config.scriptsDir ?? defaultScriptsDir()
  await mkdir(SCRIPTS_DIR, { recursive: true })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
