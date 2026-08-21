# PRD — Vue des derniers mois avec graphe en courbe

## 1. Executive Summary

### Problème
L'application affiche actuellement les transactions par année et par mois, mais ne propose aucune vue synthétique permettant de visualiser l'évolution des dépenses par catégorie sur une période glissante. L'utilisateur doit naviguer mois par mois pour comparer ses dépenses, ce qui est fastidieux et ne permet pas de dégager des tendances.

### Solution proposée
Créer une nouvelle page **Overview** (`/overview`) affichant un **graphe en courbe** où :
- L'axe X représente les mois
- L'axe Y représente les montants en $
- Une ligne par catégorie de dépense
- Un clic sur la légende permet d'afficher/masquer une catégorie
- Un sélecteur permet de choisir la période : 3, 6, 12 ou 24 derniers mois (défaut : 6)

### Critères de succès (KPIs)
- **100 %** des catégories de type « Dépense » ayant des transactions sur la période sont représentées par une ligne distincte.
- Le clic sur une entrée de légende masque/affiche la ligne correspondante en **≤ 100 ms** (réactivité instantanée côté client, pas de re-fetch).
- Le changement de période (3/6/12/24) recharge les données et rafraîchit le graphe en **≤ 500 ms**.
- La page est accessible depuis le menu de navigation en **1 clic**.
- Le graphe reste lisible jusqu'à **15 catégories** affichées simultanément.

## 2. User Experience & Functionality

### Personas
- **Utilisateur unique / propriétaire des finances** : personne qui suit ses dépenses personnelles et souhaite visualiser l'évolution de ses dépenses par catégorie sur plusieurs mois pour identifier des tendances (ex. augmentation des dépenses d'épicerie, variation des loisirs).

### User Stories
- **Story 1** : En tant qu'utilisateur, je veux voir un graphe en courbe de mes dépenses par catégorie sur les derniers mois, afin de visualiser les tendances.
- **Story 2** : En tant qu'utilisateur, je veux cliquer sur la légende pour masquer/afficher certaines catégories, afin de me concentrer sur celles qui m'intéressent.
- **Story 3** : En tant qu'utilisateur, je veux pouvoir changer la période affichée (3, 6, 12, 24 mois), afin d'analyser mes dépenses à différentes échelles de temps.
- **Story 4** : En tant qu'utilisateur, je veux accéder à cette vue depuis le menu de navigation, afin d'y accéder rapidement.

### Critères d'acceptation (Acceptance Criteria)

**Story 1 — Graphe en courbe par catégorie**
- [ ] Le graphe affiche une ligne par catégorie de type « Dépense » (`groupe === 'Dépense'`).
- [ ] Chaque ligne utilise la couleur définie dans `Category.color` en base.
- [ ] L'axe X affiche les mois au format `Mois Année` (ex. "Janvier 2025") en français.
- [ ] L'axe Y affiche les montants en dollars ($), en valeurs absolues (positives) pour les dépenses.
- [ ] Les mois sans données pour une catégorie affichent 0 (la ligne descend à 0).
- [ ] Si aucune donnée n'existe pour la période, un message "Aucune donnée disponible" est affiché.

**Story 2 — Légende interactive**
- [ ] La légende affiche le nom de chaque catégorie avec un carré de couleur.
- [ ] Un clic sur une entrée de légende masque/affiche la ligne correspondante.
- [ ] L'état visuel de la légende reflète l'état masqué/affiché (ex. texte barré ou opacité réduite).
- [ ] Le toggle est purement côté client (pas de re-fetch API).

**Story 3 — Sélecteur de période**
- [ ] Un sélecteur (PrimeVue `SelectButton`) propose les options : 3 mois, 6 mois, 12 mois, 24 mois.
- [ ] La valeur par défaut est 6 mois.
- [ ] Le changement de période déclenche un re-fetch des données.
- [ ] Un indicateur de chargement (spinner) est affiché pendant le fetch.

**Story 4 — Navigation**
- [ ] Un lien "Vue d'ensemble" est présent dans le menu `Navigation.vue`.
- [ ] Le lien pointe vers `/overview`.
- [ ] Le lien est fonctionnel et la page se charge sans erreur.

### Non-Goals (hors périmètre)
- Ne pas modifier la page d'accueil existante (`pages/index.vue`).
- Ne pas ajouter de filtre par année spécifique (la période glissante suffit).
- Ne pas inclure les catégories de type « Revenu » dans ce graphe (focus dépenses).
- Ne pas permettre l'export du graphe en image/PDF.
- Ne pas ajouter de comparaison avec une période précédente.
- Ne pas gérer le zoom/pan sur le graphe.

## 3. AI System Requirements

Aucune composante IA n'est impliquée dans cette fonctionnalité.

## 4. Technical Specifications

### Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│  Navigation.vue                                              │
│  + lien "Vue d'ensemble" → /overview                        │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  pages/overview.vue                                          │
│  ┌───────────────────────────────────────────────────────┐  │
│  │ SelectButton [3, 6, 12, 24]  (défaut: 6)              │  │
│  └───────────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────────┐  │
│  │ PrimeVue Chart (type: 'line')                         │  │
│  │ - 1 dataset par catégorie                             │  │
│  │ - legend.onClick → toggle dataset visibility          │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  store/transactions.js                                       │
│  + overviewData (ref)                                        │
│  + getOverviewData(months)                                   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  server/routes/read/overview.js                              │
│  GET /read/overview?months=6                                 │
│  → Prisma : aggregate SUM(amount)                            │
│    GROUP BY month, categorieId                               │
│    WHERE amount < 0 (dépenses)                               │
│    AND transactionDate >= (NOW - N months)                   │
│  → Retourne [{ month, year, categorieId, categorieName,     │
│                categorieColor, total }, ...]                 │
└─────────────────────────────────────────────────────────────┘
```

### Flux de données détaillé

1. **Frontend** : `pages/overview.vue` monte → appelle `transactionsStore.getOverviewData(6)`
2. **Store** : `getOverviewData(months)` → `fetch('/read/overview?months=' + months)`
3. **API** : `server/routes/read/overview.js`
   - Calcule la date de début : `new Date()` moins N mois
   - Requête Prisma :
     ```js
     prisma.transaction.findMany({
       where: {
         amount: { lt: 0 },
         transactionDate: { gte: startDate }
       },
       select: { month: true, year: true, amount: true, categorieId: true }
     })
     ```
   - Agrège en JS : `SUM(amount)` par `(month, year, categorieId)`
   - Joint les infos catégorie (nom, couleur) depuis la table `Category`
   - Retourne le tableau agrégé
4. **Store** : stocke dans `overviewData` (ref)
5. **Composant** : `computed` transforme `overviewData` en objet `chartData` compatible Chart.js
   - `labels` : ["Janvier 2025", "Février 2025", ...]
   - `datasets` : [{ label: "Épicerie", data: [120, 150, ...], borderColor: "#FF5733", ... }, ...]
6. **Chart.js** : affiche le graphe avec légende interactive

### Integration Points

- **API** : nouvel endpoint `GET /read/overview` dans `server/routes/read/overview.js`
  - Paramètre query : `months` (number, requis, validé : 3, 6, 12 ou 24)
  - Retourne un tableau d'objets `{ month, year, categorieId, categorieName, categorieColor, total }`
- **Store** (`store/transactions.js`) :
  - Nouvel état : `overviewData = ref([])`
  - Nouvelle méthode : `async getOverviewData(months)`
- **Page** (`pages/overview.vue`) : nouveau fichier
  - Utilise `SelectButton` de PrimeVue pour le sélecteur de période
  - Utilise `Chart` de PrimeVue (type `line`) pour le graphe
  - Options Chart.js avec `legend.onClick` personnalisé pour le toggle
- **Navigation** (`components/Navigation.vue`) : ajout d'un lien vers `/overview`
- **PrimeVue** (`plugins/primevue.js`) : ajout du composant `SelectButton`

### Détail du calcul de la période glissante

```js
// server/routes/read/overview.js
const months = parseInt(query.months) || 6
const startDate = new Date()
startDate.setMonth(startDate.getMonth() - months)
// Format attendu par transactionDate (MM/DD/YYYY)
const startDateStr = `${String(startDate.getMonth() + 1).padStart(2, '0')}/${String(startDate.getDate()).padStart(2, '0')}/${startDate.getFullYear()}`
```

**Note** : `transactionDate` est stocké en `String` au format `MM/DD/YYYY`. Pour une comparaison fiable, on utilisera plutôt les champs `year` et `month` (entiers) pour le filtrage, car ils sont déjà indexables et plus performants.

### Construction du dataset Chart.js

```js
// Dans pages/overview.vue (computed)
const chartData = computed(() => {
  const data = overviewData.value
  // 1. Extraire tous les mois uniques triés chronologiquement
  const months = [...new Set(data.map(d => `${d.year}-${d.month}`))]
    .sort()
    .map(m => {
      const [y, mo] = m.split('-')
      return { year: parseInt(y), month: parseInt(mo), label: `${globalMonths()[parseInt(mo)]} ${y}` }
    })
  
  // 2. Regrouper par categorieId
  const categories = [...new Set(data.map(d => d.categorieId))]
  
  // 3. Construire les datasets
  const datasets = categories.map(catId => {
    const catData = data.find(d => d.categorieId === catId)
    const values = months.map(m => {
      const entry = data.find(d => d.categorieId === catId && d.year === m.year && d.month === m.month)
      return entry ? Math.abs(entry.total) : 0
    })
    return {
      label: catData.categorieName,
      data: values,
      borderColor: catData.categorieColor,
      backgroundColor: catData.categorieColor + '33',
      fill: false,
      tension: 0.3,
    }
  })
  
  return { labels: months.map(m => m.label), datasets }
})
```

### Gestion de la légende interactive

Chart.js supporte nativement le toggle de dataset via la légende. L'option par défaut `legend.onClick` gère déjà le masquage/affichage. On utilisera le comportement standard :

```js
const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: 'top',
      onClick: (e, legendItem, legend) => {
        const index = legendItem.datasetIndex
        const ci = legend.chart
        const meta = ci.getDatasetMeta(index)
        meta.hidden = meta.hidden === null ? !ci.data.datasets[index].hidden : null
        ci.update()
      }
    }
  },
  scales: {
    x: { title: { display: true, text: 'Mois' } },
    y: { title: { display: true, text: 'Montant ($)' }, beginAtZero: true }
  }
}
```

### Sécurité & Privacy
- L'endpoint ne renvoie que des données agrégées (pas de transactions individuelles).
- Aucune donnée personnelle supplémentaire n'est exposée.
- Validation du paramètre `months` : seules les valeurs 3, 6, 12, 24 sont acceptées (sinon défaut 6).
- Les données restent locales (MySQL via WampServer) ; application mono-utilisateur.

## 5. Risks & Roadmap

### Rollout phasé
- **MVP (v1.0)** :
  - Endpoint `GET /read/overview?months=6`
  - Store : `overviewData` + `getOverviewData()`
  - Page `pages/overview.vue` avec graphe, légende interactive, sélecteur de période
  - Lien dans `Navigation.vue`
  - Ajout `SelectButton` dans `primevue.js`
- **v1.1** :
  - Ajout d'un résumé textuel (total dépenses période, moyenne mensuelle, catégorie la plus élevée)
  - Surbrillance de la catégorie survolée dans la légende
- **v2.0** (optionnel) :
  - Comparaison avec la période précédente (ex. 6 derniers mois vs 6 mois précédents)
  - Export du graphe en image

### Risques techniques
- **Performance** : l'agrégation est faite en JavaScript côté serveur. Sur un grand volume (> 50 000 transactions), cela pourrait être lent. Contre-mesure : utiliser une requête SQL agrégée (`groupBy` Prisma) si disponible, ou paginer.
- **Cohérence des dates** : `transactionDate` est un `String` au format `MM/DD/YYYY`. Le filtrage par `year` et `month` (entiers) est plus fiable et performant. Contre-mesure : utiliser `year` et `month` pour le filtrage, et ne pas se baser sur `transactionDate`.
- **Couleurs des catégories** : si une catégorie n'a pas de couleur définie, utiliser une couleur par défaut. Contre-mesure : fallback sur une palette prédéfinie.
- **Changement de période** : un appel API est fait à chaque changement. Si l'utilisateur change rapidement, cela peut générer des requêtes concurrentes. Contre-mesure : utiliser un `AbortController` ou ignorer les réponses des requêtes obsolètes.

## Définition de « Done »
- L'endpoint `/read/overview` est implémenté et retourne les données agrégées correctes.
- La page `/overview` affiche un graphe en courbe avec une ligne par catégorie.
- Le clic sur la légende masque/affiche la ligne correspondante.
- Le sélecteur de période (3/6/12/24) fonctionne et recharge les données.
- Le lien "Vue d'ensemble" est présent dans le menu et fonctionnel.
- Les cas « aucune donnée » et « période sans transaction pour une catégorie » sont gérés sans erreur.
- La documentation de ce PRD est à jour.