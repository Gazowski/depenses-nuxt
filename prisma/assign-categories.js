/**
 * Script de catégorisation rétroactive des transactions en base de données.
 *
 * Cible toutes les transactions ayant `categorieId = 'unknown'` et applique
 * la même logique de matching par mots-clés que le frontend (le module partagé
 * `lib/matchCategories.mjs` est importé dynamiquement, car ce script est en
 * CommonJS).
 *   - 0 correspondance  -> reste en `unknown`
 *   - 1 correspondance  -> la catégorie est assignée
 *   - N correspondances -> conflit signalé, transaction laissée en `unknown`
 *
 * Usage :
 *   node prisma/assign-categories.js
 *   node prisma/assign-categories.js --dry-run
 */

const path = require('path')
const { pathToFileURL } = require('node:url')
const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()

/**
 * Applique `matchCategories` à une liste de transactions.
 * Retourne `{ assigned, conflicts, remaining }` :
 * - `assigned`  : [{ transaction, categorieId }]
 * - `conflicts` : [{ description, categories }]
 * - `remaining` : nombre de transactions restant en `unknown` (aucun match)
 */
function assignCategories(matchCategories, transactions, categories) {
  const assigned = []
  const conflicts = []
  let remaining = 0

  for (const transaction of transactions || []) {
    const result = matchCategories(transaction.description, categories)
    if (result.conflicts) {
      conflicts.push({
        description: transaction.description,
        categories: result.conflicts[0].categories,
      })
    } else if (result.categorieId === 'unknown') {
      remaining++
    } else {
      assigned.push({ transaction, categorieId: result.categorieId })
    }
  }

  return { assigned, conflicts, remaining }
}

async function main() {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')

  // Import du module de matching partagé (ESM) depuis un script CommonJS.
  // Sur Windows, le chemin doit être converti en URL `file://`.
  const modulePath = pathToFileURL(path.resolve(__dirname, '../lib/matchCategories.mjs')).href
  const { matchCategories } = await import(modulePath)

  // 1. Charger les catégories et les transactions `unknown`
  const categories = await prisma.category.findMany()
  const unknownTransactions = await prisma.transaction.findMany({
    where: { categorieId: 'unknown' },
  })

  console.log(`📂  ${categories.length} catégorie(s) chargée(s)`)
  console.log(`🔍  ${unknownTransactions.length} transaction(s) en 'unknown' trouvée(s)`)

  if (unknownTransactions.length === 0) {
    console.log('Aucune transaction à catégoriser.')
    await prisma.$disconnect()
    return
  }

  // 2. Appliquer le matching
  const { assigned, conflicts, remaining } = assignCategories(
    matchCategories,
    unknownTransactions,
    categories
  )

  console.log(`\n📋  Résultat du matching :`)
  console.log(`    - ${assigned.length} transaction(s) à assigner`)
  console.log(`    - ${conflicts.length} conflit(s) détecté(s)`)
  console.log(`    - ${remaining} transaction(s) sans correspondance (resteront en 'unknown')`)

  if (conflicts.length > 0) {
    console.log('\n⚠️  Conflits (transactions laissées en "unknown") :')
    for (const conflict of conflicts) {
      const names = conflict.categories.map((c) => c.name).join(', ')
      console.log(`    « ${conflict.description} » → ${names}`)
    }
  }

  if (dryRun) {
    console.log('\n🔍  Mode dry-run : aucune écriture en base.')
    if (assigned.length > 0) {
      console.log('    Aperçu (5 premières assignations) :')
      assigned.slice(0, 5).forEach(({ transaction, categorieId }) => {
        const cat = categories.find((c) => c.id === categorieId)
        console.log(
          `      ${transaction.description} → ${cat ? cat.name : categorieId}`
        )
      })
      if (assigned.length > 5) {
        console.log(`      ... et ${assigned.length - 5} autre(s)`)
      }
    }
    await prisma.$disconnect()
    return
  }

  // 3. Persister les assignations, groupées par catégorie (une requête
  //    `updateMany` par catégorie au lieu d'un `update` par transaction).
  const byCategory = new Map()
  for (const { transaction, categorieId } of assigned) {
    if (!byCategory.has(categorieId)) {
      byCategory.set(categorieId, [])
    }
    byCategory.get(categorieId).push(transaction.id)
  }

  let updated = 0
  for (const [categorieId, transactionIds] of byCategory.entries()) {
    const res = await prisma.transaction.updateMany({
      where: { id: { in: transactionIds } },
      data: { categorieId },
    })
    updated += res.count
  }

  console.log(`\n✅  Catégorisation terminée : ${updated} transaction(s) mise(s) à jour.`)
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (e) => {
    console.error('Erreur pendant la catégorisation :', e)
    await prisma.$disconnect()
    process.exit(1)
  })