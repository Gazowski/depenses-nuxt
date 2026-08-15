import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

export default defineEventHandler(async (event) => {
  try {
    const transactions = await prisma.transaction.findMany({
      select: {
        year: true,
        month: true,
      },
      distinct: ['year', 'month'],
      orderBy: [
        { year: 'desc' },
        { month: 'asc' },
      ],
    })

    // Regrouper les mois par année
    const yearsMap = new Map()
    for (const { year, month } of transactions) {
      if (!yearsMap.has(year)) {
        yearsMap.set(year, [])
      }
      yearsMap.get(year).push(month)
    }

    // Convertir en tableau trié par année décroissante
    const result = []
    for (const [year, months] of yearsMap) {
      result.push({ year, months })
    }
    // Déjà trié par la requête SQL, mais on s'assure du tri décroissant
    result.sort((a, b) => b.year - a.year)

    return result
  } catch (error) {
    console.error('Error fetching years:', error)
    return []
  }
})