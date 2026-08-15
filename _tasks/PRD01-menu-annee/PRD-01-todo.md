# Tâches d'implémentation — Navigation par année et par mois

---

## Task 1: Créer l'endpoint `GET /read/years`

**Description:** Créer un nouvel endpoint serveur Nitro qui interroge la base de données pour obtenir la liste des années distinctes et, pour chaque année, les mois distincts ayant au moins une transaction. L'endpoint retourne un tableau JSON trié par année décroissante, chaque entrée contenant l'année et la liste des mois triés par ordre calendaire croissant.

**Acceptance criteria:**
- [ ] L'endpoint `GET /read/years` est accessible et retourne un tableau JSON
- [ ] Seules les années ayant au moins une transaction sont retournées
- [ ] Les années sont triées par ordre décroissant (la plus récente en premier)
- [ ] Pour chaque année, seuls les mois ayant au moins une transaction sont listés
- [ ] Les mois sont triés par ordre calendaire croissant (1 → 12)
- [ ] Si la base est vide, l'endpoint retourne `[]` sans erreur
- [ ] Le format de réponse est : `[{ year: 2025, months: [1, 2, 3] }, { year: 2024, months: [5, 6] }]`

**Verification:**
- [ ] Tests pass: `npx nuxt dev` puis `curl http://localhost:3000/read/years` retourne les données attendues
- [ ] Build succeeds: `npx nuxi build` sans erreur
- [ ] Manual check: Vérifier avec une base vide, une base mono-année, une base multi-années

**Dependencies:** None

**Files likely touched:**
- `server/routes/read/years.js` (nouveau fichier)

**Estimated scope:** Small (1 fichier)

---

## Task 2: Ajouter la méthode `getAvailableYears()` au store transactions

**Description:** Ajouter au store Pinia `useTransactionsStore` un nouvel état réactif `availableYears` (initialisé à `[]`) et une méthode asynchrone `getAvailableYears()` qui appelle l'endpoint `/read/years` et peuple l'état. La méthode doit être appelable depuis le composant `Navigation.vue` au montage.

**Acceptance criteria:**
- [ ] Le store expose un état `availableYears` (tableau réactif, initialement `[]`)
- [ ] La méthode `getAvailableYears()` appelle `GET /read/years` et assigne le résultat à `availableYears`
- [ ] La méthode gère les erreurs réseau (catch avec `console.error`, état reste `[]`)
- [ ] L'état `availableYears` est retourné dans l'objet de retour du store
- [ ] Les états existants (`currentYearTransactions`, etc.) ne sont pas modifiés

**Verification:**
- [ ] Tests pass: Dans la console navigateur, `useTransactionsStore().getAvailableYears()` puis `useTransactionsStore().availableYears` retourne les données
- [ ] Build succeeds: `npx nuxi build` sans erreur
- [ ] Manual check: Vérifier que l'état est vide avant l'appel, peuplé après

**Dependencies:** Task 1 (l'endpoint doit exister)

**Files likely touched:**
- `store/transactions.js`

**Estimated scope:** Small (1 fichier)

---

## Task 3: Refactorer `Navigation.vue` avec l'accordéon PanelMenu

**Description:** Remplacer le composant `Menu` PrimeVue actuel par un composant `PanelMenu` qui affiche un accordéon années → mois. Le composant appelle `getAvailableYears()` au montage (`onMounted`) et construit un modèle hiérarchique compatible avec `PanelMenu` : chaque année est un item racine avec des enfants pour chaque mois. Les libellés des mois utilisent `globalMonths()`. Chaque mois est un lien `NuxtLink` (via la propriété `to` ou un template `#item`) pointant vers `/year-<année>/<mois>`. Le lien « Accueil » et le bouton « Tout voir » sont conservés dans le slot `#start` du PanelMenu.

**Acceptance criteria:**
- [ ] Le menu utilise `PanelMenu` de PrimeVue au lieu de `Menu`
- [ ] Le menu affiche une entrée par année présente en base (depuis `availableYears`)
- [ ] Les années sont triées par ordre décroissant (données déjà triées par l'endpoint)
- [ ] Chaque année se déplie pour afficher ses mois disponibles
- [ ] Les libellés des mois utilisent `globalMonths()` (Janvier, Février, etc.)
- [ ] Les mois sont triés dans l'ordre calendaire croissant
- [ ] Chaque mois est un lien cliquable vers `/year-<année>/<mois>`
- [ ] Le lien « Accueil » (NuxtLink vers `/`) est présent et fonctionnel
- [ ] Le bouton « Tout voir » est présent et émet l'événement `seeAll`
- [ ] Le titre affiche « Navigation » ou est retiré (ne plus afficher l'année courante en dur)
- [ ] `getAvailableYears()` est appelé au `onMounted` du composant

**Verification:**
- [ ] Tests pass: Navigation visuelle dans le navigateur — les années et mois de la base apparaissent
- [ ] Build succeeds: `npx nuxi build` sans erreur
- [ ] Manual check: 
  - Cliquer sur une année déplie les mois
  - Cliquer sur un mois navigue vers la bonne page
  - Le lien Accueil retourne à la page d'accueil
  - Le bouton Tout voir fonctionne

**Dependencies:** Task 2 (le store doit exposer `availableYears` et `getAvailableYears()`)

**Files likely touched:**
- `components/Navigation.vue`

**Estimated scope:** Medium (1 fichier, mais refactor significatif)

---

## Task 4: Gérer les états vides et de chargement dans le menu

**Description:** Ajouter la gestion des états de chargement (spinner ou message « Chargement... ») pendant l'appel à `getAvailableYears()`, et un état vide explicite (message « Aucune transaction ») quand `availableYears` est vide après chargement. Ces états doivent être gérés dans `Navigation.vue` avec un état local `loading`.

**Acceptance criteria:**
- [ ] Un indicateur de chargement est affiché pendant l'appel API (spinner PrimeVue ou texte)
- [ ] Quand `availableYears` est vide après chargement, un message « Aucune transaction » est affiché
- [ ] Le PanelMenu n'est affiché que lorsque les données sont chargées et non vides
- [ ] Aucune erreur console en cas de base vide
- [ ] Le composant ne plante pas si l'API échoue (état vide affiché)

**Verification:**
- [ ] Tests pass: Simuler une base vide → le message « Aucune transaction » apparaît
- [ ] Build succeeds: `npx nuxi build` sans erreur
- [ ] Manual check: 
  - Rafraîchir la page → voir le spinner brièvement
  - Base vide → message affiché sans erreur
  - Déconnecter le backend → pas de plantage, état vide

**Dependencies:** Task 3 (le composant doit être refactoré)

**Files likely touched:**
- `components/Navigation.vue`

**Estimated scope:** XS (quelques lignes dans 1 fichier)

---

## Task 5: Tests manuels et validation des critères d'acceptation

**Description:** Exécuter l'ensemble des tests manuels définis dans le PRD pour valider que tous les critères d'acceptation sont satisfaits. Vérifier l'absence de régressions sur les fonctionnalités existantes (upload CSV, page d'accueil, navigation mensuelle, catégories).

**Acceptance criteria:**
- [ ] Story 1 — Affichage des années : toutes les années en base sont listées, tri décroissant, pas d'année codée en dur
- [ ] Story 2 — Dépliage des mois : seuls les mois avec transactions sont listés, libellés français, tri calendaire
- [ ] Story 3 — Navigation vers un mois : chaque mois est un lien fonctionnel vers `/year-<année>/<mois>`
- [ ] Cas « base vide » : l'accordéon est vide, message affiché, pas de plantage
- [ ] Cas « année sans mois » : ne devrait pas arriver (une année a forcément au moins un mois), mais le code le gère
- [ ] Régression : l'upload CSV fonctionne toujours
- [ ] Régression : la page d'accueil affiche toujours les transactions de l'année courante
- [ ] Régression : la page `/year-<année>/<mois>` affiche toujours les bonnes transactions
- [ ] Performance : le menu se charge en ≤ 300 ms (subjectif, vérifier l'absence de latence perceptible)

**Verification:**
- [ ] Tous les critères ci-dessus sont cochés
- [ ] Build succeeds: `npx nuxi build` sans erreur
- [ ] Manual check: Parcourir chaque critère manuellement dans le navigateur

**Dependencies:** Tasks 1-4 (toutes les tâches précédentes doivent être terminées)

**Files likely touched:**
- Aucun (tests manuels uniquement)

**Estimated scope:** XS (validation uniquement)

---

## Checkpoints

### Checkpoint: Fondation (après Tasks 1-2)
- [ ] L'endpoint `/read/years` retourne les données correctes (testable via curl ou navigateur)
- [ ] Le store expose `availableYears` et la méthode `getAvailableYears()`
- [ ] `npx nuxi build` réussit

### Checkpoint: Interface (après Tasks 3-4)
- [ ] Le menu affiche les années et mois de la base
- [ ] La navigation vers `/year-<année>/<mois>` fonctionne
- [ ] Les cas « base vide » et « chargement » sont gérés sans erreur
- [ ] `npx nuxi build` réussit

### Checkpoint: Complete (après Task 5)
- [ ] Tous les critères d'acceptation du PRD sont satisfaits
- [ ] Le menu est fonctionnel sur toutes les pages
- [ ] Aucune régression sur les fonctionnalités existantes
- [ ] Prêt pour revue