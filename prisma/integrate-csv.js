/**
 * Script d'intégration des fichiers CSV convertis (format B) vers la base de données.
 *
 * Lit un fichier CSV au format `mm/dd/yyyy,"description",montant`
 * et insère les transactions dans la table Transaction avec déduplication.
 *
 * Usage :
 *   node prisma/integrate-csv.js "archive/mon-fichier.csv"
 *   node prisma/integrate-csv.js "archive/mon-fichier.csv" --dry-run
 */

const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()

/** Arrondit un montant à 2 décimales pour éviter les artefacts Float. */
function round2(value) {
  return Math.round(Number(value) * 100) / 100
}

/**
 * Parse une ligne CSV au format B : mm/dd/yyyy,"description",montant
 * Retourne { transactionDate, year, month, description, amount } ou null si invalide.
 */
function parseCsvLine(line) {
  // Regex : date mm/dd/yyyy , "description" , montant (négatif possible)
  const regex = /^(\d{2}\/\d{2}\/\d{4}),"(.+)",(-?\d+\.?\d*)$/
  const match = line.trim().match(regex)
  if (!match) return null

  const [, dateStr, description, amountStr] = match
  const [month, day, year] = dateStr.split('/').map(Number)

  return {
    transactionDate: dateStr,
    year,
    month,
    description: description.trim(),
    amount: round2(amountStr),
  }
}

/**
 * Génère un transactionId unique à partir des données de la transaction.
 * Format : hash MD5 de `date|description|amount`
 */
function generateTransactionId(transactionDate, description, amount) {
  const raw = `${transactionDate}|${description}|${amount}`
  return crypto.createHash('md5').update(raw).digest('hex')
}

/**
 * Parse le fichier CSV et retourne un tableau de transactions parsées.
 */
function parseCsvFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf-8')
  const lines = raw.split(/\r?\n/).filter((l) => l.trim() !== '')

  const transactions = []
  const errors = []

  for (let i = 0; i < lines.length; i++) {
    const parsed = parseCsvLine(lines[i])
    if (parsed) {
      parsed.transactionId = generateTransactionId(
        parsed.transactionDate,
        parsed.description,
        parsed.amount
      )
      transactions.push(parsed)
    } else {
      errors.push({ line: i + 1, content: lines[i].substring(0, 80) })
    }
  }

  return { transactions, errors }
}

/**
 * S'assure que la catégorie `unknown` existe en base.
 * Retourne son ID.
 */
async function ensureUnknownCategory() {
  let unknown = await prisma.category.findUnique({ where: { id: 'unknown' } })
  if (!unknown) {
    unknown = await prisma.category.create({
      data: {
        id: 'unknown',
        name: 'Inconnu',
        groupe: 'default',
        color: '#9E9E9E',
        keywords: '',
      },
    })
    console.log('Catégorie `unknown` créée.')
  }
  return unknown.id
}

/**
 * Importe les transactions en base avec déduplication par transactionId.
 */
async function importTransactions(transactions, categorieId) {
  // Récupère les transactionId déjà présents en base
  const existing = await prisma.transaction.findMany({
    select: { transactionId: true },
  })
  const existingIds = new Set(
    existing.map((t) => t.transactionId).filter(Boolean)
  )

  // Filtre : ne garde que les nouvelles transactions
  const seen = new Set()
  const toInsert = []

  for (const t of transactions) {
    if (existingIds.has(t.transactionId) || seen.has(t.transactionId)) {
      continue
    }
    seen.add(t.transactionId)

    toInsert.push({
      transactionId: t.transactionId,
      transactionDate: t.transactionDate,
      year: t.year,
      month: t.month,
      description: t.description,
      amount: t.amount,
      categorieId,
    })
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
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const filePath = args.find((a) => a !== '--dry-run')

  if (!filePath) {
    console.error('❌  Merci de fournir le chemin du fichier CSV à intégrer.')
    console.error('    Usage : node prisma/integrate-csv.js "archive/mon-fichier.csv" [--dry-run]')
    process.exit(1)
  }

  const absolutePath = path.resolve(process.cwd(), filePath)
  if (!fs.existsSync(absolutePath)) {
    console.error(`❌  Fichier introuvable : ${absolutePath}`)
    process.exit(1)
  }

  // Parse
  const { transactions, errors } = parseCsvFile(absolutePath)
  console.log(
    `📄  Fichier : ${path.basename(filePath)}`
  )
  console.log(
    `    ${transactions.length} transaction(s) parsée(s)` +
      (errors.length > 0 ? `, ${errors.length} ligne(s) ignorée(s)` : '')
  )

  if (errors.length > 0) {
    console.log('\n⚠️  Lignes ignorées :')
    errors.forEach((e) =>
      console.log(`    Ligne ${e.line} : ${e.content}...`)
    )
  }

  if (transactions.length === 0) {
    console.log('Aucune transaction à importer.')
    await prisma.$disconnect()
    return
  }

  if (dryRun) {
    console.log('\n🔍  Mode dry-run : aucune écriture en base.')
    console.log('    Aperçu (5 premières) :')
    transactions.slice(0, 5).forEach((t) =>
      console.log(`      ${t.transactionDate} | ${t.description} | ${t.amount}`)
    )
    if (transactions.length > 5) {
      console.log(`      ... et ${transactions.length - 5} autre(s)`)
    }
    await prisma.$disconnect()
    return
  }

  // Catégorie unknown
  const categorieId = await ensureUnknownCategory()

  // Import
  const result = await importTransactions(transactions, categorieId)
  console.log(
    `\n✅  Import terminé : ${result.inserted} insérée(s), ${result.skipped} déjà présente(s) (idempotence)`
  )
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (e) => {
    console.error("Erreur pendant l'intégration :", e)
    await prisma.$disconnect()
    process.exit(1)
  })