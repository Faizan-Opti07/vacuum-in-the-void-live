/** Dashboard suggestions in teaching order. Rooms already started or finished are skipped. */
export const recommendations = [
  'build-a-dmz',
  'live-firewall',
  'linux-fundamentals',
  'siem-log-analysis',
  'subnetting-lab',
  'network-enumeration',
  'soc-fundamentals',
  'cloud-security-basics',
  'linux-mastery',
  'threat-hunting',
]

/** The NovaTech story, one lab per stage. x/y place the node, path joins it to the previous one. */
export const journey = [
  { name: 'Foundation', slug: 'linux-fundamentals', x: 40, y: 151, path: '' },
  { name: 'Segment', slug: 'build-a-dmz', x: 143, y: 67, path: 'M40 151C92 151 84 67 143 67' },
  { name: 'Harden', slug: 'cloud-security-basics', x: 250, y: 143, path: 'M143 67C202 67 191 143 250 143' },
  { name: 'Respond', slug: 'incident-response', x: 345, y: 56, path: 'M250 143C306 143 291 56 345 56' },
]
