import { useRef, useLayoutEffect, useImperativeHandle, type Ref } from 'react'
import { EditorState, Transaction, Annotation } from '@codemirror/state'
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
  completionKeymap,
  closeBrackets,
  closeBracketsKeymap,
  type CompletionContext,
} from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { searchKeymap } from '@codemirror/search'
import { isScript, type Query } from '../core/model'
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
export type EditorHandle = { jump: (line: number, offset?: number) => void; focus: () => void }
type Props = {
  ref: Ref<EditorHandle>
  path: string
  text: string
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
  useImperativeHandle(props.ref, () => ({ jump, focus: () => view.current?.focus() }))
  useLayoutEffect(() => {
    const { path, text } = latest.current
    const lang = isScript(path)
      ? javascript({ jsx: path.endsWith('x'), typescript: /\.tsx?$/.test(path) })
      : path.endsWith('.json')
        ? json()
        : path.endsWith('.css')
          ? css()
          : markdown()
    const complete = async (c: CompletionContext) => {
      const word = c.matchBefore(/[\w$]*/)
      if (!word || (!c.explicit && !word.text && !c.matchBefore(/\.$/))) return null
      const names = await latest.current.complete({ type: 'complete', path, pos: c.pos })
      return { from: word.from, options: names.map((label) => ({ label })), validFor: /^[\w$]*$/ }
    }
    const go = (type: 'references' | 'definition') => (v: EditorView) => {
      latest.current.navigate({ type, path, pos: v.state.selection.main.head })
      return true
    }
    const v = new EditorView({
      parent: container.current!,
      state: EditorState.create({
        doc: text,
        extensions: [
          lineNumbers(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          drawSelection(),
          history(),
          bracketMatching(),
          indentOnInput(),
          closeBrackets(),
          lang,
          syntaxHighlighting(style),
          EditorView.contentAttributes.of({ 'aria-label': 'Edit ' + path, spellcheck: 'false' }),
          EditorState.tabSize.of(2),
          autocompletion(isScript(path) ? { override: [complete] } : {}),
          keymap.of([
            { key: 'F12', run: go('definition') },
            { key: 'Shift-F12', run: go('references') },
            ...completionKeymap,
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...searchKeymap,
            ...historyKeymap,
            indentWithTab,
          ]),
          EditorView.updateListener.of((u) => {
            const cur = latest.current
            if (u.docChanged && !u.transactions.some((tr) => tr.annotation(sync))) {
              const value = u.state.doc.toString()
              if (!cur.text.includes('\r')) cur.onChange(value)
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
                cur.onChange(mapped + cur.text.slice(last))
              }
            }
            if (u.view.hasFocus && (u.selectionSet || u.focusChanged || u.docChanged)) {
              const pos = u.state.selection.main.head,
                l = u.state.doc.lineAt(pos)
              cur.onCursor(
                l.number,
                pos - l.from + 1,
                pos + (cur.text.includes('\r\n') ? l.number - 1 : 0),
              )
            }
          }),
        ],
      }),
    })
    view.current = v
    jump(latest.current.line ?? 1, undefined, false)
    return () => {
      v.destroy()
      view.current = null
    }
  }, [props.path])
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
