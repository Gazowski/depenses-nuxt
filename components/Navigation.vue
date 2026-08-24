<script setup>
    // import transactions store
    import { useTransactionsStore } from '~/store/transactions'
    import { storeToRefs } from 'pinia'

    const transactionsStore = useTransactionsStore()
    const { availableYears } = storeToRefs(transactionsStore)

    // loading state for the menu
    const loading = ref(true)

    // unknown transactions count for the "Classer les inconnus" link
    const unknownCount = ref(0)

    // build the hierarchical model compatible with PanelMenu
    // each year is a root item with month children
    const menuModel = computed(() => {
        const years = availableYears.value
        if (!Array.isArray(years)) return []

        return years.map((year) => ({
            key: String(year.year),
            label: String(year.year),
            items: (year.months || []).map((month) => ({
                label: globalMonths()[month],
                to: `/year-${year.year}/${globalMonths()[month]}`,
            })),
        }))
    })

    // Fetch unknown transactions count
    async function fetchUnknownCount() {
        try {
            const unknownTransactions = await $fetch('/read/transactions', {
                method: 'POST',
                body: { categorieId: 'unknown' },
            })
            unknownCount.value = Array.isArray(unknownTransactions) ? unknownTransactions.length : 0
        } catch {
            unknownCount.value = 0
        }
    }

    onMounted(async () => {
        loading.value = true
        await Promise.all([
            transactionsStore.getAvailableYears(),
            fetchUnknownCount(),
        ])
        loading.value = false
    })
</script>
<template>
    <div class="min-h-screen fixed flex flex-column" style="width: 14rem">
        <div class="p-3 flex flex-column gap-2">
            <NuxtLink to="/" class="p-link flex align-items-center gap-2 p-3 text-color hover:surface-200 border-noround no-underline w-full">
                <i class="pi pi-wallet"></i>
                <span class="text-color font-bold" style="text-decoration: none">Accueil</span>
            </NuxtLink>
            <NuxtLink to="/overview" class="p-link flex align-items-center gap-2 p-3 text-color hover:surface-200 border-noround no-underline w-full">
                <i class="pi pi-chart-line"></i>
                <span class="text-color font-bold" style="text-decoration: none">Vue d'ensemble</span>
            </NuxtLink>
            <NuxtLink v-if="unknownCount > 0" to="/categorize" class="p-link flex align-items-center gap-2 p-3 text-color hover:surface-200 border-noround no-underline w-full">
                <i class="pi pi-tags"></i>
                <span class="text-color font-bold" style="text-decoration: none">Classer les inconnus</span>
                <Badge :value="unknownCount" severity="warn" class="ml-auto" />
            </NuxtLink>
            <Button label="Tout voir" class="w-full" @click="$emit('seeAll')"/>
        </div>

        <div class="font-bold px-3 pt-2 pb-1">Navigation</div>

        <div class="px-3 pb-3">
            <div v-if="loading" class="flex align-items-center gap-2 text-color-secondary">
                <i class="pi pi-spin pi-spinner"></i>
                <span>Chargement...</span>
            </div>
            <div v-else-if="menuModel.length === 0" class="text-color-secondary">
                Aucune transaction
            </div>
            <PanelMenu v-else :model="menuModel" class="w-full" />
        </div>
    </div>
</template>