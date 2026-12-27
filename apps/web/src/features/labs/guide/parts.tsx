import {
  AlertTriangle, Bug, Cable, Clock3, Cloud, Code2, Database, Eye, FileText, Flag, Folder, Globe, HardDrive, Hash, KeyRound, Lock, Mail, MemoryStick, Monitor, Network, Router, Search, Server, ShieldCheck, SquareTerminal, User, Wrench,
  type LucideIcon,
} from 'lucide-react'
import type { GuideIcon, LabGuide } from './guides'
import type { Picture } from './play'

/* Pieces that the guide page and the PDF both draw. */

const icons: Record<GuideIcon, LucideIcon> = {
  alert: AlertTriangle, bug: Bug, cable: Cable, clock: Clock3, cloud: Cloud, code: Code2, data: Database, disk: HardDrive, eye: Eye, file: FileText, flag: Flag, folder: Folder, globe: Globe, hash: Hash,
  key: KeyRound, lock: Lock, mail: Mail, memory: MemoryStick, network: Network, pc: Monitor, router: Router, search: Search, server: Server, shield: ShieldCheck, terminal: SquareTerminal, user: User, wrench: Wrench,
}

export function Flow({ steps }: { steps: LabGuide['flow'] }) {
  return (
    <ol className="guide-flow">
      {steps.map(([icon, label, note]) => {
        const Icon = icons[icon]
        return <li key={label}><i><Icon size={24} aria-hidden="true" /></i><b>{label}</b><span>{note}</span></li>
      })}
    </ol>
  )
}

/** Cuts long output, so a guide shows what matters and the lab shows the rest. */
function shorten(output: string, most: number) {
  const lines = output.split('\n')
  return lines.length <= most + 1 ? output : `${lines.slice(0, most).join('\n')}\n… ${lines.length - most} more lines in the lab`
}

/** `most`: how many lines of output each command may show. */
export function PictureView({ picture, most = 24 }: { picture: Picture; most?: number }) {
  switch (picture.kind) {
    case 'screen': return (
      <div className="guide-screen always-dark"><header aria-hidden="true"><i /><i /><i /></header>
        <pre>{picture.lines.map(({ prompt, command, output }, index) => <div key={index}><span>{prompt}</span> <b>{command}</b>{output && `\n${shorten(output, most)}`}</div>)}</pre>
      </div>
    )
    case 'code': return (
      <div className="guide-screen guide-code always-dark"><header><i /><i /><i /><small>{picture.file}</small></header>
        <pre><div className="removed"><span className="visually-hidden">Before: </span>- {picture.before}</div><div className="added"><span className="visually-hidden">After: </span>+ {picture.after}</div></pre>
      </div>
    )
    case 'address': return <p className="guide-address"><span>{picture.start}</span><b>{picture.owner}<small>the real owner</small></b><span>{picture.end}</span></p>
    case 'rows': return <dl className="guide-rows">{picture.rows.map((row, index) => <div key={index} className={row.tone}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>
  }
}
