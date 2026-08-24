// get all transactions
// import prismas client
import { PrismaClient } from "@prisma/client";
import * as dotenv from "dotenv"

export default defineEventHandler(async (event) => {
    dotenv.config();
    console.log('--------------------------')
    console.log('process.env.DATABASE_URL', process.env.DATABASE_URL)
    console.log('--------------------------')
    const prisma = new PrismaClient();

    // get params from url
    let params = await readBody(event);

    // Extract special params that are not direct Prisma where clauses
    const { excludeCategorieId, limit, ...whereParams } = params || {};

    // Build the where clause
    const where = { ...whereParams };

    // Handle excludeCategorieId: convert to NOT filter
    if (excludeCategorieId) {
        where.NOT = { categorieId: excludeCategorieId };
    }

    // Build the query options
    const queryOptions = {
        where,
        include: {
            categorie: true,
        },
    };

    // Handle limit
    if (limit) {
        queryOptions.take = limit;
    }

    // get all transactions that match the query
    const transactions = await prisma.transaction.findMany(queryOptions);


    return transactions;
}
);
