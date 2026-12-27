import { Check, Palette } from 'lucide-react'
import { choosePet, pets, usePetChoice, usePetPossible } from '@/shared/pet/petChoice'
import { letRekoWalk, showReko, useReko } from '@/features/reko/rekoState'
import { useDismiss } from '@/shared/useDismiss'
import { switchTheme } from './switchTheme'
import { setStillBackground, themes, useStillBackground, useTheme } from './theme'

/** Palette button in the top bar. */
export function ThemePicker() {
  const active = useTheme()
  const still = useStillBackground()
  const pet = usePetChoice()
  const petPossible = usePetPossible()
  const { shown: rekoShown, walks: rekoWalks } = useReko()
  const { open, setOpen, rootRef, buttonRef } = useDismiss()
  return (
    <div className="popover-root" ref={rootRef}>
      <button type="button" className="round-button" ref={buttonRef} aria-expanded={open} aria-controls="theme-menu" aria-label="Change colour theme" title="Colour theme" onClick={() => setOpen(value => !value)}><Palette size={17} /></button>
      {open && (
        <div className="popover theme-menu" id="theme-menu" role="group" aria-label="Colour theme">
          <div className="theme-list">
            {themes.map(theme => (
              <button
                type="button"
                key={theme.id}
                aria-pressed={active.id === theme.id}
                onClick={event => {
                  const box = event.currentTarget.getBoundingClientRect()
                  if (active.id !== theme.id) switchTheme(theme, { x: box.left + 20, y: box.top + box.height / 2 })
                }}
              >
                <span className="theme-swatch" style={{ background: `linear-gradient(135deg, ${theme.accent} 50%, ${theme.accent2} 50%)` }} />
                {theme.name}
                {active.id === theme.id && <Check size={15} />}
              </button>
            ))}
          </div>
          {active.scene && (
            <label className="theme-still">
              <input type="checkbox" checked={!still} onChange={event => setStillBackground(!event.target.checked)} />
              Moving background
            </label>
          )}
          {petPossible && (
            <fieldset className="theme-pets">
              <legend>Pet that follows your mouse</legend>
              {pets.map(({ id, name, kind }) => <label key={id}><input type="radio" name="pet" checked={pet === id} onChange={() => choosePet(id)} />{name}<small>{kind}</small></label>)}
              <label><input type="radio" name="pet" checked={pet === 'off'} onChange={() => choosePet('off')} />None</label>
            </fieldset>
          )}
          <label className="theme-still">
            <input type="checkbox" checked={rekoShown} onChange={event => showReko(event.target.checked)} />
            REKo, raccoon helper
          </label>
          {rekoShown && (
            <label className="theme-still theme-sub">
              <input type="checkbox" checked={rekoWalks} onChange={event => letRekoWalk(event.target.checked)} />
              REKo walks around
            </label>
          )}
        </div>
      )}
    </div>
  )
}
