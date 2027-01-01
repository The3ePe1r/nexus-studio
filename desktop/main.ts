import { app, BrowserWindow, dialog, ipcMain, session, Menu } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { fileParts, projectName } from '../core/creation'
import { branch } from './git'
import { ProjectRoot } from './project'
const url = pathToFileURL(join(__dirname, 'index.html')).href
let root: ProjectRoot,
  key: string,
  dirty = false
app.setName('Nexus Studio')
app.whenReady().then(async () => {
  if (process.platform === 'win32') app.setAppUserModelId('studio.nexus.editor')
  Menu.setApplicationMenu(
    process.platform === 'darwin'
      ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }])
      : null,
  )
  const w = new BrowserWindow({
    width: 1520,
    height: 960,
    minWidth: 940,
    minHeight: 620,
    backgroundColor: '#101115',
    title: 'Nexus Studio',
    icon: join(__dirname, 'branding', 'icon-512.png'),
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  })
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (e) => e.preventDefault())
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false))
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (_, cb) => cb({ cancel: true }),
  )
  const check = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent, k?: string) => {
    if (
      e.sender !== w.webContents ||
      e.senderFrame !== w.webContents.mainFrame ||
      e.senderFrame.url !== url ||
      (k !== undefined && key !== k)
    )
      throw new Error('Invalid project session')
  }
  async function choose(name?: string, first?: string) {
    const result = await dialog.showOpenDialog(w, {
      properties: ['openDirectory', 'createDirectory'],
      title: name ? 'Choose a parent folder for ' + name : 'Open project',
      buttonLabel: name ? 'Create here' : 'Open project',
    })
    if (result.canceled) return null
    const folder = result.filePaths[0]
    const next = name ? await ProjectRoot.createProject(folder, name) : await ProjectRoot.select(folder)
    if (first) await next.createFile(first)
    const data = await next.scan()
    root = next
    key = data.key
    dirty = false
    return data
  }
  ipcMain.handle('open', (e) => {
    check(e)
    return choose()
  })
  ipcMain.handle('create-project', (e, name, first) => {
    check(e)
    projectName(name)
    if (first) fileParts(first)
    return choose(name, first)
  })
  ipcMain.handle('create-file', (e, id, path) => {
    check(e, id)
    if (typeof id !== 'string' || !root) throw Error('No project selected.')
    return root.createFile(path)
  })
  ipcMain.handle('branch', async (e, id) => {
    check(e, id)
    return branch(root).catch(() => null)
  })
  ipcMain.handle('read', (e, id, p) => {
    check(e, id)
    return root.read(p)
  })
  ipcMain.handle('save', (e, id, p, b, a) => {
    check(e, id)
    return root.save(p, b, a)
  })
  ipcMain.on('dirty', (e, d) => {
    check(e)
    dirty = !!d
  })
  w.on('close', (e) => {
    if (
      dirty &&
      dialog.showMessageBoxSync(w, {
        type: 'warning',
        message: 'Discard unsaved changes?',
        buttons: ['Keep editing', 'Discard'],
        defaultId: 0,
        cancelId: 0,
      }) !== 1
    )
      e.preventDefault()
  })
  await w.loadURL(url)
})
app.on('window-all-closed', () => app.quit())
