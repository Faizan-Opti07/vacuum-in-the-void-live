import type { ReactNode } from 'react'
import { findLab } from './catalog/labs'

/*
 * One small picture per lab, drawn in code so it follows the theme and stays sharp.
 *
 * Every picture has three layers. `Back`, `Mid` and `Front` move by different amounts when the
 * pointer moves over a card, which gives the picture depth.
 * Fill classes: t1 (darkest) to t4 (the lab's own colour), w white, k almost black, r g y status.
 * Motion classes (float, spin, blink, dash, sway, pulse, drop, slide) only run on hover and focus.
 */
const Back = ({ children }: { children: ReactNode }) => <g className="art-back">{children}</g>
const Mid = ({ children }: { children: ReactNode }) => <g className="art-mid">{children}</g>
const Front = ({ children }: { children: ReactNode }) => <g className="art-front">{children}</g>

const Screen = ({ x, y, w, h, children }: { x: number; y: number; w: number; h: number; children?: ReactNode }) => (
  <g transform={`translate(${x} ${y})`}><rect className="t2 edge" width={w} height={h} rx="7" /><rect className="k" x="4" y="13" width={w - 8} height={h - 17} rx="4" /><circle className="r" cx="9" cy="7" r="2" /><circle className="y" cx="16" cy="7" r="2" /><circle className="g" cx="23" cy="7" r="2" />{children}</g>
)
const Rack = ({ x, y, rows = 3 }: { x: number; y: number; rows?: number }) => (
  <g transform={`translate(${x} ${y})`}><rect className="t2 edge" width="42" height={rows * 17 + 7} rx="5" />{Array.from({ length: rows }, (_, i) => <g key={i}><rect className="k" x="5" y={6 + i * 17} width="32" height="12" rx="2.5" /><circle className="g blink" cx="11" cy={12 + i * 17} r="2" style={{ animationDelay: `${i * 0.2}s` }} /><path className="line" d={`M18 ${12 + i * 17}h14`} /></g>)}</g>
)
const Stars = () => <g className="w faint">{[[24, 26], [61, 52], [97, 18], [140, 36], [189, 15], [228, 42], [267, 21], [300, 58], [15, 84], [306, 104]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={x % 3 ? 1 : 1.7} />)}</g>
const Code = ({ rows }: { rows: Array<[number, number, string?]> }) => <>{rows.map(([x, w, tone = 'soft'], i) => <rect key={i} className={tone} x={x} y={20 + i * 9} width={w} height="3.6" rx="1.8" />)}</>
const Shield = ({ x, y, size = 1, tone = 't4', children }: { x: number; y: number; size?: number; tone?: string; children?: ReactNode }) => <g transform={`translate(${x} ${y}) scale(${size})`}><path className={`${tone} edge`} d="M0-30 26-20V2C26 18 14 28 0 34-14 28-26 18-26 2v-22z" />{children}</g>
const Person = ({ x, y, tone = 't3' }: { x: number; y: number; tone?: string }) => <g transform={`translate(${x} ${y})`} className={tone}><circle cy="-7" r="6" /><path d="M-11 11c0-8 5-12 11-12s11 4 11 12z" /></g>
const Lock = ({ x, y, size = 1, tone = 't4' }: { x: number; y: number; size?: number; tone?: string }) => <g transform={`translate(${x} ${y}) scale(${size})`}><path className="line thick" d="M-10-2v-9a10 10 0 0 1 20 0v9" /><rect className={`${tone} edge`} x="-17" y="-3" width="34" height="27" rx="5" /><circle className="k" cy="8" r="4" /><path className="k" d="M-2 9h4l1 8h-6z" /></g>
const Hills = () => <><path className="t1" d="M0 122 52 78l42 34 46-58 58 62 40-34 82 50v18H0z" /><path className="t2" d="M0 150v-24c50-18 92 8 146-6s104-18 174 2v28z" /></>

const art: Record<string, ReactNode> = {
  'linux-fundamentals': <>
    <Back><Stars /><Hills /></Back>
    <Mid><Screen x={150} y={30} w={128} h={86}><path className="line thick" d="m14 26 7 6-7 6" /><rect className="t4 blink" x="27" y="35" width="12" height="3.4" /><Code rows={[[0, 0], [0, 0], [0, 0], [14, 52, 't3'], [14, 78], [14, 38]]} /></Screen></Mid>
    <Front><g transform="translate(94 82)" className="sway"><ellipse className="k" cy="2" rx="29" ry="42" /><ellipse className="w" cy="12" rx="19" ry="29" /><path className="k" d="M-28-2c-12 12-13 28-9 35 6-3 12-14 13-26zM28-2c12 12 13 28 9 35-6-3-12-14-13-26z" /><circle className="w" cx="-7" cy="-20" r="6.5" /><circle className="w" cx="7" cy="-20" r="6.5" /><circle className="k" cx="-5" cy="-19" r="2.8" /><circle className="k" cx="5" cy="-19" r="2.8" /><path className="y" d="M-8-12h16L0-4z" /><ellipse className="y" cx="-13" cy="44" rx="13" ry="5" /><ellipse className="y" cx="13" cy="44" rx="13" ry="5" /></g></Front>
  </>,
  'linux-mastery': <>
    <Back><Stars /><Gear x={262} y={42} r={33} tone="t1" /></Back>
    <Mid><Rack x={54} y={24} rows={5} /><Rack x={101} y={41} rows={4} /><Gear x={246} y={93} r={27} tone="t3" back /></Mid>
    <Front><Gear x={196} y={72} r={35} tone="t4" /><path className="k" d="m187 65 9 7-9 7z" /><rect className="k" x="198" y="77" width="11" height="3.4" /></Front>
  </>,
  'linux-privilege-escalation': <>
    <Back><Stars /><circle className="t1 pulse" cx="236" cy="44" r="46" /></Back>
    <Mid><path className="t2 edge" d="M42 150v-26h42v-20h42V84h42V64h42V48h64v102z" /><path className="line" d="M42 124h42v-20h42V84h42V64h42V48h64" /><path className="y" d="M222 45v-23l11 9 9-15 9 15 11-9v23z" /></Mid>
    <Front><g className="float"><circle className="line thick" cx="108" cy="58" r="13" /><path className="line thick" d="m118 49 31-27m-11 9 8 9m-17 0 6 7" /></g><Person x={64} y={112} tone="w" /></Front>
  </>,
  'pentest-foundations': <>
    <Back><Stars /><circle className="line faint" cx="212" cy="75" r="66" /></Back>
    <Mid><rect className="t2 edge" x="54" y="22" width="82" height="108" rx="7" /><rect className="t4" x="78" y="15" width="34" height="14" rx="5" />{[48, 71, 94].map(y => <g key={y}><path className="line good" d={`m66 ${y} 4 4 8-9`} /><rect className="soft" x="86" y={y - 3} width="38" height="4" rx="2" /></g>)}<rect className="soft" x="66" y="113" width="26" height="4" rx="2" /></Mid>
    <Front><circle className="line thick" cx="212" cy="75" r="42" /><circle className="line" cx="212" cy="75" r="25" /><circle className="r pulse" cx="212" cy="75" r="8" /><path className="line thick spin" d="M212 20v24m0 62v24M157 75h24m62 0h24" /></Front>
  </>,
  'network-enumeration': <>
    <Back><Stars /></Back>
    <Mid><circle className="t1 edge" cx="160" cy="78" r="63" /><circle className="line faint" cx="160" cy="78" r="42" /><circle className="line faint" cx="160" cy="78" r="21" /><path className="line faint" d="M97 78h126M160 15v126" /><g className="spin"><path className="t4" opacity=".32" d="M160 78V15a63 63 0 0 1 54.6 31.5z" /><path className="line thick" d="M160 78V15" /></g></Mid>
    <Front><circle className="g blink" cx="186" cy="50" r="5" /><circle className="y blink" cx="128" cy="94" r="5" style={{ animationDelay: '.3s' }} /><circle className="r blink" cx="194" cy="103" r="5" style={{ animationDelay: '.6s' }} /><Rack x={248} y={62} rows={3} /><Rack x={30} y={44} rows={2} /></Front>
  </>,
  'metasploitable-2': <>
    <Back><Stars /><path className="r" opacity=".14" d="M160 150 40 0h240z" /></Back>
    <Mid><rect className="t1 edge" x="86" y="16" width="148" height="122" rx="8" />{[0, 1, 2, 3].map(row => <g key={row}><rect className="t2 edge" x="94" y={24 + row * 28} width="132" height="22" rx="4" />{[0, 1, 2, 3, 4, 5].map(i => <rect key={i} className="k" x={102 + i * 15} y={30 + row * 28} width="10" height="10" rx="2" />)}<circle className={`${['r', 'g', 'r', 'y'][row]} blink`} cx="214" cy={35 + row * 28} r="4" style={{ animationDelay: `${row * .2}s` }} /></g>)}</Mid>
    <Front><g className="pulse"><circle className="line bad" cx="160" cy="77" r="27" /><circle className="line bad" cx="160" cy="77" r="12" /><path className="line bad" d="M160 40v20m0 34v20m-37-37h20m34 0h20" /></g><g className="float"><Shield x={262} y={98} size={.95} tone="g"><path className="ink thick" d="m-7 1 5 5 9-11" /></Shield></g></Front>
  </>,
  'web-pentest': <>
    <Back><Stars /><Hills /></Back>
    <Mid><Screen x={62} y={20} w={176} h={108}><rect className="soft" x="34" y="4" width="100" height="6" rx="3" /><Code rows={[[14, 46, 't4'], [14, 96], [14, 74], [14, 110, 'r'], [14, 60], [14, 88], [14, 40, 't3']]} /></Screen></Mid>
    <Front><g className="float"><circle className="glass" cx="214" cy="80" r="27" /><circle className="line thick" cx="214" cy="80" r="27" /><path className="handle" d="m234 100 22 22" /><Bug x={214} y={80} size={0.62} /></g></Front>
  </>,
  'active-directory-basics': <>
    <Back><Stars /></Back>
    <Mid><path className="line dash" d="M160 56 82 100m78-44v44m0-44 78 44" /><path className="t4 edge" d="M160 14 192 62h-64z" /><path className="k" d="m160 32 13 21h-26z" /></Mid>
    <Front>{[82, 160, 238].map((x, i) => <g key={x}><circle className="t1 edge" cx={x} cy="110" r="25" /><Person x={x} y={112} tone={i === 1 ? 't4' : 't3'} /></g>)}<g className="slide"><rect className="y" x="203" y="55" width="32" height="18" rx="3" /><path className="ink" d="M211 55v18m6-9h12" /></g></Front>
  </>,
  'soc-fundamentals': <>
    <Back><Stars /><path className="t1" d="M0 116h320v34H0z" /></Back>
    <Mid><Screen x={38} y={34} w={72} h={56}><path className="line" d="m12 42 12-12 12 7 20-17" /></Screen><Screen x={210} y={34} w={72} h={56}>{[14, 24, 34, 44, 54].map((x, i) => <rect className={i === 3 ? 'r' : 't3'} key={x} x={x} y={46 - [10, 17, 13, 25, 15][i]} width="6" height={[10, 17, 13, 25, 15][i]} />)}</Screen><Screen x={100} y={16} w={120} h={82} /><path className="t2" d="M150 98h20l5 18h-30z" /></Mid>
    <Front><Shield x={160} y={62} size={0.86}><path className="ink thick" d="m-10 1 8 8 14-16" /></Shield><g className="sway"><path className="y" d="M246 118c0-14 6-20 14-20s14 6 14 20l5 7h-38z" /><circle className="y" cx="260" cy="128" r="4" /><circle className="r pulse" cx="273" cy="100" r="6" /></g></Front>
  </>,
  'siem-log-analysis': <>
    <Back><Stars /></Back>
    <Mid><Screen x={40} y={18} w={240} h={114}>{[24, 33, 28, 41, 36, 47, 40, 72, 58, 35, 30, 38].map((h, i) => <rect key={i} className={i === 7 || i === 8 ? 'r' : i % 2 ? 't3' : 't2'} x={16 + i * 17.5} y={104 - h} width="11" height={h} rx="2" />)}</Screen></Mid>
    <Front><path className="line thick dash" d="m62 88 34-9 34-4 34-6 18-31 20 14 28 15 32-6" /><g className="float"><rect className="r" x="194" y="11" width="66" height="22" rx="6" /><path className="r" d="m198 31-7 9 16-8z" /><path className="ink light" d="M203 19h47m-47 6h30" /></g></Front>
  </>,
  'threat-hunting': <>
    <Back><Stars /><circle className="w" cx="258" cy="35" r="15" opacity=".85" /><Hills /></Back>
    <Mid>{[[60, 92], [276, 100]].map(([x, y]) => <g key={x} className="blink"><ellipse className="r" cx={x - 7} cy={y} rx="4" ry="2.4" /><ellipse className="r" cx={x + 7} cy={y} rx="4" ry="2.4" /></g>)}</Mid>
    <Front><g className="sway"><path className="t3 edge" d="M112 46h24l10 58a22 22 0 0 1-46 0zM184 46h24l12 58a22 22 0 0 1-46 0z" /><rect className="t2 edge" x="140" y="58" width="40" height="24" rx="6" /><rect className="t4" x="110" y="38" width="28" height="12" rx="4" /><rect className="t4" x="182" y="38" width="28" height="12" rx="4" /><circle className="k edge" cx="123" cy="107" r="18" /><circle className="k edge" cx="197" cy="107" r="18" /><path className="line" d="M113 104a11 11 0 0 1 9-8m65 8a11 11 0 0 1 9-8" /></g></Front>
  </>,
  'incident-response': <>
    <Back><g className="spin slow"><path className="t4" opacity=".2" d="M160 84-20-10V40zM160 84 340 178v-50zM160 84 60-60h60zM160 84 260 228h-60z" /></g><Stars /></Back>
    <Mid><path className="t1 edge" d="M84 150v-12c0-8 5-12 12-12h128c7 0 12 4 12 12v12z" /></Mid>
    <Front><path className="r edge" d="M116 126V82c0-26 18-46 44-46s44 20 44 46v44z" /><path className="w" opacity=".32" d="M128 118V84c0-18 10-32 24-35-8 9-11 20-11 35v34z" /><circle className="w pulse" cx="162" cy="86" r="10" /><path className="line thick blink" d="M160 24V10m-52 30L97 29m115 11 11-11M84 82H68m168 0h16" /></Front>
  </>,
  'digital-forensics-fundamentals': <>
    <Back><Stars /></Back>
    <Mid><g transform="rotate(-6 90 80)"><path className="t2 edge" d="M46 34h82v92H46z" /><path className="y" d="M46 34h82v15H46z" /><path className="ink" d="m52 49 12-15m4 15 12-15m4 15 12-15m4 15 12-15" /><rect className="soft" x="58" y="62" width="44" height="5" rx="2" /><rect className="soft" x="58" y="75" width="58" height="5" rx="2" /><rect className="soft" x="58" y="88" width="32" height="5" rx="2" /></g></Mid>
    <Front><circle className="glass" cx="200" cy="70" r="45" /><g className="line thick">{[8, 16, 24, 32].map(r => <path key={r} d={`M${200 - r} ${84 + r / 3}V${70 - r / 7}a${r} ${r * 1.05} 0 0 1 ${r * 2} 0v${r / 2 + 8}`} />)}</g><path className="line good scan" d="M160 70h80" /><circle className="line thick" cx="200" cy="70" r="45" /><path className="handle" d="m234 103 26 27" /></Front>
  </>,
  'memory-forensics': <>
    <Back><Stars /><path className="line faint dash" d="M0 40h60l12 12h176l12-12h60M0 118h48l16-14h192l16 14h48" /></Back>
    <Mid><path className="t2 edge" d="M42 46h236v58h-10v8H168v-6h-12v6H52v-8H42z" /><g className="y">{Array.from({ length: 24 }, (_, i) => i === 11 || i === 12 ? null : <rect key={i} x={55 + i * 8.9} y="105" width="5" height="7" />)}</g></Mid>
    <Front>{[56, 98, 140, 182, 224].map((x, i) => <g key={x}><rect className={i === 3 ? 'r pulse' : 'k edge'} x={x} y="56" width="34" height="36" rx="3" /><path className="line" d={`M${x + 8} 66h18m-18 8h12m-12 8h16`} /></g>)}<path className="line thick bad blink" d="M199 48V24m-9 9 9-11 9 11" /></Front>
  </>,
  'network-forensics': <>
    <Back><Stars /><path className="line faint" d="M0 104c40-40 80-40 120 0s80 40 120 0 60-32 80-14" /></Back>
    <Mid><path className="line thick dash" d="M0 74c40-46 80-46 120 0s80 46 120 0 60-36 80-16" />{[[34, 46], [94, 49], [236, 79], [286, 45]].map(([x, y]) => <rect key={x} className="t3 edge" x={x - 10} y={y - 7} width="20" height="14" rx="3" />)}</Mid>
    <Front><g className="float"><circle className="glass" cx="162" cy="80" r="35" /><rect className="r" x="140" y="67" width="44" height="28" rx="4" /><path className="ink light thick" d="m142 70 20 14 20-14" /><circle className="line thick" cx="162" cy="80" r="35" /><path className="handle" d="m188 106 22 24" /></g></Front>
  </>,
  'lan-builder': <>
    <Back><Stars /><path className="t1" d="M22 150 74 54h172l52 96z" /><path className="line faint" d="M58 84h204M42 114h236M116 54 94 150M160 54v96m44-96 22 96" /></Back>
    <Mid><path className="line thick" d="M160 56 72 104m88-48v50m0-50 88 48" /><path className="line good thick dash" d="M160 56 72 104m88-48 88 48" /></Mid>
    <Front><path className="t2 edge" d="m116 44 12-13h88l-12 13z" /><path className="t2 edge" d="m204 44 12-13v22l-12 13z" /><rect className="t4 edge" x="116" y="44" width="88" height="22" /><g className="k">{[0, 1, 2, 3, 4, 5].map(i => <rect key={i} x={123 + i * 12.5} y="52" width="8" height="8" rx="1" />)}</g>{[72, 160].map(x => <g key={x}><path className="t2" d={`M${x - 6} 124h12l5 14h-22z`} /><rect className="t3 edge" x={x - 25} y="92" width="50" height="34" rx="4" /><rect className="k" x={x - 20} y="97" width="40" height="23" rx="2" /><path className="line good" d={`M${x - 14} 105h16m-16 7h24`} /></g>)}<g transform="translate(227 82)"><Rack x={0} y={0} rows={3} /></g><g className="slide"><rect className="y" x="104" y="68" width="22" height="15" rx="2.5" /><path className="ink" d="m105 70 10 7 10-7" /></g></Front>
  </>,
  'build-a-dmz': <>
    <Back><Stars /><path className="r" opacity=".16" d="M0 0h108v150H0z" /><path className="g" opacity=".12" d="M212 0h108v150H212z" /></Back>
    <Mid><g className="t2 edge">{[0, 1, 2, 3, 4, 5].flatMap(row => [100, 214].map(x => <g key={`${row}-${x}`}><rect x={x - (row % 2 ? 11 : 15)} y={24 + row * 19} width="15" height="18" rx="2" /><rect x={x + (row % 2 ? 5 : 1)} y={24 + row * 19} width="13" height="18" rx="2" /></g>))}</g></Mid>
    <Front><path className="t3 edge" d="M24 88a13 13 0 0 1 3-25 18 18 0 0 1 34-3 14 14 0 0 1 4 28z" /><Rack x={139} y={46} rows={3} /><g className="g"><ellipse cx="273" cy="56" rx="22" ry="8" /><path d="M251 60v38c0 5 10 9 22 9s22-4 22-9V60c0 5-10 9-22 9s-22-4-22-9z" opacity=".75" /></g><g className="slide"><circle className="r" cx="82" cy="112" r="6" /><path className="line bad" d="M54 112h20" /></g><path className="line good thick dash" d="M68 74h66" /></Front>
  </>,
  'live-firewall': <>
    <Back><Stars /><path className="r" opacity=".13" d="M0 0h148v150H0z" /><path className="g" opacity=".1" d="M172 0h148v150H172z" /></Back>
    <Mid>{Array.from({ length: 7 }, (_, row) => <g key={row}>{[-1, 0, 1].map(i => <rect key={i} className={row % 3 === 1 ? 't4 edge' : 't3 edge'} x={147 + i * 26 - (row % 2 ? 9 : 0)} y={9 + row * 19} width="24" height="17" rx="2" />)}</g>)}</Mid>
    <Front><path className="line good thick dash" d="M20 56h278" /><path className="line good" d="m288 48 11 8-11 8" /><g className="slide"><circle className="r" cx="58" cy="94" r="7" /><path className="line bad" d="M20 94h30" /></g><g className="slide" style={{ animationDelay: '.5s' }}><circle className="r" cx="76" cy="122" r="7" /><path className="line bad" d="M34 122h34" /></g><Rack x={246} y={84} rows={2} /></Front>
  </>,
  'subnetting-lab': <>
    <Back><Stars /></Back>
    <Mid><circle className="t1 edge" cx="160" cy="75" r="60" /></Mid>
    <Front><g className="split"><path className="t4 edge" d="M163 72V16a57 57 0 0 1 57 56z" /><path className="t3 edge" d="M163 78h57a57 57 0 0 1-57 56z" /><path className="y" d="M157 78v56a57 57 0 0 1-40-17l40-39z" /><path className="t2 edge" d="M152 75 113 113a57 57 0 0 1 41-97z" /></g><g className="mono"><text x="183" y="55">/26</text><text x="183" y="105">/26</text><text x="123" y="70">/25</text></g></Front>
  </>,
  'owasp-top-ten': <>
    <Back><Stars /><Hills /></Back>
    <Mid><Screen x={48} y={18} w={150} h={112}>{[0, 1, 2, 3, 4].map(i => <g key={i}><rect className={['r', 'r', 'y', 'y', 't3'][i]} x="13" y={24 + i * 16.5} width="18" height="10" rx="3" /><rect className="soft" x="38" y={27 + i * 16.5} width={[90, 72, 82, 54, 66][i]} height="4" rx="2" /></g>)}</Screen></Mid>
    <Front><g className="sway"><path className="r edge" d="M238 34 284 116h-92z" /><path className="w" d="M233 60h10l-2 30h-6z" /><circle className="w" cx="238" cy="101" r="5" /></g></Front>
  </>,
  'cloud-security-basics': <>
    <Back><Stars /><path className="t1" d="M196 70a18 18 0 0 1 4-35 26 26 0 0 1 48-5 21 21 0 0 1 8 40z" /></Back>
    <Mid><path className="t3 edge" d="M94 92a26 26 0 0 1 3-51 38 38 0 0 1 70-9 30 30 0 0 1 45 26 18 18 0 0 1-3 34z" />{[108, 150, 192].map((x, i) => <path key={x} className="line dash" d={`M${x} 98v${i === 1 ? 14 : 12}`} />)}{[108, 150, 192].map((x, i) => <g key={x}><path className={`${i === 1 ? 'g' : 't2'} edge`} d={`M${x - 15} 116h30l-4 25h-22z`} /><ellipse className="k" cx={x} cy="116" rx="15" ry="4" /></g>)}</Mid>
    <Front><g className="float"><Lock x={152} y={62} size={1.05} tone="w" /></g></Front>
  </>,
  'malware-triage': <>
    <Back><Stars /><path className="t4" opacity=".16" d="M160 0 62 134h196z" /></Back>
    <Mid><path className="t1 edge" d="M100 40h120v84a14 14 0 0 1-14 14h-92a14 14 0 0 1-14-14z" /><rect className="t2 edge" x="92" y="24" width="136" height="18" rx="6" /></Mid>
    <Front><g className="sway"><Bug x={160} y={91} size={1.12} /></g><path className="line good thick scan" d="M104 90h112" /><path className="w" opacity=".16" d="M110 48h13v78h-13z" /></Front>
  </>,
  'phishing-analysis': <>
    <Back><Stars /><path className="t1" d="M0 58c26-10 54 10 80 0s54-10 80 0 54 10 80 0 54-10 80 0v92H0z" /><path className="t2" opacity=".6" d="M0 104c30-9 56 8 84 0s58-8 84 0 56 8 80 0 50-6 72 0v46H0z" /></Back>
    <Mid><g className="sway from-top"><path className="line" d="M160 -20v54" /><path className="hook" d="M160 32v29a16 16 0 0 1-32 0v-5m-7 8 7-9 8 7" /></g></Mid>
    <Front><g className="sway from-top"><g transform="rotate(-7 160 104)"><rect className="w" x="102" y="73" width="84" height="54" rx="5" /><path className="ink thick" d="m105 77 39 28 39-28M105 124l27-27m51 27-27-27" /></g><circle className="r pulse" cx="184" cy="72" r="10" /><path className="ink light thick" d="M184 66v6m0 5v.5" /></g><circle className="line faint" cx="80" cy="92" r="5" /><circle className="line faint" cx="92" cy="76" r="3" /><circle className="line faint" cx="246" cy="98" r="4" /></Front>
  </>,
  'cryptography-basics': <>
    <Back><Stars /><g className="mono faint"><text x="14" y="38">1011 0010</text><text x="236" y="52">0110 1101</text><text x="20" y="128">e3b0 c442</text><text x="238" y="124">98fc 1c14</text></g></Back>
    <Mid><g className="spin slow"><circle className="t1 edge" cx="160" cy="75" r="66" />{Array.from({ length: 26 }, (_, i) => <text key={i} className="ring" transform={`rotate(${i * 13.85} 160 75)`} x="160" y="21">{String.fromCharCode(65 + i)}</text>)}</g><circle className="t2 edge" cx="160" cy="75" r="46" /></Mid>
    <Front><g className="float"><Lock x={160} y={70} size={1.2} /></g></Front>
  </>,
  'secure-coding': <>
    <Back><Stars /></Back>
    <Mid><Screen x={48} y={16} w={178} h={118}><Code rows={[[14, 60, 't4'], [24, 92], [24, 70, 't3'], [24, 118, 'r'], [24, 118, 'g'], [34, 64], [24, 80, 't3'], [24, 46], [14, 22, 't4']]} /><text className="diff bad-text" x="13" y="52">-</text><text className="diff good-text" x="13" y="61">+</text></Screen></Mid>
    <Front><g className="float"><Shield x={236} y={82} size={1.12}><path className="ink thick" d="M-7-10c-5 0-5 3-5 6s0 5-3 6c3 1 3 3 3 6s0 6 5 6M7-10c5 0 5 3 5 6s0 5 3 6c-3 1-3 3-3 6s0 6-5 6" /></Shield></g></Front>
  </>,
}

function Gear({ x, y, r, tone, back }: { x: number; y: number; r: number; tone: string; back?: boolean }) {
  return <g className={`spin ${back ? 'reverse' : ''}`}><g transform={`translate(${x} ${y})`}><g className={tone}>{[0, 45, 90, 135].map(turn => <rect key={turn} transform={`rotate(${turn})`} x={-r * 0.18} y={-r} width={r * 0.36} height={r * 2} rx="3" />)}<circle r={r * 0.78} /></g><circle className="k" r={r * 0.4} />{tone === 't4' && <circle className="t4" r={r * 0.4} />}</g></g>
}

function Bug({ x, y, size }: { x: number; y: number; size: number }) {
  return <g transform={`translate(${x} ${y}) scale(${size})`}><path className="line bad thick" d="M-14-10-28-20m13 24h-17m18 13-13 12M14-10l14-10M15 4h17M14 17l13 12M-6-24l-8-10M6-24l8-10" /><ellipse className="r" cy="6" rx="17" ry="24" /><path className="k" d="M-13-10a13 13 0 0 1 26 0z" /><path className="ink thick" d="M0-9v38" /><circle className="k" cx="-8" cy="6" r="3.5" /><circle className="k" cx="8" cy="12" r="3.5" /></g>
}

export const hasLabArt = (slug: string) => slug in art

/** The picture of a lab in the lab's own colour. It fills the width it gets; the page imports labCard.css. */
export function LabArt({ slug }: { slug: string }) {
  return (
    <div className={`lab-visual always-dark lab-tone-${findLab(slug)?.tone ?? 'lime'}`} aria-hidden="true">
      <svg className="lab-art" viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice">{art[slug]}</svg>
    </div>
  )
}
