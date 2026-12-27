import { useId } from 'react'
import { Link } from 'react-router-dom'
import { logoInside } from './logo/logo'
import './logo/logo.css'

/** The logo: a burning black hole with a V and a v locked together. Its fire turns, and flares up on hover. Colours follow the theme. */
export function LogoMark() {
  // The drawing is our own fixed text from logo.ts, never something a person typed.
  const id = `logo${useId().replace(/\W/g, '')}`
  return <svg className="brand-mark always-dark" viewBox="0 0 64 64" aria-hidden="true" dangerouslySetInnerHTML={{ __html: logoInside(id) }} />
}

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="Vacuum in the Void home">
      <LogoMark />
      <span><b>Vacuum</b><small>in the Void</small></span>
    </Link>
  )
}
