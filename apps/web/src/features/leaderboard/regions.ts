import list from '@vacuum/shared/regions.json'

export interface Area { code: string; name: string }

const countryNames = new Intl.DisplayNames(['en'], { type: 'region' })
const provinces: Record<string, Record<string, string>> = list.regions

export const countries: Area[] = list.countries.map(code => ({ code, name: countryNames.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name))

/** Empty for countries that have no regions in regions.json. */
export const regionsOf = (country: string | null | undefined): Area[] => Object.entries((country && provinces[country]) || {}).map(([code, name]) => ({ code, name }))

/** Works for "PK" as well as "PK-PB". */
export function areaName(code: string) {
  const [country] = code.split('-')
  if (code !== country) return provinces[country]?.[code] ?? code
  return countries.find(item => item.code === code)?.name ?? code
}
