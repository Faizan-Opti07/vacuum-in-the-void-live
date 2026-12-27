import { createRequire } from 'node:module'

const list = createRequire(import.meta.url)('@vacuum/shared/regions.json') as { countries: string[]; regions: Record<string, Record<string, string>> }

export const isCountry = (code: string) => list.countries.includes(code)
export const isRegionOf = (country: string | null, region: string) => country !== null && Object.keys((Object.hasOwn(list.regions, country) && list.regions[country]) || {}).includes(region)
