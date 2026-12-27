import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { useSharedActions } from '@/features/team/useShared'
import { RevealLines } from '@/shared/motion/RevealLines'
import type { Emit, Shell, ShellLine } from './shell'

const LONGEST_LINE = 1000
const KEPT_LINES = 600

/**
 * A terminal window. In a team room both learners type into the same machine.
 * `board` is an optional picture of that machine above the window. Its buttons call `type`, so a click and a typed command are the same thing.
 */
export function LabShell({ create, emit, board }: { create: () => Shell; emit: Emit; board?: (type: (line: string) => void) => ReactNode }) {
  const [shell] = useState(create)
  const [lines, setLines] = useState<Array<ShellLine & { by?: string }>>([{ text: shell.banner, tone: 'ok' }])
  const [input, setInput] = useState('')
  const [history, setHistory] = useState<string[]>([])
  const [historyIndex, setHistoryIndex] = useState<number | null>(null)
  /** The machine's own memory. It must not wait for React, because many commands can arrive at once. */
  const typed = useRef<string[]>([])
  const outputRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const output = outputRef.current
    if (output) output.scrollTop = output.scrollHeight
  }, [lines])

  const send = useSharedActions('shell', ({ line }, { by }) => {
    if (typeof line !== 'string' || !line.trim() || line.length > LONGEST_LINE) return
    const prompt = shell.prompt()
    const before = typed.current
    typed.current = [...before, line]
    setHistory(typed.current)
    if (line === 'clear') { setLines([]); emit('cmd:clear'); return }
    let output: ShellLine[]
    // The line may come from the teammate's browser: whatever it is, it must not stop this page.
    try { output = shell.run(line, emit, before).filter(item => typeof item.text === 'string') } catch { output = [{ text: 'This command could not run.', tone: 'error' }] }
    setLines(current => [...current.slice(-KEPT_LINES), { prompt, text: line, by }, ...output])
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = input.trim()
    if (!value) return
    setHistoryIndex(null)
    setInput('')
    send({ line: value })
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowUp' && history.length) {
      event.preventDefault()
      const next = historyIndex === null ? history.length - 1 : Math.max(0, historyIndex - 1)
      setHistoryIndex(next)
      setInput(history[next])
    } else if (event.key === 'ArrowDown' && historyIndex !== null) {
      event.preventDefault()
      const next = historyIndex + 1
      if (next >= history.length) { setHistoryIndex(null); setInput('') } else { setHistoryIndex(next); setInput(history[next]) }
    } else if (event.key === 'Tab') {
      event.preventDefault()
      const { input: completed, options } = shell.complete(input)
      if (completed !== undefined) setInput(completed)
      else if (options.length) setLines(current => [...current, { prompt: shell.prompt(), text: input }, { text: options.join('  ') }])
    } else if (event.key === 'l' && event.ctrlKey) {
      event.preventDefault()
      setLines([])
    }
  }

  /** A tool that was tapped starts the line; the learner still finishes it. */
  function pick(tool: string) {
    setInput(`${tool} `)
    inputRef.current?.focus()
  }

  return (
    <>
    {board?.(line => send({ line }))}
    <div className="room-terminal always-dark" aria-label={shell.label} onClick={() => { if (!window.getSelection()?.toString()) inputRef.current?.focus() }}>
      <header><span className="terminal-lights"><i /><i /><i /></span><b>{shell.title()}</b><span>isolated sandbox</span></header>
      <div className="terminal-output" ref={outputRef} aria-live="polite">
        {lines.map((line, index) => (
          <div key={index} className={line.tone ? `term-${line.tone}` : undefined}>
            {line.prompt ? <div>{line.by && <span className="term-by">{line.by}</span>}<span className="term-prompt">{line.prompt}</span> {line.text}</div> : line.text && <pre><RevealLines text={line.text} /></pre>}
          </div>
        ))}
      </div>
      <div className="terminal-tools" role="group" aria-label="Tools in this lab">{['help', ...shell.tools].map(tool => <button type="button" key={tool} onClick={() => tool === 'help' ? send({ line: 'help' }) : pick(tool)}>{tool}</button>)}</div>
      <form onSubmit={submit}>
        <label className="visually-hidden" htmlFor="terminal-command">Terminal command</label>
        <span className="term-prompt">{shell.prompt()}</span>
        <input id="terminal-command" className="lab-shell-input" ref={inputRef} value={input} maxLength={LONGEST_LINE} onChange={event => setInput(event.target.value)} onKeyDown={onKeyDown} autoComplete="off" autoCapitalize="off" spellCheck={false} />
        <button type="submit">Run</button>
      </form>
    </div>
    </>
  )
}
