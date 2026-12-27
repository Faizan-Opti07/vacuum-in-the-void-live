/*
 * Chrome can print links into a PDF, but no form fields. So the page has links to a made-up address
 * where a field should be, and this file replaces each of them with a real field in the same place.
 *
 * It uses the update that the PDF format has for this: new versions of a few objects are added at the
 * end of the file, and everything before them stays as it was.
 */
type Kind = 'tick' | 'note' | 'line' | 'cover'
const HOST = 'https://field.invalid/'
export const fieldUrl = (kind: Kind, name: string, label: string) => `${HOST}${kind}/${name}/${encodeURIComponent(label)}`

const text = (value: string) => `(${value.replace(/[\\()]/g, '\\$&').replace(/[‘’]/g, "'").replace(/[^\x20-\x7e]/g, ' ')})`

/*
 * The answers are covered only when the PDF program runs this script. In every other program
 * (many phones, printed pages) the covers stay hidden, so nobody is locked out.
 */
const coverUp = `for (var i = 1; i <= 3; i++) { var c = this.getField("cover" + i); if (c) c.display = display.noPrint; }`
const uncover = (n: string) => `if (this.getField("tried${n}").value == "Off" && String(this.getField("note${n}").value).length < 12) app.alert("Try task ${n} in the lab first. Then write what you tried, or tick 'I tried it', on page 3.", 1); else event.target.display = display.hidden;`

export interface CoverStyle { ink: [number, number, number] }

export function addFields(pdf: Buffer, style: CoverStyle): Buffer {
  const file = pdf.toString('latin1')
  const trailer = file.slice(file.lastIndexOf('trailer'))
  const size = Number(/\/Size (\d+)/.exec(trailer)![1])
  const root = Number(/\/Root (\d+) 0 R/.exec(trailer)![1])
  const info = /\/Info (\d+ 0 R)/.exec(trailer)?.[1]
  const previous = Number(/startxref\s+(\d+)/.exec(trailer)![1])

  const objects = new Map<number, string>()
  let next = size
  const add = (body: string) => { objects.set(next, body); return next++ }
  const picture = (w: number, h: number, draw: string, resources = '') => `<</Type /XObject /Subtype /Form /BBox [0 0 ${w} ${h}] /Resources <<${resources}>> /Length ${draw.length}>>\nstream\n${draw}\nendstream`

  const sans = add('<</Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding>>')
  const bold = add('<</Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding>>')
  const signs = add('<</Type /Font /Subtype /Type1 /BaseFont /ZapfDingbats>>')
  const ink = style.ink.map(value => (value / 255).toFixed(3)).join(' ')

  const fields: number[] = []
  for (const match of file.matchAll(/(\d+) 0 obj\n(<<\/Type \/Annot\n(?:(?!endobj)[\s\S])*?\/URI \(https:\/\/field\.invalid\/(\w+)\/(\w+)\/((?:\\.|[^)\\])*)\)(?:(?!endobj)[\s\S])*?)\nendobj/g)) {
    const [, id, body, kind, name, label] = match
    if (kind === 'full') throw new Error(`Page ${name} of the guide is too full. Shorten its text.`)
    const rect = /\/Rect \[([^\]]+)\]/.exec(body)![1]
    const [left, bottom, right, top] = rect.split(' ').map(Number)
    const [w, h] = [right - left, top - bottom]
    const parent = /\/StructParent \d+/.exec(body)?.[0] ?? ''
    const about = text(decodeURIComponent(label.replace(/\\(.)/g, '$1')))
    const common = `<</Type /Annot /Subtype /Widget /Rect [${rect}] ${parent} /TU ${about}`
    let field: string
    if (kind === 'tick') {
      const on = add(picture(w, h, `/Tx BMC q BT ${ink} rg /ZaDb ${(h * .95).toFixed(1)} Tf ${(w * .12).toFixed(1)} ${(h * .18).toFixed(1)} Td (4) Tj ET Q EMC`, `/Font <</ZaDb ${signs} 0 R>>`))
      const off = add(picture(w, h, '/Tx BMC EMC'))
      field = `${common} /F 4 /FT /Btn /T ${text(name)} /V /Off /AS /Off /MK <</CA (4)>> /DA (/ZaDb 0 Tf ${ink} rg) /AP <</N <</Yes ${on} 0 R /Off ${off} 0 R>>>>>>`
    } else if (kind === 'cover') {
      const words = `Tried it? Click to open answer ${name}`
      const x = Math.max(8, w / 2 - words.length * 3.55)
      const front = add(picture(w, h, `q ${ink} rg 0 0 ${w.toFixed(1)} ${h.toFixed(1)} re f 1 1 1 rg BT /HeBo 14 Tf ${x.toFixed(1)} ${(h / 2 - 5).toFixed(1)} Td ${text(words)} Tj ET Q`, `/Font <</HeBo ${bold} 0 R>>`))
      field = `${common} /F 2 /FT /Btn /Ff 65536 /T (cover${name}) /H /N /MK <</BG [${ink}] /CA ${text(words)}>> /DA (/HeBo 14 Tf 1 1 1 rg) /AP <</N ${front} 0 R>> /A <</S /JavaScript /JS ${text(uncover(name))}>>>>`
    } else {
      const blank = add(picture(w, h, '/Tx BMC EMC'))
      field = `${common} /F 4 /FT /Tx ${kind === 'note' ? '/Ff 4096 ' : ''}/T ${text(kind === 'note' ? `note${name}` : name)} /V () /DA (/Helv ${kind === 'note' ? 10 : 12} Tf 0.09 0.11 0.15 rg) /AP <</N ${blank} 0 R>>>>`
    }
    objects.set(Number(id), field)
    fields.push(Number(id))
  }
  if (!fields.length) throw new Error('No places for form fields were found in the PDF.')

  const script = add(`<</S /JavaScript /JS ${text(coverUp)}>>`)
  const form = add(`<</Fields [${fields.map(id => `${id} 0 R`).join(' ')}] /DR <</Font <</Helv ${sans} 0 R /HeBo ${bold} 0 R /ZaDb ${signs} 0 R>>>> /DA (/Helv 10 Tf 0 g)>>`)
  const catalog = new RegExp(`(?:^|\\n)${root} 0 obj\\n([\\s\\S]*?)>>\\nendobj`).exec(file)![1]
  if (catalog.includes('/Names')) throw new Error('The PDF already has a name list. pdfFields.ts has to add to it instead.')
  objects.set(root, `${catalog}\n/AcroForm ${form} 0 R /Names <</JavaScript <</Names [(covers) ${script} 0 R]>>>>>>`)

  let end = file.endsWith('\n') ? '' : '\n'
  const rows: string[] = []
  for (const [id, body] of [...objects].sort((a, b) => a[0] - b[0])) {
    rows.push(`${id} 1\n${String(file.length + end.length).padStart(10, '0')} 00000 n \n`)
    end += `${id} 0 obj\n${body}\nendobj\n`
  }
  const start = file.length + end.length
  end += `xref\n${rows.join('')}trailer\n<</Size ${next} /Root ${root} 0 R ${info ? `/Info ${info} ` : ''}/Prev ${previous}>>\nstartxref\n${start}\n%%EOF\n`
  return Buffer.concat([pdf, Buffer.from(end, 'latin1')])
}
