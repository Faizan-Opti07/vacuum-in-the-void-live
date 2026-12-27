/** One honest sentence is enough. It only has to be more than a few random letters. */
export const hasTried = (note: string) => note.replace(/\s/g, '').length >= 12 && new Set(note.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')).size >= 5
