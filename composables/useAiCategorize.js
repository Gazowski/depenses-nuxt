/**
 * Composable for the AI-assisted categorization flow.
 *
 * Encapsulates all logic for:
 * - Loading unknown transactions and categories
 * - Extracting unique descriptions
 * - Calling the AI categorization endpoint
 * - Managing the flow state (current description, progress, etc.)
 * - Applying categories to selected transactions
 */

export function useAiCategorize() {
    // --- State ---
    const allUnknownTransactions = ref([]);
    const categories = ref([]);
    const descriptions = ref([]);
    const currentIndex = ref(0);
    const aiSuggestion = ref(null);
    const isLoading = ref(false);
    const isApplying = ref(false);
    const error = ref(null);
    const selectedCategoryId = ref(null);
    const selectedTransactionIds = ref(new Set());
    const appliedMessage = ref("");
    const flowComplete = ref(false);

    // --- Computed ---
    const currentDescription = computed(() => {
        if (descriptions.value.length === 0) return null;
        return descriptions.value[currentIndex.value] || null;
    });

    const transactionsForCurrentDescription = computed(() => {
        if (!currentDescription.value) return [];
        return allUnknownTransactions.value.filter(
            (t) => t.description === currentDescription.value
        );
    });

    const progress = computed(() => {
        const total = descriptions.value.length;
        if (total === 0) return { current: 0, total: 0, percentage: 0 };
        return {
            current: currentIndex.value,
            total,
            percentage: Math.round((currentIndex.value / total) * 100),
        };
    });

    const remainingUnknownCount = computed(() => {
        // Count transactions that are still unknown (not yet processed in this session)
        return allUnknownTransactions.value.filter(
            (t) => !descriptions.value.slice(0, currentIndex.value).includes(t.description)
        ).length;
    });

    // --- Methods ---

    /**
     * Load all unknown transactions and categories.
     * Extracts unique descriptions and initializes the flow.
     */
    async function startFlow() {
        isLoading.value = true;
        error.value = null;
        flowComplete.value = false;
        currentIndex.value = 0;
        aiSuggestion.value = null;
        selectedCategoryId.value = null;
        selectedTransactionIds.value = new Set();
        appliedMessage.value = "";

        try {
            // Load categories
            const categoriesData = await $fetch("/read/category");
            categories.value = categoriesData;

            // Load all transactions with categorieId = 'unknown'
            // We use a broad filter — the read/transactions endpoint accepts a body
            const unknownTransactions = await $fetch("/read/transactions", {
                method: "POST",
                body: { categorieId: "unknown" },
            });

            allUnknownTransactions.value = unknownTransactions;

            // Extract unique descriptions
            const uniqueDescriptions = [
                ...new Set(unknownTransactions.map((t) => t.description)),
            ];
            descriptions.value = uniqueDescriptions;

            if (uniqueDescriptions.length === 0) {
                flowComplete.value = true;
            } else {
                // Start with the first description
                await fetchAiSuggestion(uniqueDescriptions[0]);
            }
        } catch (err) {
            error.value = "Erreur lors du chargement des données : " + err.message;
        } finally {
            isLoading.value = false;
        }
    }

    /**
     * Fetch AI suggestion for a given description.
     */
    async function fetchAiSuggestion(description) {
        isLoading.value = true;
        error.value = null;
        aiSuggestion.value = null;
        selectedCategoryId.value = null;
        selectedTransactionIds.value = new Set();
        appliedMessage.value = "";

        try {
            // Get 3-5 random examples of already-categorized transactions
            const categorizedExamples = await fetchCategorizedExamples(5);

            const response = await $fetch("/ai/categorize", {
                method: "POST",
                body: {
                    description,
                    categories: categories.value.map((c) => ({
                        id: c.id,
                        name: c.name,
                        keywords: c.keywords,
                    })),
                    examples: categorizedExamples,
                },
            });

            if (response.error) {
                // AI service error — fallback to manual mode
                aiSuggestion.value = {
                    categorieId: "unknown",
                    confidence: 0,
                    reasoning: response.message || "Erreur du service IA",
                };
                error.value = response.message;
            } else {
                aiSuggestion.value = response;
                selectedCategoryId.value = response.categorieId;
            }
        } catch (err) {
            // Network or parsing error — fallback to manual mode
            aiSuggestion.value = {
                categorieId: "unknown",
                confidence: 0,
                reasoning: "Erreur de communication avec le service IA",
            };
            error.value = "Erreur IA : " + err.message;
            selectedCategoryId.value = "unknown";
        } finally {
            isLoading.value = false;
        }
    }

    /**
     * Fetch a few examples of already-categorized transactions for few-shot prompting.
     */
    async function fetchCategorizedExamples(count = 5) {
        try {
            // Get transactions that are NOT unknown
            const categorized = await $fetch("/read/transactions", {
                method: "POST",
                body: { excludeCategorieId: "unknown", limit: count },
            });

            if (!Array.isArray(categorized) || categorized.length === 0) {
                return [];
            }

            // Map to { description, categoryName }
            return categorized.map((t) => ({
                description: t.description,
                categoryName: t.categorie?.name || "Inconnue",
            }));
        } catch {
            return [];
        }
    }

    /**
     * User validates a category (either the AI suggestion or a manual correction).
     */
    function validateCategory(categorieId) {
        selectedCategoryId.value = categorieId;

        // Auto-select all transactions for the current description
        const txIds = transactionsForCurrentDescription.value.map((t) => t.id);
        selectedTransactionIds.value = new Set(txIds);
    }

    /**
     * Toggle a transaction's selection.
     */
    function toggleTransaction(id) {
        const newSet = new Set(selectedTransactionIds.value);
        if (newSet.has(id)) {
            newSet.delete(id);
        } else {
            newSet.add(id);
        }
        selectedTransactionIds.value = newSet;
    }

    /**
     * Apply the selected category to all checked transactions.
     */
    async function applyCategory() {
        if (!selectedCategoryId.value) return;
        if (selectedTransactionIds.value.size === 0) return;

        isApplying.value = true;
        error.value = null;

        const selectedIds = [...selectedTransactionIds.value];
        const categoryName =
            categories.value.find((c) => c.id === selectedCategoryId.value)?.name ||
            "Inconnue";

        try {
            // Update each transaction individually (the existing API only handles one at a time)
            // Use sequential updates to avoid overwhelming the server and prevent 404 race conditions
            for (const id of selectedIds) {
                await $fetch("/update/transaction", {
                    method: "PUT",
                    body: { id, categorieId: selectedCategoryId.value },
                });
            }

            appliedMessage.value = `${selectedIds.length} transaction(s) associée(s) à ${categoryName}`;

            // Remove processed transactions from the local list
            allUnknownTransactions.value = allUnknownTransactions.value.filter(
                (t) => !selectedIds.includes(t.id)
            );
        } catch (err) {
            error.value = "Erreur lors de la mise à jour : " + err.message;
        } finally {
            isApplying.value = false;
        }
    }

    /**
     * Move to the next description.
     * Returns true if there is a next description, false if the flow is complete.
     */
    async function nextDescription() {
        appliedMessage.value = "";

        // Re-extract unique descriptions from remaining unknown transactions
        const remainingDescriptions = [
            ...new Set(allUnknownTransactions.value.map((t) => t.description)),
        ];
        descriptions.value = remainingDescriptions;

        if (remainingDescriptions.length === 0) {
            flowComplete.value = true;
            return false;
        }

        // If currentIndex is beyond the new list, reset to 0
        if (currentIndex.value >= remainingDescriptions.length) {
            currentIndex.value = 0;
        }

        // Fetch AI suggestion for the current description
        const desc = remainingDescriptions[currentIndex.value];
        if (desc) {
            await fetchAiSuggestion(desc);
        }

        return true;
    }

    /**
     * Quit the flow and reset state.
     */
    function quitFlow() {
        allUnknownTransactions.value = [];
        categories.value = [];
        descriptions.value = [];
        currentIndex.value = 0;
        aiSuggestion.value = null;
        isLoading.value = false;
        isApplying.value = false;
        error.value = null;
        selectedCategoryId.value = null;
        selectedTransactionIds.value = new Set();
        appliedMessage.value = "";
        flowComplete.value = false;
    }

    return {
        // State
        allUnknownTransactions,
        categories,
        descriptions,
        currentIndex,
        aiSuggestion,
        isLoading,
        isApplying,
        error,
        selectedCategoryId,
        selectedTransactionIds,
        appliedMessage,
        flowComplete,

        // Computed
        currentDescription,
        transactionsForCurrentDescription,
        progress,
        remainingUnknownCount,

        // Methods
        startFlow,
        fetchAiSuggestion,
        validateCategory,
        toggleTransaction,
        applyCategory,
        nextDescription,
        quitFlow,
    };
}