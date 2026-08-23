// add a route to update categories
// import prismas client
import { PrismaClient } from "@prisma/client";

export default defineEventHandler(async (event) => {
    const category = await readBody(event);
    const prisma = new PrismaClient();

    // Séparer l'identifiant (utilisé dans `where`) des champs modifiables
    // pour éviter de passer la clé primaire dans `data` (non modifiable).
    const { id, ...data } = category || {};

    const updateCategory = await prisma.category.update({
        where: {
            id,
        },
        data,
    })
    .catch((error) => {
        console.log(error);
    });

    return updateCategory;
});