<script setup>
import { useAiCategorize } from "~/composables/useAiCategorize";

definePageMeta({
    layout: "default",
});

const {
    // State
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
} = useAiCategorize();

// Step in the UI flow: 'ai-proposal' | 'select-transactions'
const step = ref("ai-proposal");

// Start the flow on mount
onMounted(() => {
    startFlow();
});

// Get category name by id
function getCategoryName(id) {
    const cat = categories.value.find((c) => c.id === id);
    return cat ? cat.name : "Inconnue";
}

// Get category color by id
function getCategoryColor(id) {
    const cat = categories.value.find((c) => c.id === id);
    return cat ? cat.color : "#6b7280";
}

// Champ éditable pour le nouveau mot-clé à associer
const validationKeyword = ref("");

// Réinitialiser le mot-clé quand la description change
watch(currentDescription, (newDesc) => {
    validationKeyword.value = newDesc || "";
});

// Handle validation of the category (persist keyword + validate)
async function handleValidate() {
    if (!selectedCategoryId.value) return;

    // Persister le nouveau mot-clé dans la catégorie sélectionnée
    const trimmedKeyword = validationKeyword.value.trim();
    if (trimmedKeyword) {
        try {
            const category = categories.value.find((c) => c.id === selectedCategoryId.value);
            if (category) {
                const existingKeywords = category.keywords
                    ? category.keywords.split(",").map((k) => k.trim()).filter(Boolean)
                    : [];
                if (!existingKeywords.includes(trimmedKeyword)) {
                    existingKeywords.push(trimmedKeyword);
                    const updatedKeywords = existingKeywords.join(", ");
                    await $fetch("/update/category", {
                        method: "PUT",
                        body: { id: selectedCategoryId.value, keywords: updatedKeywords },
                    });
                    category.keywords = updatedKeywords;
                }
            }
        } catch (err) {
            console.error("Erreur lors de l'ajout du mot-clé :", err.message);
        }
    }

    validateCategory(selectedCategoryId.value);
    step.value = "select-transactions";
}

// Handle applying the category
async function handleApply() {
    await applyCategory();
    // Stay on the same step to show the confirmation message
}

// Handle moving to the next description
async function handleNext() {
    step.value = "ai-proposal";
    const hasNext = await nextDescription();
    if (!hasNext) {
        // flowComplete is already set by nextDescription
    }
}

// Handle quitting the flow
function handleQuit() {
    quitFlow();
    navigateTo("/");
}

// --- Transaction detail modal ---
const transactionModalVisible = ref(false);
const modalTransaction = ref(null);

function openTransactionModal(tx) {
    modalTransaction.value = tx;
    transactionModalVisible.value = true;
}

// --- Keyword management ---
const newKeyword = ref("");
const isAddingKeyword = ref(false);
const keywordMessage = ref("");

async function addKeyword() {
    if (!newKeyword.value.trim() || !selectedCategoryId.value) return;
    isAddingKeyword.value = true;
    keywordMessage.value = "";

    try {
        const category = categories.value.find((c) => c.id === selectedCategoryId.value);
        if (!category) return;

        const existingKeywords = category.keywords
            ? category.keywords.split(",").map((k) => k.trim()).filter(Boolean)
            : [];

        // Add the new keyword if not already present
        const trimmedKeyword = newKeyword.value.trim();
        if (!existingKeywords.includes(trimmedKeyword)) {
            existingKeywords.push(trimmedKeyword);
            const updatedKeywords = existingKeywords.join(", ");

            await $fetch("/update/category", {
                method: "PUT",
                body: { id: selectedCategoryId.value, keywords: updatedKeywords },
            });

            // Update local category cache
            category.keywords = updatedKeywords;
            keywordMessage.value = `Mot-clé "${trimmedKeyword}" ajouté à la catégorie "${category.name}".`;
        } else {
            keywordMessage.value = `Le mot-clé "${trimmedKeyword}" existe déjà dans cette catégorie.`;
        }
        newKeyword.value = "";
    } catch (err) {
        keywordMessage.value = "Erreur lors de l'ajout du mot-clé : " + err.message;
    } finally {
        isAddingKeyword.value = false;
    }
}

// Format date for display
function formatDate(dateStr) {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    return d.toLocaleDateString("fr-CA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    });
}

// Format amount for display
function formatAmount(amount) {
    return new Intl.NumberFormat("fr-CA", {
        style: "currency",
        currency: "CAD",
    }).format(amount);
}
</script>

<template>
    <div class="p-4">
        <!-- Header -->
        <div class="mb-4">
            <h1 class="text-2xl font-bold mb-2">Catégorisation assistée</h1>

            <!-- Progress bar -->
            <div v-if="!flowComplete && descriptions.length > 0" class="mb-3">
                <div class="flex justify-content-between text-sm text-color-secondary mb-1">
                    <span>Description {{ progress.current + 1 }} sur {{ progress.total }}</span>
                    <span>{{ remainingUnknownCount }} transaction(s) inconnue(s) restante(s)</span>
                </div>
                <ProgressBar :value="progress.percentage" />
            </div>
        </div>

        <!-- Empty state: no unknown transactions -->
        <div
            v-if="flowComplete && descriptions.length === 0 && !isLoading"
            class="flex flex-column align-items-center justify-content-center p-6"
        >
            <i class="pi pi-check-circle text-6xl text-green-500 mb-3"></i>
            <h2 class="text-xl font-bold mb-2">Aucune transaction à catégoriser</h2>
            <p class="text-color-secondary mb-4">
                Toutes les transactions ont déjà une catégorie assignée.
            </p>
            <Button label="Retour à l'accueil" icon="pi pi-home" @click="navigateTo('/')" />
        </div>

        <!-- Flow complete: all descriptions processed -->
        <div
            v-if="flowComplete && descriptions.length > 0"
            class="flex flex-column align-items-center justify-content-center p-6"
        >
            <i class="pi pi-check-circle text-6xl text-green-500 mb-3"></i>
            <h2 class="text-xl font-bold mb-2">Toutes les transactions ont été catégorisées !</h2>
            <p class="text-color-secondary mb-4">
                Il n'y a plus de transactions inconnues à traiter.
            </p>
            <Button label="Retour à l'accueil" icon="pi pi-home" @click="navigateTo('/')" />
        </div>

        <!-- Loading state: skeleton for initial page load -->
        <div v-if="isLoading && !currentDescription" class="p-4">
            <Skeleton width="18rem" height="2rem" class="mb-3" />
            <Skeleton width="100%" height="1.5rem" class="mb-2" />
            <Card class="mb-4">
                <template #title><Skeleton width="12rem" height="1.5rem" /></template>
                <template #content>
                    <Skeleton width="100%" height="3rem" class="mb-3" />
                    <Skeleton width="8rem" height="1.2rem" class="mb-2" />
                    <Skeleton width="100%" height="4rem" class="mb-3" />
                    <Skeleton width="10rem" height="1.2rem" class="mb-2" />
                    <Skeleton width="100%" height="2.5rem" />
                </template>
            </Card>
        </div>

        <!-- Main flow -->
        <div v-if="!flowComplete && currentDescription && !isLoading">
            <!-- Step 1: AI Proposal + Validation -->
            <Card v-if="step === 'ai-proposal'" class="mb-4">
                <template #title>Description à classer</template>
                <template #content>
                    <div
                        class="p-3 bg-gray-100 border-round mb-3 text-lg font-mono cursor-pointer hover:surface-300"
                        @click="openTransactionModal(transactionsForCurrentDescription[0])"
                        title="Cliquer pour voir les détails de la première transaction"
                    >
                        {{ currentDescription }}
                    </div>

                    <!-- AI Suggestion -->
                    <div v-if="aiSuggestion" class="mb-3">
                        <div class="flex align-items-center gap-2 mb-2">
                            <i class="pi pi-robot text-xl"></i>
                            <span class="font-bold">Proposition de l'IA</span>
                            <Button
                                label="Réessayer"
                                icon="pi pi-refresh"
                                size="small"
                                severity="secondary"
                                outlined
                                :loading="isLoading"
                                @click="fetchAiSuggestion(currentDescription)"
                            />
                        </div>
                        <div class="p-3 border-1 border-round" :style="{ borderColor: getCategoryColor(aiSuggestion.categorieId) }">
                            <div class="flex align-items-center gap-2 mb-1">
                                <span
                                    class="inline-block w-1rem h-1rem border-circle"
                                    :style="{ backgroundColor: getCategoryColor(aiSuggestion.categorieId) }"
                                ></span>
                                <span class="font-bold">{{ getCategoryName(aiSuggestion.categorieId) }}</span>
                                <Tag
                                    :value="aiSuggestion.confidence + '%'"
                                    :severity="aiSuggestion.confidence >= 80 ? 'success' : aiSuggestion.confidence >= 50 ? 'warning' : 'danger'"
                                />
                            </div>
                            <p class="text-sm text-color-secondary mt-1">
                                {{ aiSuggestion.reasoning }}
                            </p>
                        </div>
                    </div>

                    <!-- Loading AI suggestion: skeleton -->
                    <div v-else>
                        <div class="flex align-items-center gap-2 mb-2">
                            <i class="pi pi-robot text-xl"></i>
                            <Skeleton width="10rem" height="1.2rem" />
                        </div>
                        <Skeleton width="100%" height="4rem" class="mb-3" />
                        <Skeleton width="12rem" height="1.2rem" class="mb-2" />
                        <Skeleton width="100%" height="2.5rem" />
                    </div>

                    <!-- Error message -->
                    <Message
                        v-if="error"
                        severity="warn"
                        :closable="false"
                        class="mb-3"
                    >
                        {{ error }}
                    </Message>

                    <!-- Manual category selection -->
                    <div class="mt-3">
                        <label class="block font-bold mb-2">
                            {{ aiSuggestion ? "Ou choisir une autre catégorie :" : "Choisir une catégorie :" }}
                        </label>
                        <Dropdown
                            v-model="selectedCategoryId"
                            :options="categories"
                            optionLabel="name"
                            optionValue="id"
                            placeholder="Sélectionner une catégorie"
                            class="w-full"
                            :filter="true"
                        >
                            <template #option="slotProps">
                                <div class="flex align-items-center gap-2">
                                    <span
                                        class="inline-block w-1rem h-1rem border-circle"
                                        :style="{ backgroundColor: slotProps.option.color }"
                                    ></span>
                                    <span>{{ slotProps.option.name }}</span>
                                </div>
                            </template>
                        </Dropdown>
                    </div>

                    <!-- Editable keyword field -->
                    <div class="mt-3">
                        <label class="block font-bold mb-2">Nouveau mot clé à associer à la catégorie</label>
                        <InputText v-model="validationKeyword" class="w-full" />
                    </div>
                </template>
                <template #footer>
                    <div class="flex justify-content-end gap-2">
                        <Button
                            label="Valider cette catégorie"
                            icon="pi pi-check"
                            :disabled="!selectedCategoryId"
                            @click="handleValidate"
                        />
                    </div>
                </template>
            </Card>

            <!-- Step 2: Select transactions to apply -->
            <Card v-if="step === 'select-transactions'" class="mb-4">
                <template #title>
                    Transactions avec cette description ({{ transactionsForCurrentDescription.length }})
                </template>
                <template #content>
                    <!-- Applied confirmation message -->
                    <Message
                        v-if="appliedMessage"
                        severity="success"
                        :closable="false"
                        class="mb-3"
                    >
                        {{ appliedMessage }}
                    </Message>

                    <!-- Error message -->
                    <Message
                        v-if="error"
                        severity="error"
                        :closable="false"
                        class="mb-3"
                    >
                        {{ error }}
                    </Message>

                    <!-- Category badge -->
                    <div class="flex align-items-center gap-2 mb-3">
                        <span class="font-bold">Catégorie sélectionnée :</span>
                        <span
                            class="inline-block w-1rem h-1rem border-circle"
                            :style="{ backgroundColor: getCategoryColor(selectedCategoryId) }"
                        ></span>
                        <span>{{ getCategoryName(selectedCategoryId) }}</span>
                    </div>

                    <!-- Transaction list -->
                    <div class="border-1 border-round overflow-hidden">
                        <div
                            v-for="tx in transactionsForCurrentDescription"
                            :key="tx.id"
                            class="flex align-items-center gap-3 p-3 border-bottom-1 surface-border"
                            :class="{ 'surface-100': !selectedTransactionIds.has(tx.id) }"
                        >
                            <Checkbox
                                :model-value="selectedTransactionIds.has(tx.id)"
                                :binary="true"
                                @change="toggleTransaction(tx.id)"
                            />
                            <span class="text-sm text-color-secondary w-7rem">{{ formatDate(tx.transactionDate) }}</span>
                            <span class="flex-1 text-sm truncate cursor-pointer hover:text-primary" @click="openTransactionModal(tx)">{{ tx.description }}</span>
                            <span class="text-sm font-bold w-8rem text-right">{{ formatAmount(tx.amount) }}</span>
                        </div>
                    </div>
                </template>
                <template #footer>
                    <div class="flex justify-content-between align-items-center">
                        <span class="text-sm text-color-secondary">
                            {{ selectedTransactionIds.size }} transaction(s) sélectionnée(s)
                        </span>
                        <div class="flex gap-2">
                            <Button
                                v-if="!appliedMessage"
                                label="Appliquer"
                                icon="pi pi-check"
                                severity="success"
                                :disabled="selectedTransactionIds.size === 0 || isApplying"
                                :loading="isApplying"
                                @click="handleApply"
                            />
                            <Button
                                v-if="appliedMessage"
                                label="Description suivante"
                                icon="pi pi-arrow-right"
                                @click="handleNext"
                            />
                        </div>
                    </div>
                </template>
            </Card>

            <!-- Quit button -->
            <div class="flex justify-content-center mt-3">
                <Button
                    label="Quitter"
                    icon="pi pi-times"
                    severity="secondary"
                    outlined
                    @click="handleQuit"
                />
            </div>

            <!-- Keyword addition (visible in select-transactions step) -->
            <Card v-if="step === 'select-transactions'" class="mt-3">
                <template #title>
                    <div class="flex align-items-center gap-2">
                        <i class="pi pi-tag"></i>
                        <span>Ajouter un mot-clé à "{{ getCategoryName(selectedCategoryId) }}"</span>
                    </div>
                </template>
                <template #content>
                    <div class="flex gap-2">
                        <InputText
                            v-model="newKeyword"
                            placeholder="Nouveau mot-clé..."
                            class="flex-1"
                            @keyup.enter="addKeyword"
                        />
                        <Button
                            label="Ajouter"
                            icon="pi pi-plus"
                            :disabled="!newKeyword.trim() || isAddingKeyword"
                            :loading="isAddingKeyword"
                            @click="addKeyword"
                        />
                    </div>
                    <Message v-if="keywordMessage" severity="info" :closable="false" class="mt-2">
                        {{ keywordMessage }}
                    </Message>
                </template>
            </Card>
        </div>

        <!-- Transaction detail modal -->
        <Dialog
            v-model:visible="transactionModalVisible"
            header="Détails de la transaction"
            :modal="true"
            :style="{ width: '550px' }"
            :breakpoints="{ '575px': '90vw' }"
        >
            <div v-if="modalTransaction" class="flex flex-column gap-3">
                <div class="flex align-items-center gap-2">
                    <span class="font-bold w-8rem">ID :</span>
                    <span class="text-sm font-mono">{{ modalTransaction.id }}</span>
                </div>
                <div class="flex align-items-center gap-2">
                    <span class="font-bold w-8rem">Transaction ID :</span>
                    <span class="text-sm font-mono">{{ modalTransaction.transactionId || 'N/A' }}</span>
                </div>
                <div class="flex align-items-center gap-2">
                    <span class="font-bold w-8rem">Date :</span>
                    <span>{{ formatDate(modalTransaction.transactionDate) }}</span>
                </div>
                <div class="flex align-items-center gap-2">
                    <span class="font-bold w-8rem">Année :</span>
                    <span>{{ modalTransaction.year }}</span>
                </div>
                <div class="flex align-items-center gap-2">
                    <span class="font-bold w-8rem">Mois :</span>
                    <span>{{ modalTransaction.month }}</span>
                </div>
                <div class="flex align-items-start gap-2">
                    <span class="font-bold w-8rem">Description :</span>
                    <span class="text-sm">{{ modalTransaction.description }}</span>
                </div>
                <div class="flex align-items-center gap-2">
                    <span class="font-bold w-8rem">Montant :</span>
                    <span class="font-bold" :class="modalTransaction.amount >= 0 ? 'text-green-600' : 'text-red-600'">
                        {{ formatAmount(modalTransaction.amount) }}
                    </span>
                </div>
                <div class="flex align-items-center gap-2">
                    <span class="font-bold w-8rem">Catégorie :</span>
                    <span v-if="modalTransaction.categorie">
                        <span
                            class="inline-block w-1rem h-1rem border-circle mr-1"
                            :style="{ backgroundColor: modalTransaction.categorie.color || '#6b7280' }"
                        ></span>
                        {{ modalTransaction.categorie.name }}
                    </span>
                    <span v-else class="text-color-secondary">Inconnue</span>
                </div>
                <div class="flex align-items-center gap-2">
                    <span class="font-bold w-8rem">Créé le :</span>
                    <span class="text-sm">{{ formatDate(modalTransaction.createdAt) }}</span>
                </div>
                <div class="flex align-items-center gap-2">
                    <span class="font-bold w-8rem">Mis à jour le :</span>
                    <span class="text-sm">{{ formatDate(modalTransaction.updatedAt) }}</span>
                </div>
            </div>
            <template #footer>
                <Button label="Fermer" icon="pi pi-times" @click="transactionModalVisible = false" />
            </template>
        </Dialog>
    </div>
</template>

<style scoped>
.truncate {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
</style>