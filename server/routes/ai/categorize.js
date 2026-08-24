import { GoogleGenerativeAI } from "@google/generative-ai";

export default defineEventHandler(async (event) => {
    const body = await readBody(event);
    const { description, categories, examples } = body;

    // Validate required fields
    if (!description || !categories || !Array.isArray(categories)) {
        return {
            error: "INVALID_REQUEST",
            message: "description and categories array are required",
        };
    }

    const apiKey = process.env.GOOGLE_API_KEY_CATEGORY;
    if (!apiKey) {
        return {
            error: "API_KEY_MISSING",
            message: "GOOGLE_API_KEY_CATEGORY is not configured in .env",
        };
    }

    // Build the categories list for the prompt
    const categoriesList = categories
        .map((cat) => `- ${cat.id}: ${cat.name} → mots-clés: ${cat.keywords || ""}`)
        .join("\n");

    // Build the examples table for the prompt
    let examplesTable = "";
    if (examples && Array.isArray(examples) && examples.length > 0) {
        examplesTable = examples
            .map((ex) => `| ${ex.description} | ${ex.categoryName} |`)
            .join("\n");
        examplesTable = `| Description | Catégorie |\n|-------------|-----------|\n${examplesTable}`;
    }

    const prompt = `Tu es un expert en classification de transactions bancaires personnelles.

CONTEXTE :
Voici les catégories disponibles avec leurs mots-clés associés :
${categoriesList}

EXEMPLES DE TRANSACTIONS CLASSIFIÉES :
${examplesTable}

TRANSACTION À CLASSIFIER :
Description : "${description}"

INSTRUCTIONS :
1. Analyse la description pour identifier le commerçant, le service ou la nature de la dépense.
2. Choisis la catégorie la plus appropriée parmi la liste.
3. Si plusieurs catégories sont possibles, choisis la plus probable.
4. Si aucune catégorie ne correspond vraiment, utilise "unknown".

Retourne UNIQUEMENT ce JSON (pas de markdown, pas de texte autour) :
{"categorieId":"<id>","confidence":<0-100>,"reasoning":"<1 phrase>"}`;

    try {
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: "gemini-3.5-flash-lite" });

        // Set a 5-second timeout using Promise.race
        const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error("AI_TIMEOUT")), 10000)
        );

        const result = await Promise.race([
            model.generateContent({
                contents: [{ role: "user", parts: [{ text: prompt }] }],
            }),
            timeoutPromise,
        ]);

        const responseText = result.response.text();

        // Try to parse the JSON from the response
        // The AI might wrap it in markdown code blocks, so strip those
        let cleanedResponse = responseText.trim();
        cleanedResponse = cleanedResponse.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/i, "");

        const parsed = JSON.parse(cleanedResponse);

        // Validate the response structure
        if (!parsed.categorieId || typeof parsed.confidence !== "number") {
            throw new Error("Invalid AI response structure");
        }

        return {
            categorieId: parsed.categorieId,
            confidence: Math.min(100, Math.max(0, parsed.confidence)),
            reasoning: parsed.reasoning || "",
        };
    } catch (error) {
        console.error("AI categorization error:", error.message);

        if (error.message === "AI_TIMEOUT") {
            return {
                error: "AI_TIMEOUT",
                message: "L'appel à Gemini a dépassé le délai de 10 secondes",
            };
        }

        return {
            error: "AI_SERVICE_UNAVAILABLE",
            message: error.message || "Gemini API returned an error",
        };
    }
});