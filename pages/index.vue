<script setup>
import { storeToRefs } from 'pinia'
import { useCategoriesStore } from '~/store/categories'
import { useTransactionsStore } from '~/store/transactions'
import { useToast } from "primevue/usetoast";
import { useCsvImport, assignCategories } from '~/composables/useCsvImport'
import ConflictResolutionDialog from '~/components/ConflictResolutionDialog.vue'

const toast = useToast()

const categoriesStore = useCategoriesStore()
const { categories } = storeToRefs(categoriesStore)
const { getAllCategories } = categoriesStore

const transactionsStore = useTransactionsStore()
const { currentYearSortedTransactions } = transactionsStore

const { parseCsvFile } = useCsvImport()

const displayImportModal = ref(false)
const selectedFile = ref(null)
const fileInputRef = ref(null)
const isImporting = ref(false)

// Résolution des conflits de catégories (déléguée au composant ConflictResolutionDialog)
const displayConflictModal = ref(false)
const conflicts = ref([])
const pendingTransactions = ref([])
const ignoredCount = ref(0)

const chartData = computed(() => {
    if (!currentYearSortedTransactions.value) return;

    // reorder currentYearSortedTransactions by month (Janvier, Février, Mars, etc.), store it in a const
    const months = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août','Septembre', 'Octobre', 'Novembre', 'Décembre']
    const sortedTransactions = []
    for (const month in currentYearSortedTransactions.value) {
        const t = currentYearSortedTransactions.value[month]
        t.month = month
        sortedTransactions.push(t)
    }
    sortedTransactions.sort((a, b) => {
        return months.indexOf(a.month) - months.indexOf(b.month)
    })

    let dataset = {
        labels: [],
        datasets: [],
    }
    let datasetOverview = {
        labels: [],
        datasets: [],
    }
    let index = 0
    let monthExpenses = []
    for (const month of sortedTransactions) {
        dataset.labels.push(month.month)
        datasetOverview.labels.push(month.month)
        let totalMonthExpenses = 0
        for(const categorie of categories.value) {
            if(categorie.groupe == 'Revenu') {
                if(index === 0) {
                    if(!month[categorie.id]) {
                        datasetOverview.datasets.push({
                            label: categorie.name,
                            data: [0],
                            fill: false,
                            borderColor: 'rgba(75, 192, 192, 1)',
                        })
                    } else {
                        datasetOverview.datasets.push({
                            label: categorie.name,
                            data: [month[categorie.id].total.toFixed(2)],
                            fill: false,
                            borderColor: 'rgba(75, 192, 192, 1)',
                        })
                    }
                } else {
                    const datasetIndex = datasetOverview.datasets.findIndex((d) => d.label === categorie.name)
                    if(!month[categorie.id]) {
                        datasetOverview.datasets[datasetIndex].data.push(0)
                    } else {
                        datasetOverview.datasets[datasetIndex].data.push(month[categorie.id].total.toFixed(2))
                    }
                }
            }

            if(categorie.groupe === 'Dépense') {
                if(index === 0) {
                    if(!month[categorie.id]) {
                        dataset.datasets.push({
                            label: categorie.name,
                            data: [0],
                            fill: false,
                            borderColor: categorie.color,
                        })
                    } else {
                        dataset.datasets.push({
                            label: categorie.name,
                            data: [month[categorie.id].total.toFixed(2) * -1],
                            fill: false,
                            borderColor: categorie.color,
                        })
                        totalMonthExpenses += month[categorie.id].total.toFixed(2) * -1
                    }
                } else {
                    const datasetIndex = dataset.datasets.findIndex((d) => d.label === categorie.name)
                    if(!month[categorie.id]) {
                        dataset.datasets[datasetIndex].data.push(0)
                    } else {
                        dataset.datasets[datasetIndex].data.push(month[categorie.id].total.toFixed(2) * -1)
                        totalMonthExpenses += month[categorie.id].total.toFixed(2) * -1
                    }
                }
            }
        }
        // push totalMonthExpenses to monthExpenses
        monthExpenses.push(totalMonthExpenses.toFixed(2))
        index++
    }

    datasetOverview.datasets.push({
        label: 'Dépenses',
        fill: false,
        data: monthExpenses,
        borderColor: 'rgba(255, 99, 132, 1)',
    })

    return {
        dataset,
        datasetOverview,
    }
})

function openImportModal() {
    selectedFile.value = null
    if (fileInputRef.value) {
        fileInputRef.value.value = ''
    }
    displayImportModal.value = true
}

function closeImportModal() {
    displayImportModal.value = false
    selectedFile.value = null
    if (fileInputRef.value) {
        fileInputRef.value.value = ''
    }
}

function onFileSelected(event) {
    selectedFile.value = event.target.files[0] || null
}

/**
 * Envoie `pendingTransactions` au serveur, affiche le retour utilisateur et
 * recharge les graphiques. Appelé uniquement lorsqu'il n'y a plus de conflit.
 */
async function sendTransactions(transactions, ignored) {
    if (!transactions.length) return

    const response = await fetch(`/create/transaction`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(transactions)
    })

    if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
    }

    const result = await response.json()
    const count = result?.count ?? 0
    const alreadyPresent = transactions.length - count

    toast.add({
        severity: 'success',
        summary: 'Import réussi',
        detail: `${count} transaction(s) téléversée(s), ${ignored} ignorée(s), ${alreadyPresent} déjà présente(s)`,
        life: 5000,
    })

    // Recharger les transactions pour mettre à jour les graphiques
    await transactionsStore.getAllTransactions({ year: new Date().getFullYear() })
    transactionsStore.getTransactionsByMonth()
    await transactionsStore.sortYearTransactionsByCategory()

    closeImportModal()
}

async function onConflictResolved({ transactions, ignoredCount: ignored }) {
    displayConflictModal.value = false
    try {
        await sendTransactions(transactions, ignored)
    } catch (error) {
        console.error(`Import error: ${error}`)
        toast.add({ severity: 'error', summary: 'Erreur', detail: "Échec de l'import", life: 5000 })
    }
}

function onConflictCancelled() {
    conflicts.value = []
    pendingTransactions.value = []
}

async function importFile() {
    if (!selectedFile.value || isImporting.value) return
    isImporting.value = true

    try {
        const { transactions, ignored, errors } = await parseCsvFile(selectedFile.value)
        ignoredCount.value = ignored.length

        if (errors.length > 0) {
            toast.add({ severity: 'error', summary: 'Erreur', detail: errors[0], life: 5000 })
            return
        }

        if (transactions.length === 0) {
            toast.add({ severity: 'warn', summary: 'Aucune transaction', detail: `${ignored.length} ligne(s) ignorée(s)`, life: 5000 })
            return
        }

        // Charge les catégories puis assigne via matching par mots-clés
        await getAllCategories()
        const result = assignCategories(transactions, categories.value)

        pendingTransactions.value = result.transactions
        conflicts.value = result.conflicts

        if (conflicts.value.length > 0) {
            // Ferme la modal d'import et ouvre la modal de résolution de conflit
            displayImportModal.value = false
            displayConflictModal.value = true
            return
        }

        await sendTransactions(result.transactions, ignored.length)
    } catch (error) {
        console.error(`Import error: ${error}`)
        toast.add({ severity: 'error', summary: 'Erreur', detail: "Échec de l'import", life: 5000 })
    } finally {
        isImporting.value = false
    }
}
</script>

<template>
    <div>
        <h1>SUIVI DÉPENSES</h1>
        <div class="grid">
            <div class="col">
                <Button label="Téléverser" icon="pi pi-upload" @click="openImportModal" />
            </div>
        </div>
    </div>

    <Dialog v-model:visible="displayImportModal" header="Importer des transactions" modal style="width: 50%">
        <div class="flex flex-column gap-3">
            <input ref="fileInputRef" type="file" accept=".csv" @change="onFileSelected" />
            <p v-if="selectedFile">
                Fichier sélectionné : <strong>{{ selectedFile.name }}</strong>
            </p>
        </div>
        <template #footer>
            <Button label="Annuler" icon="pi pi-times" class="p-button-text" @click="closeImportModal" />
            <Button label="Importer" icon="pi pi-check" :disabled="!selectedFile || isImporting" @click="importFile" />
        </template>
    </Dialog>

    <ConflictResolutionDialog
        v-model:visible="displayConflictModal"
        v-model:conflicts="conflicts"
        v-model:pending-transactions="pendingTransactions"
        :ignored-count="ignoredCount"
        @resolved="onConflictResolved"
        @cancelled="onConflictCancelled"
    />

    <div class="grid">
        <div class="col">
            <Toast />
        </div>
    </div>

    <div class="grid">
        <div class="col">
            <h2>Résumé</h2>
            <Card>
                <template #content v-if="chartData?.datasetOverview?.datasets.length !== 0">
                    <Chart type="line" :data="{ ...chartData?.datasetOverview }" style="max-width: 100%;" />
                </template>
            </Card>
        </div>
    </div>
    <div class="grid">
        <div class="col">
            <h2>Dépenses</h2>
            <Card>
                <template #content v-if="chartData?.dataset?.datasets.length !== 0">
                    <Chart type="line" :data="{ ...chartData?.dataset }" style="max-width: 100%;"/>
                </template>
            </Card>
        </div>
    </div>
</template>