/**
 * Script d'intégration des relevés bancaires (PRD03).
 *
 * Lit le dump PostgreSQL `_tasks/PRD03-integration-table/releves-bancaires.sql`
 * et rapatrie de façon additive et idempotente :
 *   1. les catégories (upsert par slug = title, backfill color/groupe/keywords)
 *   2. les transactions manquantes (déduplication par `transactionId`)
 *
 * Usage :
 *   npm run integrate
 *   node prisma/integrate-releves.js --dry-run
 */

const fs = require('fs')
const path = require('path')
const { PrismaClient } = require('@prisma/client')

const DUMP_PATH = path.resolve(
  process.cwd(),
  '_tasks/PRD03-integration-table/releves-bancaires.sql'
)

const prisma = new PrismaClient()

/**
 * Corrige le mojibake « UTF-8 interprété en Latin-1 » présent dans le dump
 * (ex. `INTÃ‰RÃŠT` → `INTÉRÊT`, `KÃœTO` → `KÜTO`).
 *
 * Certains champs ont également subi un `toLowerCase()` (le `Ã` est devenu
 * `ã`, ex. `capitalpayã©ausou`), que l'on inverse avant décodage.
 *
 * Fonction pure : ne touche que les chaînes contenant un marqueur de mojibake,
 * laissant intactes les chaînes déjà correctement encodées (ex. « Dépôt »).
 */
function fixMojibake(str) {
  if (typeof str !== 'string') return str
  if (!/[Ãã]/.test(str)) return str
  const normalized = str.replace(/ã/g, 'Ã')
  return Buffer.from(normalized, 'latin1').toString('utf8')
}

/** Arrondit un montant à 2 décimales pour éviter les artefacts Float. */
function round2(value) {
  return Math.round(Number(value) * 100) / 100
}

/** Convertit un timestamp SQL `YYYY-MM-DD HH:mm:ss.SSS` en objet Date. */
function toDate(value) {
  if (!value) return undefined
  const iso = value.replace(' ', 'T') + 'Z'
  const d = new Date(iso)
  return isNaN(d.getTime()) ? undefined : d
}

/** Extrait le bloc `COPY public.<table> (... ) FROM stdin;` d'un dump. */
function extractCopyBlock(sql, tableName) {
  const header = `COPY public.${tableName} (`
  const start = sql.indexOf(header)
  if (start === -1) {
    throw new Error(`Bloc COPY introuvable pour la table ${tableName}`)
  }
  const fromStdin = sql.indexOf('FROM stdin;', start)
  if (fromStdin === -1) {
    throw new Error(`Marqueur FROM stdin introuvable pour ${tableName}`)
  }
  const dataStart = sql.indexOf('\n', fromStdin) + 1
  const dataEnd = sql.indexOf('\n\\.', dataStart)
  if (dataEnd === -1) {
    throw new Error(`Fin de bloc COPY introuvable pour ${tableName}`)
  }
  return sql.slice(dataStart, dataEnd)
}

/**
 * Parse un bloc COPY TSV (colonnes séparées par des tabulations).
 * Retourne un tableau de tableaux de chaînes.
 */
function parseCopyBlock(block) {
  return block
    .split('\n')
    .map((line) => line.replace(/\r$/, ''))
    .filter((line) => line.trim() !== '')
    .map((line) => line.split('\t'))
}

/**
 * Lit le dump et retourne les catégories et transactions parsées.
 * Colonnes catégorie : id, name, title, color, groupe, keywords
 * Colonnes transaction : id, transactionId, transactionDate, description,
 *                        amount, createdAt, updatedAt, categoryId
 */
function parseDump() {
  const sql = fs.readFileSync(DUMP_PATH, 'utf8')

  const categoryBlock = extractCopyBlock(sql, 'category')
  const transactionBlock = extractCopyBlock(sql, 'transaction')

  const categories = parseCopyBlock(categoryBlock).map((cols) => ({
    sourceId: Number(cols[0]),
    name: fixMojibake(cols[1]),
    title: fixMojibake(cols[2]),
    color: fixMojibake(cols[3]),
    groupe: fixMojibake(cols[4]),
    keywords: fixMojibake(cols[5]),
  }))

  const transactions = parseCopyBlock(transactionBlock).map((cols) => {
    const transactionDate = fixMojibake(cols[2])
    const [y, m] = transactionDate.split('-').map(Number)
    return {
      sourceId: Number(cols[0]),
      transactionId: fixMojibake(cols[1]),
      transactionDate,
      year: y,
      month: m,
      description: fixMojibake(cols[3]),
      amount: round2(cols[4]),
      createdAt: toDate(fixMojibake(cols[5])),
      updatedAt: toDate(fixMojibake(cols[6])),
      categoryId: Number(cols[7]),
    }
  })

  return { categories, transactions }
}

/** Fusionne deux listes de mots-clés séparées par virgules sans perte. */
function mergeKeywords(existing, incoming) {
  const split = (s) =>
    (s || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
  const set = new Set(split(existing))
  split(incoming).forEach((k) => set.add(k))
  return [...set].join(',')
}

async function syncCategories(categories) {
  let upserted = 0

  for (const cat of categories) {
    const slug = cat.title
    const existing = await prisma.category.findUnique({ where: { id: slug } })

    if (existing) {
      await prisma.category.update({
        where: { id: slug },
        data: {
          name: cat.name,
          groupe: cat.groupe,
          color: cat.color,
          keywords: mergeKeywords(existing.keywords, cat.keywords),
        },
      })
    } else {
      await prisma.category.create({
        data: {
          id: slug,
          name: cat.name,
          groupe: cat.groupe,
          color: cat.color,
          keywords: cat.keywords,
        },
      })
    }
    upserted++
  }

  // Normalisation `unknown` / `unknow` : le seed historique utilisait le
  // typo `unknow`. On re-pointe les transactions puis on supprime `unknow`.
  const unknow = await prisma.category.findUnique({ where: { id: 'unknow' } })
  if (unknow) {
    await prisma.transaction.updateMany({
      where: { categorieId: 'unknow' },
      data: { categorieId: 'unknown' },
    })
    await prisma.category.delete({ where: { id: 'unknow' } })
  }

  return { upserted, normalizedUnknow: Boolean(unknow) }
}

async function importTransactions(transactions, slugById) {
  // Déduplication : on ne conserve que les clés absentes de la base cible.
  const existing = await prisma.transaction.findMany({
    select: { transactionId: true },
  })
  const existingIds = new Set(
    existing.map((t) => t.transactionId).filter(Boolean)
  )

  const seen = new Set()
  const toInsert = []
  let unresolved = 0

  for (const t of transactions) {
    if (existingIds.has(t.transactionId) || seen.has(t.transactionId)) {
      continue
    }
    seen.add(t.transactionId)

    const categorieId = slugById.get(t.categoryId)
    if (!categorieId) {
      unresolved++
      continue
    }

    toInsert.push({
      transactionId: t.transactionId,
      transactionDate: t.transactionDate,
      year: t.year,
      month: t.month,
      description: t.description,
      amount: t.amount,
      categorieId,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    })
  }

  if (unresolved > 0) {
    throw new Error(
      `${unresolved} transaction(s) avec categoryId non résolu. Arrêt de l'import.`
    )
  }

  let inserted = 0
  const BATCH = 1000
  for (let i = 0; i < toInsert.length; i += BATCH) {
    const batch = toInsert.slice(i, i + BATCH)
    const res = await prisma.transaction.createMany({
      data: batch,
      skipDuplicates: true,
    })
    inserted += res.count
  }

  return { inserted, skipped: transactions.length - inserted }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run')

  const { categories, transactions } = parseDump()
  console.log(
    `Parsé depuis ${path.basename(DUMP_PATH)} : ${categories.length} catégories, ${transactions.length} transactions`
  )

  // Index source categoryId (int) → slug cible (Category.id / title).
  const slugById = new Map(
    categories.map((c) => [c.sourceId, c.title])
  )

  if (dryRun) {
    console.log('Mode dry-run : aucune écriture en base.')
    console.log('Slugs :', [...new Set(categories.map((c) => c.title))].join(', '))
    console.log('Exemple transaction :', transactions[0])
    await prisma.$disconnect()
    return
  }

  const catResult = await syncCategories(categories)
  console.log(
    `Catégories synchronisées : ${catResult.upserted} upsertées` +
      (catResult.normalizedUnknow ? ', `unknow` normalisé vers `unknown`' : '')
  )

  const txResult = await importTransactions(transactions, slugById)
  console.log(
    `Transactions : ${txResult.inserted} insérées, ${txResult.skipped} déjà présentes (idempotence)`
  )
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (e) => {
    console.error('Erreur pendant l\'intégration :', e)
    await prisma.$disconnect()
    process.exit(1)
  })