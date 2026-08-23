import slugify from 'slugify'
import { matchCategories } from '~/lib/matchCategories.mjs'

const FORMAT_PC_FINANCE = 'pcf'
const FORMAT_MANUVIE = 'manuvie'

// Mapping des colonnes pour chaque format.
// PC Finance (6 colonnes) : Description=0, Catégorie=1, Nom du titulaire=2,
//                           Date=3, Heure=4, Montant=5
const PC_FINANCE = {
  description: 0,
  date: 3,
  amount: 5,
}

// Manuvie (4 colonnes) : compte=0, date=1, montant=2, description=3
const MANUVIE = {
  description: 3,
  date: 1,
  amount: 2,
}

const PC_FINANCE_HEADER = ['Description', 'Catégorie', 'Nom du titulaire']
const MANUVIE_HEADER = ['compte', 'date', 'montant', 'description']

const DATE_REGEX = /^\d{2}\/\d{2}\/\d{4}$/
const AMOUNT_REGEX = /^-?\d+\.\d{2}$/

function readFileAsText(file, encoding) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsText(file, encoding)
  })
}

/**
 * Lit le fichier en utf-8, avec repli iso-8859-1 si des caractères de
 * remplacement (U+FFFD) sont détectés (mojibake).
 */
async function readFileWithEncoding(file) {
  const utf8 = await readFileAsText(file, 'utf-8')
  if (String(utf8).includes('\uFFFD')) {
    return readFileAsText(file, 'iso-8859-1')
  }
  return utf8
}

function normalizeHeaderCells(row) {
  return row.map((cell) => String(cell ?? '').trim().toLowerCase())
}

function hasRecognizedHeader(firstRow) {
  if (!Array.isArray(firstRow)) return false
  const header = normalizeHeaderCells(firstRow)
  const hasPcHeader = PC_FINANCE_HEADER.every((h) => header.includes(h.toLowerCase()))
  const hasManuvieHeader = MANUVIE_HEADER.every((h) => header.includes(h.toLowerCase()))
  return hasPcHeader || hasManuvieHeader
}

/**
 * Détecte le format du CSV.
 * Priorité 1 : analyse de l'en-tête (1re ligne).
 * Priorité 2 (repli) : nombre de colonnes (6 -> PC Finance, 4 -> Manuvie).
 * Retourne le format ou null si non reconnu.
 */
function detectFormat(firstRow, columnCount) {
  if (!Array.isArray(firstRow)) return null

  const header = normalizeHeaderCells(firstRow)

  const hasPcHeader = PC_FINANCE_HEADER.every((h) => header.includes(h.toLowerCase()))
  const hasManuvieHeader = MANUVIE_HEADER.every((h) => header.includes(h.toLowerCase()))

  if (hasPcHeader) return FORMAT_PC_FINANCE
  if (hasManuvieHeader) return FORMAT_MANUVIE

  if (columnCount === 6) return FORMAT_PC_FINANCE
  if (columnCount === 4) return FORMAT_MANUVIE

  return null
}

function cell(row, index) {
  return row[index] === undefined || row[index] === null ? '' : String(row[index]).trim()
}

/**
 * Normalise et valide une ligne CSV.
 * Retourne `{ transaction }` si valide, sinon `{ error }` avec un motif.
 */
function normalizeRow(row, mapping) {
  const date = cell(row, mapping.date)
  const amount = cell(row, mapping.amount)
  const description = cell(row, mapping.description)

  if (!DATE_REGEX.test(date)) {
    return { error: 'date invalide' }
  }

  if (!AMOUNT_REGEX.test(amount)) {
    return { error: 'montant invalide' }
  }

  const month = Number(date.split('/')[0])
  const year = Number(date.split('/')[2])
  const numericAmount = Math.round(Number(amount) * 100) / 100

  const transactionId = slugify(
    date.replace(/\//g, '') +
      amount.replace('.', '') +
      description.replace(/\s/g, '').substring(0, 5)
  )

  return {
    transaction: {
      transactionId,
      transactionDate: date,
      year,
      month,
      description,
      amount: numericAmount,
    },
  }
}

/**
 * Assigne une catégorie à chaque transaction via `matchCategories`.
 * Retourne `{ transactions, conflicts }` :
 * - `transactions` : transactions sans conflit, avec `categorieId` résolu.
 * - `conflicts` : liste de `{ transaction, description, categories }`.
 */
export function assignCategories(transactions, categories) {
  const assigned = []
  const conflicts = []

  for (const transaction of transactions || []) {
    const result = matchCategories(transaction.description, categories)
    if (result.conflicts) {
      conflicts.push({
        transaction,
        description: transaction.description,
        categories: result.conflicts[0].categories,
      })
    } else {
      assigned.push({ ...transaction, categorieId: result.categorieId })
    }
  }

  return { transactions: assigned, conflicts }
}

export function useCsvImport() {
  /**
   * Parse un fichier CSV et retourne `{ transactions, ignored, errors }`.
   */
  async function parseCsvFile(file) {
    const Papa = await import('papaparse')
    const text = await readFileWithEncoding(file)

    const results = Papa.default.parse(text, { skipEmptyLines: true })
    const data = results.data || []

    if (data.length === 0) {
      return { transactions: [], ignored: [], errors: ['Fichier vide ou illisible'] }
    }

    const firstRow = data[0]
    const format = detectFormat(firstRow, firstRow.length)

    if (!format) {
      return { transactions: [], ignored: [], errors: ['Format de fichier non reconnu'] }
    }

    const mapping = format === FORMAT_PC_FINANCE ? PC_FINANCE : MANUVIE
    const rows = hasRecognizedHeader(firstRow) ? data.slice(1) : data

    const transactions = []
    const ignored = []

    for (const row of rows) {
      const result = normalizeRow(row, mapping)
      if (result.error) {
        ignored.push({ reason: result.error, row })
      } else {
        transactions.push(result.transaction)
      }
    }

    return { transactions, ignored, errors: [] }
  }

  return { parseCsvFile }
}