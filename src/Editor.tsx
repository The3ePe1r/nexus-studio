import { useRef, useLayoutEffect, useImperativeHandle, type Ref } from 'react'
import { Compartment, EditorState, Transaction, Annotation, StateEffect } from '@codemirror/state'
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
} from '@codemirror/view'
import { HighlightStyle, syntaxHighlighting, bracketMatching, indentOnInput } from '@codemirror/language'
import { tags as t } from '@lezer/highlight'
import { javascript } from '@codemirror/lang-javascript'
import { json } from '@codemirror/lang-json'
import { css } from '@codemirror/lang-css'
import { markdown } from '@codemirror/lang-markdown'
import {
  autocompletion,
  completeAnyWord,
  completionKeymap,
  closeBrackets,
  closeBracketsKeymap,
  type CompletionContext,
} from '@codemirror/autocomplete'
import {
  undo,
  redo,
  indentLess,
  indentMore,
  cursorCharLeft,
  cursorCharRight,
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands'
import { openSearchPanel, searchKeymap } from '@codemirror/search'
import { isScript, type Query } from '../core/model'
import { syntax } from '../core/syntax'
import { sourceOffset } from '../core/navigation'
export type ViewCache = Map<
  string,
  { state: EditorState; path: string; scroll: ReturnType<EditorView['scrollSnapshot']> }
>
const sync = Annotation.define<boolean>()
const style = HighlightStyle.define([
  {
    tag: [t.keyword, t.modifier, t.controlKeyword, t.definitionKeyword, t.operatorKeyword],
    color: 'var(--purple)',
  },
  { tag: [t.string, t.special(t.string), t.regexp], color: 'var(--green)' },
  { tag: [t.typeName, t.className, t.namespace, t.standard(t.variableName)], color: 'var(--blue)' },
  { tag: [t.bool, t.number, t.null, t.atom, t.self], color: 'var(--orange)' },
  {
    tag: [
      t.function(t.variableName),
      t.function(t.propertyName),
      t.definition(t.function(t.variableName)),
    ],
    color: 'var(--yellow)',
  },
  { tag: [t.variableName, t.propertyName], color: 'var(--ink)' },
  { tag: [t.definition(t.variableName), t.attributeName], color: 'var(--cyan)' },
  { tag: [t.tagName], color: 'var(--pink)' },
  { tag: [t.bracket, t.punctuation, t.operator], color: 'var(--punct)' },
  { tag: [t.comment, t.meta], color: 'var(--muted)', fontStyle: 'italic' },
  { tag: t.heading, color: 'var(--accent)', fontWeight: 'bold' },
])
export type EditorHandle = {
  jump: (line: number, offset?: number, focus?: boolean) => void
  focus: () => void
  key: (k: string) => void
  reveal: () => void
}
type Props = {
  id: string
  cache: ViewCache
  ref: Ref<EditorHandle>
  path: string
  mode: string
  note: (s: string) => void
  text: string
  compact: boolean
  dark: boolean
  line?: number
  onChange: (v: string) => void
  onCursor: (line: number, col: number, pos: number) => void
  complete: (q: Query) => Promise<string[]>
  navigate: (q: Query) => void
}
export function Editor(props: Props) {
  const container = useRef<HTMLDivElement>(null),
    view = useRef<EditorView>(null),
    latest = useRef(props)
  latest.current = props
  function jump(line: number, offset?: number, focus = true) {
    const v = view.current
    if (!v) return
    const anchor =
      offset ?? v.state.doc.line(Math.max(1, Math.min(Math.floor(line) || 1, v.state.doc.lines))).from
    if (focus) v.focus()
    v.dispatch({ selection: { anchor: Math.min(anchor, v.state.doc.length) }, scrollIntoView: true })
  }
  function key(k: string) {
    const v = view.current
    if (!v || v.composing) return
    const cmds: Record<string, (view: EditorView) => boolean> = {
      undo,
      redo,
      indent: indentMore,
      outdent: indentLess,
      left: cursorCharLeft,
      right: cursorCharRight,
    }
    if (k === 'find') {
      openSearchPanel(v)
      return
    }
    v.focus()
    if (cmds[k]) {
      cmds[k](v)
      return
    }
    const { from, to } = v.state.selection.main
    const wrap = ['()', '{}', '[]', '<>', '""', "''", '``'].includes(k)
    const insert = wrap ? k[0] + v.state.sliceDoc(from, to) + k[1] : k
    v.dispatch({
      changes: { from, to, insert },
      selection: wrap ? { anchor: from + 1, head: to + 1 } : { anchor: from + insert.length },
      scrollIntoView: true,
      userEvent: 'input.type',
    })
  }
  useImperativeHandle(props.ref, () => ({
    jump,
    key,
    focus: () => view.current?.focus(),
    reveal: () => {
      const v = view.current
      if (v?.hasFocus)
        v.dispatch({
          effects: EditorView.scrollIntoView(v.state.selection.main.head, { y: 'nearest', yMargin: 24 }),
        })
    },
  }))
  useLayoutEffect(() => {
    const { path, text, id, cache } = latest.current
    const { mode } = latest.current
    const slot = new Compartment()
    const lang = ['JSX', 'TSX', 'JavaScript', 'TypeScript'].includes(mode)
      ? javascript({ jsx: mode.endsWith('X'), typescript: mode === 'TSX' || mode === 'TypeScript' })
      : mode === 'JSON'
        ? json()
        : mode === 'CSS'
          ? css()
          : mode === 'Markdown'
            ? markdown()
            : undefined
    const deferred = lang ? undefined : syntax(mode)
    const complete = async (c: CompletionContext) => {
      const word = c.matchBefore(/[\w$]*/)
      if (!word || (!c.explicit && !word.text && !c.matchBefore(/\.$/))) return null
      const names = await latest.current.complete({
        type: 'complete',
        path,
        pos: sourceOffset(latest.current.text, c.pos),
      })
      return { from: word.from, options: names.map((label) => ({ label })), validFor: /^[\w$]*$/ }
    }
    const go = (type: 'references' | 'definition') => (v: EditorView) => {
      latest.current.navigate({
        type,
        path,
        pos: sourceOffset(latest.current.text, v.state.selection.main.head),
      })
      return true
    }
    const extensions = [
      lineNumbers(),
      highlightActiveLine(),
      highlightActiveLineGutter(),
      drawSelection(),
      history(),
      bracketMatching(),
      indentOnInput(),
      closeBrackets(),
      slot.of(lang ?? []),
      EditorState.languageData.of(() => (isScript(path) ? [] : [{ autocomplete: completeAnyWord }])),
      ...(latest.current.compact ? [EditorView.lineWrapping] : []),
      syntaxHighlighting(style),
      EditorView.contentAttributes.of({
        'aria-label': 'Edit ' + path,
        spellcheck: 'false',
        autocapitalize: 'off',
        autocomplete: 'off',
        autocorrect: 'off',
        translate: 'no',
      }),
      EditorState.tabSize.of(2),
      autocompletion(isScript(path) ? { override: [complete] } : {}),
      keymap.of([
        ...(isScript(path)
          ? [
              { key: 'F12', run: go('definition') },
              { key: 'Shift-F12', run: go('references') },
            ]
          : []),
        ...completionKeymap,
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...searchKeymap,
        ...historyKeymap,
        indentWithTab,
      ]),
      EditorView.updateListener.of((u) => {
        const cur = latest.current
        let raw = cur.text
        if (u.docChanged && !u.transactions.some((tr) => tr.annotation(sync))) {
          const value = u.state.doc.toString()
          if (!cur.text.includes('\r')) raw = value
          else {
            // CodeMirror uses LF internally. Preserve original bytes outside edited ranges.
            const crlf = [...cur.text.matchAll(/\r\n/g)].map((m, i) => m.index - i)
            const offset = (pos: number) => pos + crlf.filter((at) => at < pos).length
            let mapped = '',
              last = 0
            const eol = crlf.length ? '\r\n' : '\r'
            u.changes.iterChanges((from, to, _a, _b, inserted) => {
              mapped +=
                cur.text.slice(last, offset(from)) + inserted.sliceString(0, inserted.length, eol)
              last = offset(to)
            })
            raw = mapped + cur.text.slice(last)
          }
          cur.onChange(raw)
        }
        if (u.view.hasFocus && (u.selectionSet || u.focusChanged || u.docChanged)) {
          const pos = u.state.selection.main.head,
            l = u.state.doc.lineAt(pos)
          cur.onCursor(l.number, pos - l.from + 1, sourceOffset(raw, pos))
        }
      }),
    ]
    // A view can be temporarily absent at semantic zoom levels, or outside the
    // viewport. Never restore an older document over edits in another view.
    const cached = cache.get(id)
    cache.delete(id)
    const reuse = cached?.path === path && cached.state.doc.toString() === text.replace(/\r\n?/g, '\n')
    const state = reuse
      ? cached.state.update({ effects: StateEffect.reconfigure.of(extensions) }).state
      : EditorState.create({ doc: text, extensions })
    const v = new EditorView({
      parent: container.current!,
      state,
      scrollTo: reuse ? cached.scroll : undefined,
    })
    view.current = v
    deferred
      ?.load()
      .then((support) => {
        if (view.current === v) v.dispatch({ effects: slot.reconfigure(support) })
      })
      .catch(() => {
        if (view.current === v)
          latest.current.note('Could not load ' + mode + ' highlighting. Editing as plain text.')
      })
    if (!reuse) jump(latest.current.line ?? 1, undefined, false)
    return () => {
      // Retain undo, selection and scroll but release UI listeners, tooltips and language services.
      const state = v.state.update({ effects: StateEffect.reconfigure.of([history()]) }).state
      cache.set(id, { state, path, scroll: v.scrollSnapshot() })
      if (cache.size > 32) cache.delete(cache.keys().next().value!)
      v.destroy()
      view.current = null
    }
  }, [props.path, props.id, props.cache, props.mode, props.compact])
  useLayoutEffect(() => {
    const v = view.current!,
      next = props.text.replace(/\r\n?/g, '\n'),
      prev = v.state.doc.toString()
    if (next === prev) return
    let i = 0,
      end = 0
    while (i < Math.min(next.length, prev.length) && next[i] === prev[i]) i++
    while (
      end < Math.min(next.length, prev.length) - i &&
      next[next.length - end - 1] === prev[prev.length - end - 1]
    )
      end++
    v.dispatch({
      changes: { from: i, to: prev.length - end, insert: next.slice(i, next.length - end) },
      annotations: [sync.of(true), Transaction.addToHistory.of(false)],
    })
  }, [props.text])
  return <div ref={container} className="editor-host" />
}
