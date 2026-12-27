import { existsSync } from 'node:fs'

/** A file of the backend. In the team's GitHub repository its folder stands next to the website. */
export function backendFile(path: string) {
  const places = ['../../../backend/server', '../../server'].map(folder => new URL(`${folder}/${path}`, import.meta.url))
  return places.find(url => existsSync(url)) ?? places[0]
}
