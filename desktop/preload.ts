import { contextBridge, ipcRenderer } from 'electron'
contextBridge.exposeInMainWorld('studio', {
  github: (challenge: string) => ipcRenderer.invoke('github-auth', challenge),
  open: () => ipcRenderer.invoke('open'),
  createProject: (name: string, first: string) => ipcRenderer.invoke('create-project', name, first),
  createFile: (id: string, path: string) => ipcRenderer.invoke('create-file', id, path),
  branch: (id: string) => ipcRenderer.invoke('branch', id),
  read: (id: string, path: string) => ipcRenderer.invoke('read', id, path),
  save: (id: string, path: string, before: string, after: string) =>
    ipcRenderer.invoke('save', id, path, before, after),
  dirty: (value: boolean) => ipcRenderer.send('dirty', value),
})
