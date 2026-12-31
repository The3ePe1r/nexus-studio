import { app, BrowserWindow, dialog, ipcMain, session, Menu } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir, cp, access } from 'node:fs/promises'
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
  ipcMain.handle('open', async (e, sample: boolean) => {
    check(e)
    let folder: string
    if (sample === true) {
      folder = join(app.getPath('userData'), 'samples', 'orbit-web')
      await mkdir(join(app.getPath('userData'), 'samples'), { recursive: true })
      const created = await mkdir(folder).then(
        () => true,
        (err) => {
          if (err.code === 'EEXIST') return false
          throw err
        },
      )
      if (created) {
        const bundled = join(process.resourcesPath, 'example')
        const source =
          app.isPackaged &&
          (await access(bundled).then(
            () => true,
            () => false,
          ))
            ? bundled
            : join(app.getAppPath(), 'example')
        await cp(source, folder, {
          recursive: true,
          filter: (f) => !f.split(/[\\/]/).includes('node_modules'),
        })
      }
    } else {
      const result = await dialog.showOpenDialog(w, {
        properties: ['openDirectory'],
        title: 'Open project',
      })
      if (result.canceled) return null
      folder = result.filePaths[0]
    }
    const next = await ProjectRoot.select(folder)
    const data = await next.scan(sample)
    root = next
    key = data.key
    dirty = false
    return data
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
