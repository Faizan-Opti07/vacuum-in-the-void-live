/*
 * Makes the PDF guide of every lab, in public/guides:
 *
 *   npm run guides            all labs
 *   npm run guides -- web-pentest live-firewall
 *
 * Needs Chrome or Chromium. Set CHROME to its path when it is not found.
 */
import { execFile, execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { renderToStaticMarkup } from 'react-dom/server'
import { labs, type Lab } from '@/features/labs/catalog/labs'
import { photoOf } from '@/features/labs/photos'
import { GuideSheet } from './GuideSheet'
import { addFields } from './pdfFields'

const web = resolve(import.meta.dirname, '../..')
const target = join(web, 'public/guides')
const inks: Record<Lab['tone'], [number, number, number]> = { lime: [74, 109, 5], cyan: [11, 101, 119], violet: [86, 54, 196], orange: [163, 68, 8], red: [176, 28, 48], green: [20, 105, 58] }

function findChrome() {
  const places = [process.env.CHROME, 'google-chrome', 'chromium', 'chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe']
  for (const place of places) {
    if (!place) continue
    try { if (process.platform !== 'win32') execFileSync(place, ['--version'], { stdio: 'ignore' }); else readFileSync(place); return place } catch { /* Try the next one. */ }
  }
  throw new Error('Chrome was not found. Set CHROME to its path.')
}

const data = (file: string, type: string) => `data:${type};base64,${readFileSync(join(web, file)).toString('base64')}`
const fonts = `
@font-face { font-family: 'DM Sans'; src: url(${data('public/fonts/dm-sans-latin.woff2', 'font/woff2')}); font-weight: 100 1000; }
@font-face { font-family: 'Space Mono'; src: url(${data('public/fonts/space-mono-400-latin.woff2', 'font/woff2')}); font-weight: 400; }
@font-face { font-family: 'Space Mono'; src: url(${data('public/fonts/space-mono-700-latin.woff2', 'font/woff2')}); font-weight: 700; }`
const css = fonts + readFileSync(join(web, 'src/features/labs/labCard.css'), 'utf8') + readFileSync(join(web, 'scripts/guides/sheet.css'), 'utf8')
/** A JPEG goes into a PDF as it is. Any other photo would become ten times bigger. */
const toJpeg = `for (const img of document.querySelectorAll('[data-photo]')) { const change = () => { img.onload = null; const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); img.src = c.toDataURL('image/jpeg', .74) }; if (img.complete && img.naturalWidth) change(); else img.onload = change }`

const layout = readFileSync(join(web, 'scripts/guides/layout.js'), 'utf8')

const wanted = process.argv.slice(2)
const unknown = wanted.filter(slug => !labs.some(lab => lab.slug === slug))
if (unknown.length) throw new Error(`No such lab: ${unknown.join(', ')}`)
const queue = labs.filter(lab => !wanted.length || wanted.includes(lab.slug))
const chrome = findChrome()
const work = mkdtempSync(join(tmpdir(), 'vitv-guides-'))
mkdirSync(target, { recursive: true })

async function make(lab: Lab, profile: string) {
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${lab.title} · lab guide</title><style>${css}</style><body>${renderToStaticMarkup(<GuideSheet lab={lab} photo={data(`public/photos/${photoOf(lab).file}.webp`, 'image/webp')} />)}<script>${toJpeg}\n${layout}</script></body></html>`
  const page = join(work, `${lab.slug}.html`)
  const pdf = join(work, `${lab.slug}.pdf`)
  writeFileSync(page, html)
  await promisify(execFile)(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-pdf-header-footer', '--generate-pdf-document-outline', `--user-data-dir=${profile}`, `--print-to-pdf=${pdf}`, pathToFileURL(page).href], { timeout: 60_000 })
  const done = addFields(readFileSync(pdf), { ink: inks[lab.tone] })
  writeFileSync(join(target, `${lab.slug}.pdf`), done)
  console.log(`${lab.slug}.pdf  ${Math.round(done.length / 1024)} KB`)
}

try {
  const waiting = [...queue]
  await Promise.all([1, 2, 3].map(async number => { for (let lab = waiting.shift(); lab; lab = waiting.shift()) await make(lab, join(work, `profile-${number}`)) }))
} finally { if (process.env.KEEP) console.log(work); else rmSync(work, { recursive: true, force: true }) }
