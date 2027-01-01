import { constants as flags } from 'node:fs'
import { mkdir, open, realpath, readdir, lstat, rename, unlink, type FileHandle } from 'node:fs/promises'
import path from 'node:path'
import { fileParts, projectName } from '../core/creation'
import { randomUUID, createHash } from 'node:crypto'
import { accepted, validText, permitted, limits, type Project, type Sources } from '../core/model'
const fail = () => {
  throw new Error('Access denied outside the selected project')
}
const pinned = process.platform === 'linux'
const conflict = (key: string) =>
  new Error('External change in ' + key + '. Compare with disk before saving.')
// On Linux each path component is opened relative to the preceding pinned directory.
export class ProjectRoot {
  private allowed = new Set<string>()
  private busy = new Set<string>()
  private constructor(
    readonly root: string,
    private identity: bigint,
    private device: bigint,
  ) {}
  static async select(dir: string) {
    const root = await realpath(dir)
    const s = await lstat(root, { bigint: true })
    if (!s.isDirectory()) fail()
    return new ProjectRoot(root, s.ino, s.dev)
  }
  private async within<T>(parts: string[], fn: (dir: string) => Promise<T>) {
    const handles: FileHandle[] = []
    try {
      let dir = this.root
      for (const part of ['', ...parts]) {
        if (part && !permitted(part) && !(parts.length === 1 && part === '.git')) fail()
        if (part) dir = path.join(dir, part)
        const st = await lstat(dir, { bigint: true })
        if (
          !st.isDirectory() ||
          st.isSymbolicLink() ||
          st.dev !== this.device ||
          (!part && st.ino !== this.identity)
        )
          fail()
        if (pinned) {
          const h = await open(dir, flags.O_RDONLY | flags.O_NOFOLLOW | flags.O_DIRECTORY)
          handles.push(h)
          const actual = await h.stat({ bigint: true })
          if (st.ino !== actual.ino || st.dev !== actual.dev) fail()
          dir = '/proc/self/fd/' + h.fd
        } else if ((await realpath(dir)) !== dir) fail()
      }
      return await fn(dir)
    } finally {
      await Promise.all(handles.map((h) => h.close()))
    }
  }
  static async createProject(parent: string, name: string) {
    projectName(name)
    const base = await ProjectRoot.select(parent)
    // mkdir is exclusive. Never adopt an existing directory as a new project.
    return base.within([], async (dir) => {
      const target = path.join(dir, name)
      await mkdir(target, { mode: 0o700 })
      const made = await lstat(target, { bigint: true })
      const selected = await ProjectRoot.select(path.join(base.root, name))
      if (
        !made.isDirectory() ||
        made.dev !== base.device ||
        made.ino !== selected.identity ||
        made.dev !== selected.device
      )
        fail()
      return selected
    })
  }
  async createFile(key: string) {
    const parts = fileParts(key),
      leaf = parts.pop()!
    if (this.allowed.size + this.busy.size >= limits.files) throw Error('File limit reached.')
    if (this.busy.has(key) || this.allowed.has(key)) throw conflict(key)
    this.busy.add(key)
    try {
      const current: string[] = []
      for (const folder of parts) {
        await this.within(current, async (dir) => {
          try {
            await mkdir(path.join(dir, folder), { mode: 0o700 })
          } catch (e) {
            if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
          }
        })
        current.push(folder)
      }
      await this.within(parts, async (dir) => {
        const file = await open(path.join(dir, leaf), 'wx', 0o600)
        await file.close()
      })
      this.allowed.add(key)
    } finally {
      this.busy.delete(key)
    }
  }
  private async content(file: string) {
    const st = await lstat(file, { bigint: true })
    if (!st.isFile() || st.size > limits.file || st.nlink !== 1n || st.dev !== this.device) fail()
    const h = await open(file, flags.O_RDONLY | (flags.O_NOFOLLOW ?? 0) | (flags.O_NONBLOCK ?? 0))
    try {
      const s = await h.stat({ bigint: true })
      if (!s.isFile() || s.ino !== st.ino || s.dev !== st.dev || s.size !== st.size) fail()
      const b = Buffer.alloc(Number(s.size) + 1)
      const count = (await h.read(b)).bytesRead
      if (count !== Number(s.size)) fail()
      const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
        b.subarray(0, count),
      )
      if (!validText(text)) fail()
      return { text, mode: Number(s.mode) & 0o777 }
    } finally {
      await h.close()
    }
  }
  async scan(): Promise<Project> {
    const files: Sources = {}
    let total = 0,
      skipped = 0,
      visited = 0
    const walk = async (parts: string[]) => {
      const entries = await this.within(parts, (dir) => readdir(dir, { withFileTypes: true }))
      for (const d of entries) {
        if (!permitted(d.name)) continue
        const parts2 = [...parts, d.name],
          key = parts2.join('/')
        if (++visited > 20000 || this.allowed.size >= limits.files || total >= limits.bytes) {
          skipped++
          break
        }
        try {
          if (d.isDirectory() && parts2.length < limits.depth) await walk(parts2)
          if (d.isFile() && accepted(d.name)) {
            const { text } = await this.within(parts, (dir) => this.content(path.join(dir, d.name)))
            total += Buffer.byteLength(text)
            if (total > limits.bytes) {
              skipped++
              break
            }
            this.allowed.add(key)
            files[key] = text
          }
        } catch {
          skipped++
        }
      }
    }
    await walk([])
    return {
      name: path.basename(this.root),
      key: createHash('sha256').update(this.root).digest('hex'),
      files,
      skipped,
    }
  }
  private access<T>(key: string, fn: (file: string) => Promise<T>) {
    const parts = key.split('/'),
      leaf = parts.pop()!
    if (!this.allowed.has(key) || !accepted(leaf)) fail()
    return this.within(parts, (dir) => fn(path.join(dir, leaf)))
  }
  async readGitHead() {
    return this.within(['.git'], async (dir) => (await this.content(path.join(dir, 'HEAD'))).text)
  }
  async read(key: string) {
    return this.access(key, async (file) => (await this.content(file)).text)
  }
  async save(key: string, before: string, after: string) {
    if (this.busy.has(key)) throw conflict(key)
    if (
      typeof after !== 'string' ||
      !validText(after) ||
      Buffer.byteLength(after) > limits.file ||
      Buffer.from(after).toString() !== after
    )
      throw new Error('Only UTF-8 text up to 512 KiB is supported')
    this.busy.add(key)
    try {
      await this.access(key, async (file) => {
        const prior = await this.content(file)
        if (prior.text !== before) throw conflict(key)
        const tmp = path.join(path.dirname(file), '.nexus-' + randomUUID())
        const out = await open(tmp, 'wx', 0o600)
        try {
          try {
            await out.writeFile(after)
            await out.chmod(prior.mode)
            await out.sync()
          } finally {
            await out.close()
          }
          if ((await this.content(file)).text !== before) throw conflict(key)
          await rename(tmp, file)
        } catch (e) {
          await unlink(tmp).catch(() => {})
          throw e
        }
      })
    } finally {
      this.busy.delete(key)
    }
  }
}
