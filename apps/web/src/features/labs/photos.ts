import type { Lab } from './catalog/labs'

/*
 * Real photos in public/photos. All are CC0 or public domain, so they may be used freely.
 * Credit is not required, but the ethics page names everybody.
 */
export interface Photo { file: string; shows: string; by: string; licence: 'CC0' | 'Public domain'; source: string }

export const photos = {
  linux: { file: 'linux', shows: 'Code on a laptop', by: 'Christina Morillo', licence: 'CC0', source: 'https://stocksnap.io/photo/developer-code-NT1Q3GZVFI' },
  web: { file: 'web', shows: 'A laptop listing its drivers', by: 'cogdogblog', licence: 'CC0', source: 'https://www.flickr.com/photos/37996646802@N01/355480676' },
  network: { file: 'network', shows: 'Cables in a network switch', by: 'Open Grid Scheduler / Grid Engine', licence: 'CC0', source: 'https://www.flickr.com/photos/29155878@N03/16480450157' },
  firewall: { file: 'firewall', shows: 'A technician plugging in fibre cables', by: 'USDAgov', licence: 'Public domain', source: 'https://www.flickr.com/photos/41284017@N08/30167988757' },
  legacy: { file: 'legacy', shows: 'An old server rack', by: 'Daquella manera', licence: 'CC0', source: 'https://www.flickr.com/photos/62518311@N00/65957324' },
  soc: { file: 'soc', shows: 'An operations room', by: 'Operate, Defend, Attack, Influence', licence: 'Public domain', source: 'https://www.flickr.com/photos/131622585@N06/17871494565' },
  forensics: { file: 'forensics', shows: 'The circuit board of a hard disk', by: 'CC0photo', licence: 'CC0', source: 'https://www.flickr.com/photos/137346712@N07/25341126831' },
  cloud: { file: 'cloud', shows: 'Servers in a data center', by: 'Jefferson Lab', licence: 'Public domain', source: 'https://www.flickr.com/photos/53950384@N02/55643768842' },
  malware: { file: 'malware', shows: 'A circuit board, very close', by: 'D Coetzee', licence: 'CC0', source: 'https://www.flickr.com/photos/29507259@N02/3777753546' },
  crypto: { file: 'crypto', shows: 'The keys of an Enigma machine', by: 'Central Intelligence Agency', licence: 'CC0', source: 'https://www.rawpixel.com/image/4048883/photo-image-public-domain-compu' },
} satisfies Record<string, Photo>

const byTrack: Record<Lab['category'], Photo> = {
  Linux: photos.linux, 'Penetration Testing': photos.legacy, SOC: photos.soc, 'Digital Forensics': photos.forensics, Networking: photos.network,
  'Web Security': photos.web, 'Cloud Security': photos.cloud, 'Malware Analysis': photos.malware, Cryptography: photos.crypto,
}
export const photoOf = (lab: Lab): Photo => lab.slug === 'live-firewall' ? photos.firewall : byTrack[lab.category]
export const photoUrl = (photo: Photo) => `/photos/${photo.file}.webp`
