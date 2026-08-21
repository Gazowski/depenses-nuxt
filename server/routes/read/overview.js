import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const rawMonths = query.months

    // Valider : seules les valeurs 3, 6, 12, 24, 60 et 'all' sont acceptées
    let months
    if (rawMonths === 'all') {
      months = 'all'
    } else {
      months = parseInt(rawMonths) || 6
      const allowedMonths = [3, 6, 12, 24, 60]
      if (!allowedMonths.includes(months)) {
        months = 6
      }
    }

    const now = new Date()
    let startYear, startMonth

    if (months === 'all') {
      // Pas de filtre de date : on prend tout
      startYear = 0
      startMonth = 1
    } else {
      // Calculer la date de début (N mois en arrière)
      const startDate = new Date(now.getFullYear(), now.getMonth() - months + 1, 1)
      startYear = startDate.getFullYear()
      startMonth = startDate.getMonth() + 1 // getMonth() retourne 0-11
    }

    // Récupérer les catégories de type « Dépense » (nom, couleur, id)
    const categories = await prisma.category.findMany({
      where: {
        groupe: 'Dépense',
      },
      select: {
        id: true,
        name: true,
        color: true,
      },
    })
    const categoryIds = categories.map((c) => c.id)

    // Construire la condition WHERE : on filtre par year/month pour éviter
    // les problèmes de comparaison de strings MM/DD/YYYY
    const whereConditions = []

    if (months === 'all') {
      // Aucun filtre de date
      whereConditions.push({})
    } else if (startYear === now.getFullYear()) {
      // Même année : du mois de début au mois courant
      whereConditions.push({
        year: startYear,
        month: { gte: startMonth, lte: now.getMonth() + 1 },
      })
    } else {
      // Année de début : du mois de début à décembre
      whereConditions.push({
        year: startYear,
        month: { gte: startMonth },
      })
      // Années intermédiaires (s'il y en a)
      for (let y = startYear + 1; y < now.getFullYear(); y++) {
        whereConditions.push({ year: y })
      }
      // Année courante : de janvier au mois courant
      whereConditions.push({
        year: now.getFullYear(),
        month: { lte: now.getMonth() + 1 },
      })
    }

    // Récupérer les transactions de dépenses sur la période,
    // uniquement pour les catégories de type « Dépense »
    const baseWhere = {
      amount: { lt: 0 },
      categorieId: { in: categoryIds },
    }

    const where = months === 'all'
      ? baseWhere
      : { ...baseWhere, OR: whereConditions }

    const transactions = await prisma.transaction.findMany({
      where,
      select: {
        month: true,
        year: true,
        amount: true,
        categorieId: true,
      },
    })

    // Agréger par (year, month, categorieId)
    const aggregationMap = new Map()
    for (const t of transactions) {
      const key = `${t.year}-${t.month}-${t.categorieId}`
      if (aggregationMap.has(key)) {
        aggregationMap.set(key, aggregationMap.get(key) + t.amount)
      } else {
        aggregationMap.set(key, t.amount)
      }
    }

    // Construire le résultat
    const result = []
    for (const [key, total] of aggregationMap) {
      const [yearStr, monthStr, categorieId] = key.split('-')
      const year = parseInt(yearStr)
      const month = parseInt(monthStr)
      const category = categories.find((c) => c.id === categorieId)

      result.push({
        year,
        month,
        categorieId,
        categorieName: category ? category.name : 'Inconnu',
        categorieColor: category ? category.color : '#999999',
        total: Math.round(Math.abs(total) * 100) / 100, // valeur absolue arrondie à 2 décimales
      })
    }

    // Trier par année puis mois
    result.sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year
      return a.month - b.month
    })

    return result
  } catch (error) {
    console.error('Error fetching overview data:', error)
    return []
  }
})