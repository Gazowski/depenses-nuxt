<script setup>
import { storeToRefs } from 'pinia'
import { useCategoriesStore } from '~/store/categories'
import { useToast } from 'primevue/usetoast'
import { assignCategories } from '~/composables/useCsvImport'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  conflicts: {
    type: Array,
    default: () => [],
  },
  pendingTransactions: {
    type: Array,
    default: () => [],
  },
  ignoredCount: {
    type: Number,
    default: 0,
  },
})

const emit = defineEmits([
  'update:visible',
  'update:conflicts',
  'update:pendingTransactions',
  'resolved',
  'cancelled',
])

const toast = useToast()

const categoriesStore = useCategoriesStore()
const { categories } = storeToRefs(categoriesStore)
const { getAllCategories, updateCategory } = categoriesStore

const isResolving = ref(false)

/**
 * Prépare la structure de conflit pour l'édition : chaque catégorie candidate
 * reçoit la copie de ses mots-clés originaux pour détecter les modifications.
 */
function prepareConflicts(rawConflicts) {
  return rawConflicts.map((conflict) => ({
    transaction: conflict.transaction,
    description: conflict.description,
    categories: conflict.categories.map((cat) => ({
      ...cat,
      originalKeywords: cat.keywords,
    })),
  }))
}

const editableConflicts = computed(() => prepareConflicts(props.conflicts))

async function resolveConflicts() {
  if (isResolving.value) return
  isResolving.value = true

  try {
    // 1. Persiste uniquement les catégories dont les mots-clés ont changé.
    let hasChanged = false
    for (const conflict of editableConflicts.value) {
      for (const cat of conflict.categories) {
        const current = (cat.keywords ?? '')
        const original = (cat.originalKeywords ?? '')
        if (current !== original) {
          await updateCategory({ id: cat.id, keywords: current.trim() })
          hasChanged = true
        }
      }
    }

    // 2. Recharge les catégories uniquement si une modification a été faite.
    if (hasChanged) {
      await getAllCategories()
    }

    // 3. Ré-exécute le matching sur l'ensemble des transactions concernées.
    const allTransactions = props.pendingTransactions
      .concat(props.conflicts.map((c) => c.transaction))

    const result = assignCategories(allTransactions, categories.value)

    if (result.conflicts.length === 0) {
      emit('resolved', {
        transactions: result.transactions,
        ignoredCount: props.ignoredCount,
      })
    } else {
      emit('update:conflicts', result.conflicts)
      emit('update:pendingTransactions', result.transactions)
      toast.add({
        severity: 'warn',
        summary: 'Conflits restants',
        detail: `${result.conflicts.length} conflit(s) encore non résolu(s).`,
        life: 5000,
      })
    }
  } catch (error) {
    console.error(`Résolution de conflit échouée: ${error}`)
    toast.add({
      severity: 'error',
      summary: 'Erreur',
      detail: "Échec de l'enregistrement des mots-clés.",
      life: 5000,
    })
  } finally {
    isResolving.value = false
  }
}

function onCancel() {
  emit('update:visible', false)
  emit('cancelled')
}
</script>

<template>
  <Dialog
    :visible="visible"
    @update:visible="emit('update:visible', $event)"
    header="Conflits de catégories"
    modal
    :closable="false"
    style="width: 70%"
  >
    <div class="flex flex-column gap-3">
      <p>
        Des descriptions correspondent à plusieurs catégories. Ajustez les mots-clés
        pour lever l'ambiguïté, puis relancez l'assignation.
      </p>
      <div
        v-for="(conflict, index) in editableConflicts"
        :key="index"
        class="border-1 border-round p-3"
      >
        <h3 class="mt-0">Description : « {{ conflict.description }} »</h3>
        <div
          v-for="cat in conflict.categories"
          :key="cat.id"
          class="flex flex-column gap-2 mb-3"
        >
          <span>
            Catégorie : <strong>{{ cat.name }}</strong>
            — mot-clé en conflit : <em>{{ cat.keyword }}</em>
          </span>
          <label for="keywords">Mots-clés</label>
          <InputText v-model="cat.keywords" class="w-full" />
        </div>
      </div>
    </div>
    <template #footer>
      <Button label="Annuler" icon="pi pi-times" class="p-button-text" @click="onCancel" />
      <Button
        label="Enregistrer et ré-assigner"
        icon="pi pi-check"
        :disabled="isResolving"
        @click="resolveConflicts"
      />
    </template>
  </Dialog>
</template>