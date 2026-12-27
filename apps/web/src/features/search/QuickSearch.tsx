import { BookOpen, CornerDownLeft, FlaskConical, FolderSearch, MessageCircleQuestion, NotebookText, PawPrint, Quote, Search, type LucideIcon } from 'lucide-react'
import { useEffect, useEffectEvent, useMemo, useRef, useState, type KeyboardEvent as KeyPress } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Page } from '@/app/pages'
import { openReko } from '@/features/reko/rekoState'
import { choosePet, pets, usePetPossible } from '@/shared/pet/petChoice'
import { switchTheme } from '@/shared/theme/switchTheme'
import { useTheme } from '@/shared/theme/theme'
import type { Entry, Found, Kind, Library } from './entries'
import { pieces } from './match'
import './search.css'

const icons: Partial<Record<Kind, LucideIcon>> = { Lab: FlaskConical, Lesson: BookOpen, Case: FolderSearch, Guide: NotebookText, Word: Quote, Pet: PawPrint }
/** Shown before anything is typed. */
const STARTERS = ['/practice', '/battle', '/engine', '/guides', '/networks', '/mission', '/experts']
const RECENT_KEY = 'vitv-search'
const isMac = /mac|iphone|ipad/i.test(navigator.platform)
const writes = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
const loadEntries = () => import('./entries')

function readRecent(): string[] {
  try { const saved: unknown = JSON.parse(window.sessionStorage.getItem(RECENT_KEY) ?? '[]'); return Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : [] } catch { return [] }
}

/** The search button in the top bar, and the window that opens with Ctrl+K or /. */
export function QuickSearch({ pages }: { pages: Page[] }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)

  function show() { dialog.current?.showModal(); setOpen(true) }
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const wanted = (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) || (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !writes(event.target))
    if (!wanted) return
    if (open) { if (event.key !== '/') { event.preventDefault(); dialog.current?.close() } return }
    if (document.querySelector('dialog[open]')) return
    event.preventDefault()
    show()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [])

  return (
    <>
      <button type="button" className="search-button" aria-label="Search the whole site" aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'} title={`Search (${isMac ? '⌘' : 'Ctrl+'}K)`} onPointerEnter={() => void loadEntries().catch(() => undefined)} onClick={show}>
        <Search size={17} /><span>Search</span><kbd>{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      <dialog ref={dialog} className="search" aria-label="Search the whole site" onClose={() => setOpen(false)} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
        {open && <SearchPanel pages={pages} close={() => dialog.current?.close()} />}
      </dialog>
    </>
  )
}

function SearchPanel({ pages, close }: { pages: Page[]; close: () => void }) {
  const navigate = useNavigate()
  const theme = useTheme()
  const petPossible = usePetPossible()
  const list = useRef<HTMLUListElement>(null)
  const [library, setLibrary] = useState<(Library & { find: (query: string) => Found[] }) | null>(null)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  useEffect(() => {
    let here = true
    loadEntries().then(module => {
      if (!here) return
      const made = module.libraryOf(pages, petPossible ? pets : [])
      setLibrary({ ...made, find: text => module.find(made, text) })
    }, () => { if (here) setFailed(true) })
    return () => { here = false }
  }, [pages, petPossible])

  const typed = query.trim()
  const { found, lately } = useMemo((): { found: Found[]; lately: number } => {
    if (!library) return { found: [], lately: 0 }
    if (typed) return { found: library.find(typed), lately: 0 }
    const byId = new Map(library.entries.map(entry => [entry.id, entry]))
    const recent = readRecent().filter(id => byId.has(id))
    return { found: [...recent, ...STARTERS.filter(id => !recent.includes(id))].map(id => ({ entry: byId.get(id)!, marks: [] })), lately: recent.length }
  }, [library, typed])
  // REKo takes real questions, and everything that the search does not know.
  const canAsk = library !== null && typed.length > 2 && (!found.length || typed.includes(' '))
  const count = found.length + (canAsk ? 1 : 0)
  const chosen = Math.min(active, count - 1)

  function pick(index: number, from?: { x: number; y: number }) {
    if (index < 0) return
    close()
    if (index === found.length) return openReko(typed)
    const { entry } = found[index]
    if (entry.theme) { if (entry.theme.id !== theme.id) switchTheme(entry.theme, from ?? { x: window.innerWidth / 2, y: window.innerHeight / 3 }); return }
    if (entry.pet) return choosePet(entry.pet)
    try { window.sessionStorage.setItem(RECENT_KEY, JSON.stringify([entry.id, ...readRecent().filter(id => id !== entry.id)].slice(0, 4))) } catch { /* Only the short list is lost. */ }
    navigate(entry.to!)
  }
  function onKeyDown(event: KeyPress) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') { event.preventDefault(); pick(chosen); return }
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (!step || !count) return
    event.preventDefault()
    const next = (chosen + step + count) % count
    setActive(next)
    list.current?.querySelectorAll('[role="option"]')[next]?.scrollIntoView({ block: 'nearest' })
  }

  const option = (index: number) => ({
    id: `search-${index}`, role: 'option', 'aria-selected': index === chosen,
    onPointerMove: () => { if (index !== active) setActive(index) },
    onClick: (event: { clientX: number; clientY: number }) => pick(index, { x: event.clientX, y: event.clientY }),
  })

  return (
    <div className="search-panel">
      <div className="search-field">
        <Search size={19} />
        <input autoFocus type="text" role="combobox" value={query} maxLength={80} placeholder="Search labs, pages, words, themes" aria-label="Search" aria-expanded={count > 0} aria-controls="search-list" aria-activedescendant={count ? `search-${chosen}` : undefined} autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go" onChange={event => { setQuery(event.target.value); setActive(0); list.current?.scrollTo(0, 0) }} onKeyDown={onKeyDown} />
        <button type="button" onClick={close}>Esc</button>
      </div>
      <ul id="search-list" role="listbox" aria-label="Results" ref={list}>
        {found.map(({ entry, marks }, i) => (
          <li key={entry.id} {...option(i)} data-head={typed ? undefined : i === 0 && lately ? 'Opened lately' : i === lately ? 'Go to' : undefined}>
            <Picture entry={entry} />
            <span><b>{pieces(entry.title, marks).map((piece, at) => piece.found ? <mark key={at}>{piece.text}</mark> : piece.text)}</b><small>{entry.text}</small></span>
            <em className={entry.kind === 'Word' ? 'whole' : undefined}>{entry.theme?.id === theme.id ? 'In use' : entry.note}</em>
          </li>
        ))}
        {canAsk && <li {...option(found.length)} className="search-ask"><i><MessageCircleQuestion size={18} /></i><span><b>Ask REKo</b><small>“{typed}”</small></span><em>Raccoon</em></li>}
      </ul>
      {failed && <p className="search-empty">The search could not load. Check your connection and open it again.</p>}
      {library && typed && !found.length && <p className="search-empty">Nothing here is called “{typed}”. Try one word, such as <button type="button" onClick={() => { setQuery('firewall'); setActive(0) }}>firewall</button>.</p>}
      <p className="visually-hidden" role="status">{typed && library ? `${found.length} result${found.length === 1 ? '' : 's'}` : ''}</p>
      <footer aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> choose</span><span><kbd><CornerDownLeft size={11} /></kbd> open</span><span><kbd>/</kbd> opens this search</span></footer>
    </div>
  )
}

function Picture({ entry }: { entry: Entry }) {
  if (entry.theme) return <i className="search-swatch" style={{ background: `linear-gradient(135deg, ${entry.theme.accent} 50%, ${entry.theme.accent2} 50%)` }} />
  const Icon = entry.page?.icon ?? icons[entry.kind] ?? Search
  return <i><Icon size={18} /></i>
}
