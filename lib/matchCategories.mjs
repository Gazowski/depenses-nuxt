/**
 * Retourne la catégorie correspondant à une description, par matching de
 * mots-clés (insensible à la casse, sous-chaîne `includes`).
 *
 * - 0 correspondance  -> { categorieId: 'unknown' }
 * - 1 correspondance  -> { categorieId: <id> }
 * - N correspondances -> { conflicts: [{ description, categories }] }
 *
 * La catégorie `unknown` (keywords vide) ne matche jamais et sert de repli.
 *
 * Module partagé entre le frontend (ESM) et le script Node rétroactif
 * (CJS via `import()` dynamique).
 */
export function matchCategories(description, categories) {
  const desc = String(description ?? '').trim().toLowerCase()
  const matches = []

  for (const category of categories || []) {
    const id = category?.id
    if (!id || id === 'unknown') continue

    const keywords = String(category?.keywords ?? '')
    if (!keywords.trim()) continue

    for (const rawKeyword of keywords.split(',')) {
      const keyword = rawKeyword.trim()
      if (!keyword) continue
      if (desc.includes(keyword.toLowerCase())) {
        // On pousse l'objet catégorie complet + le mot-clé fautif (utile pour
        // l'édition lors de la résolution de conflit).
        matches.push({ ...category, keyword })
        break
      }
    }
  }

  if (matches.length === 0) {
    return { categorieId: 'unknown' }
  }
  if (matches.length === 1) {
    return { categorieId: matches[0].id }
  }
  return { conflicts: [{ description, categories: matches }] }
}