import { contextBridge, ipcRenderer } from 'electron'
contextBridge.exposeInMainWorld('studio', {
  open: (sample: boolean) => ipcRenderer.invoke('open', sample),
  branch: (id: string) => ipcRenderer.invoke('branch', id),
  read: (id: string, path: string) => ipcRenderer.invoke('read', id, path),
  save: (id: string, path: string, before: string, after: string) =>
    ipcRenderer.invoke('save', id, path, before, after),
  dirty: (value: boolean) => ipcRenderer.send('dirty', value),
})
