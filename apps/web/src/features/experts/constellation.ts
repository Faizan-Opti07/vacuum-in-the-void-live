import type { Expert } from './experts'

export interface Star { expert: Expert; x: number; y: number }
/**
 * Where every expert stands in the sky, in percent. The two steps were searched so that the names of up to 14 experts do not cover each other,
 * and a star keeps its place when new ones are added.
 */
export function placeStars(experts: Expert[]): Star[] {
  return experts.map((expert, i) => ({ expert, x: 9 + ((0.043 + i * 0.241) % 1) * 82, y: 14 + ((0.932 + i * 0.094) % 1) * 58 }))
}

/** Lines between experts who share a field: every star is joined to the nearest earlier one with the same skill. */
export function joinStars(stars: Star[]): Array<[Star, Star]> {
  return stars.flatMap((star, i) => {
    const related = stars.slice(0, i).filter(other => other.expert.skills.some(skill => star.expert.skills.includes(skill)))
    const far = (other: Star) => Math.hypot(other.x - star.x, (other.y - star.y) * 0.5)
    const nearest = related.sort((a, b) => far(a) - far(b))[0]
    return nearest ? [[nearest, star] as [Star, Star]] : []
  })
}
