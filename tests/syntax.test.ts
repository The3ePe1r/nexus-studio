import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { ProjectRoot } from '../desktop/project'
import { catalog, plain, detect, syntax, outline, readModes } from '../core/syntax'
import { accepted, isScript, validText } from '../core/model'
import { archiveCopies, importCopies } from '../core/portable'
import { unzipSync, strFromU8 } from 'fflate'

test('framework templates, extensionless scripts, aliases and unknown source', () => {
  for (const [path, expected] of Object.entries({
    'Page.vue': 'Vue',
    '+page.svelte': 'Svelte',
    'x.component.html': 'Angular Template',
    'index.astro': 'HTML',
    'server.cts': 'TypeScript',
    'widget.tsx': 'TSX',
    'index.mjs': 'JavaScript',
    'View.blade.php': 'PHP',
    'guide.mdx': 'Markdown',
    'Dockerfile.dev': 'Dockerfile',
    'src/data.yml': 'YAML',
    'main.go': 'Go',
    'src/main.rs': 'Rust',
    'View.swift': 'Swift',
    'home.dart': 'Dart',
    'run.kt': 'Kotlin',
    'foo.cs': 'C#',
    'data.sql': 'SQL',
    'hello.py': 'Python',
    'unknown.zzz': plain,
  }))
    assert.equal(detect(path), expected, path)
  assert.equal(detect('run', '#!/usr/bin/env -S python3 -u\nprint(1)'), 'Python')
  assert.equal(detect('serve', '#!/bin/bash'), 'Shell')
  assert.ok(!isScript('Page.vue') && !isScript('index.astro'))
  assert.deepEqual(readModes('{"a":"Python","b":"Bogus","c":"PHP"}', { a: '', b: '' }), { a: 'Python' })
  assert.deepEqual(readModes('{bad', {}), {})
})
test('every registered language can be loaded and parse a document', async () => {
  assert.ok(catalog.length >= 144)
  assert.equal(new Set(catalog.map((d) => d.name)).size, catalog.length)
  for (const d of catalog) {
    const support = await d.load()
    assert.equal(support.language.parser.parse('sample\n').length, 7, d.name)
  }
})
test('outline positions come from the parsed program, ignoring comments', async () => {
  for (const [language, code, expected] of [
    ['Python', '# def fake():\nclass View:\n  def render(self): pass', ['View', 'render']],
    ['Rust', '// fn fake()\nstruct View {}\nfn new() {}', ['View', 'new']],
    ['Java', '// ignored\nclass App { void run() {} }', ['App', 'run']],
    ['Go', 'package main\nfunc main() {}', ['main']],
    ['Vue', '<!-- <fake> -->\n<script>function run(){}</script>', ['script', 'run']],
  ] as const) {
    const entries = outline(await syntax(language)!.load(), code)
    assert.deepEqual(
      entries.map((e) => e.name),
      expected,
    )
    assert.equal(entries[0].line, 2)
  }
})
test('disk and copy import handle new formats and reject binary, key and prototype paths', async (t) => {
  const dir = await mkdtemp('./.test-polyglot-')
  t.after(() => rm(dir, { recursive: true, force: true }))
  const inputs = {
    'main.py': 'print(1)\r\n',
    run: '#!/bin/bash\necho hi',
    'app.zzz': 'تست',
    'Widget.svelte': '<button>hi</button>',
  }
  const files = {
    ...inputs,
    'data.xyz': 'abc\x01',
    'a.exe': 'x',
    'credentials.json': '{}',
    'key.other': '-----BEGIN PRIVATE KEY-----\n',
    '.env': 'x',
    constructor: 'no',
    __proto__: 'x',
  }
  for (const [name, body] of Object.entries(files)) await writeFile(join(dir, name), body)
  await writeFile(join(dir, 'bogus'), Buffer.from([0xff, 0x80]))
  const root = await ProjectRoot.select(dir)
  assert.deepEqual((await root.scan()).files, inputs)
  await root.save('main.py', inputs['main.py'], 'print(2)\r\n')
  assert.equal(await readFile(join(dir, 'main.py'), 'utf8'), 'print(2)\r\n')
  await assert.rejects(root.save('main.py', inputs['main.py'], 'changed'))
  const copies = await importCopies(Object.entries(files).map(([key, value]) => new File([value], key)))
  assert.deepEqual({ ...copies.files }, inputs)
  const exported = unzipSync(archiveCopies(copies.files))
  for (const [key, value] of Object.entries(inputs)) assert.equal(strFromU8(exported[key]), value)
  assert.ok(!accepted('__proto__') && !validText('bad\0'))
})
