<script setup>
import { useTransactionsStore } from '~/store/transactions'
import { storeToRefs } from 'pinia'

const transactionsStore = useTransactionsStore()
const { overviewData } = storeToRefs(transactionsStore)

const selectedMonths = ref(6)
const loading = ref(false)

const periodOptions = ref([
  { label: '3 mois', value: 3 },
  { label: '6 mois', value: 6 },
  { label: '12 mois', value: 12 },
  { label: '24 mois', value: 24 },
  { label: '5 ans', value: 60 },
  { label: 'Voir tout', value: 'all' },
])

const chartData = computed(() => {
  const data = overviewData.value
  if (!data || data.length === 0) return null

  // 1. Extraire tous les couples (year, month) uniques triés chronologiquement
  const monthKeys = [...new Set(data.map((d) => `${d.year}-${String(d.month).padStart(2, '0')}`))]
  monthKeys.sort()

  const months = monthKeys.map((key) => {
    const [y, mo] = key.split('-')
    const monthNum = parseInt(mo)
    return {
      year: parseInt(y),
      month: monthNum,
      label: `${globalMonths()[monthNum]} ${y}`,
    }
  })

  // 2. Extraire les categorieId uniques
  const categoryIds = [...new Set(data.map((d) => d.categorieId))]

  // 3. Construire les datasets
  const datasets = categoryIds.map((catId) => {
    const catInfo = data.find((d) => d.categorieId === catId)
    const values = months.map((m) => {
      const entry = data.find(
        (d) => d.categorieId === catId && d.year === m.year && d.month === m.month
      )
      return entry ? entry.total : 0
    })
    return {
      label: catInfo.categorieName,
      data: values,
      borderColor: catInfo.categorieColor,
      backgroundColor: catInfo.categorieColor + '33',
      fill: false,
      tension: 0.3,
      pointRadius: 4,
      pointHoverRadius: 6,
    }
  })

  return {
    labels: months.map((m) => m.label),
    datasets,
  }
})

const chartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  interaction: {
    mode: 'index',
    intersect: false,
  },
  plugins: {
    legend: {
      position: 'top',
      labels: {
        usePointStyle: true,
        padding: 16,
      },
    },
    tooltip: {
      callbacks: {
        label: function (context) {
          let label = context.dataset.label || ''
          if (label) {
            label += ': '
          }
          label += context.parsed.y.toFixed(2) + ' $'
          return label
        },
      },
    },
  },
  scales: {
    x: {
      title: {
        display: true,
        text: 'Mois',
      },
    },
    y: {
      title: {
        display: true,
        text: 'Montant ($)',
      },
      beginAtZero: true,
      ticks: {
        callback: function (value) {
          return value.toFixed(0) + ' $'
        },
      },
    },
  },
}))

async function loadData() {
  loading.value = true
  await transactionsStore.getOverviewData(selectedMonths.value)
  loading.value = false
}

// Charger les données au montage et quand la période change
onMounted(() => {
  loadData()
})

watch(selectedMonths, () => {
  loadData()
})
</script>

<template>
  <div>
    <div class="flex justify-content-between align-items-center mb-3">
      <h1>Vue d'ensemble</h1>
      <SelectButton
        v-model="selectedMonths"
        :options="periodOptions"
        optionLabel="label"
        optionValue="value"
        aria-labelledby="period-label"
      />
    </div>

    <Card>
      <template #content>
        <div v-if="loading" class="flex justify-content-center align-items-center p-5">
          <i class="pi pi-spin pi-spinner" style="font-size: 2rem"></i>
          <span class="ml-2">Chargement...</span>
        </div>
        <div v-else-if="!chartData" class="text-center p-5 text-color-secondary">
          Aucune donnée disponible pour cette période
        </div>
        <div v-else style="height: 500px; position: relative">
          <Chart type="line" :data="chartData" :options="chartOptions" style="width: 100%; height: 100%" />
        </div>
      </template>
    </Card>
  </div>
</template>