import { useRef } from 'react'
import { FolderOpen, Files, FolderInput } from 'lucide-react'
import { Dialog } from './Chrome'
import { archiveCopies } from '../core/portable'
import type { Sources } from '../core/model'

export function downloadCopies(files: Sources) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([new Uint8Array(archiveCopies(files))], { type: 'application/zip' }),
  )
  link.download = 'Nexus-files.zip'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
export function BrowserOpen({
  close,
  folder,
  select,
}: {
  close: () => void
  folder: () => void
  select: (list: File[]) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  function browse(directory: boolean) {
    const node = input.current!
    node.webkitdirectory = directory
    node.value = ''
    node.click()
  }
  return (
    <Dialog title="Open in your browser" close={close}>
      {window.showDirectoryPicker && (
        <>
          <button className="result" onClick={folder}>
            <FolderOpen size={19} />
            Open project folder
          </button>
          <p className="note">Edit in place with permission to save to this folder.</p>
        </>
      )}
      <h4>Work on local copies</h4>
      <button className="result" onClick={() => browse(false)}>
        <Files size={18} />
        Import files
      </button>
      {'webkitdirectory' in HTMLInputElement.prototype && (
        <button className="result" onClick={() => browse(true)}>
          <FolderInput size={18} />
          Import a folder
        </button>
      )}
      <input
        type="file"
        ref={input}
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) select(Array.from(e.target.files))
        }}
      />
      <p className="note">
        Copies stay in this tab. Export a ZIP of the supported files before leaving. Your originals stay
        unchanged.
      </p>
    </Dialog>
  )
}
