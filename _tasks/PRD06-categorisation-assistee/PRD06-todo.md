# PRD06 — Liste des tâches d'implémentation

## Phase 1 : Fondation — Route IA et dépendances

### Task 1: Installer `@google/generative-ai` et créer la route `POST /ai/categorize`

**Description:** Installer le SDK Google Generative AI via npm, puis créer la route serveur `server/routes/ai/categorize.js` qui reçoit une description + catégories + exemples, appelle Gemini Flash avec le Prompt C, et retourne `{ categorieId, confidence, reasoning }`. La clé API est lue depuis `process.env.GOOGLE_API_KEY_CATEGORY` côté serveur uniquement.

**Acceptance criteria:**
- [ ] `@google/generative-ai` est installé dans `package.json`
- [ ] La route `POST /ai/categorize` existe dans `server/routes/ai/categorize.js`
- [ ] La route lit `GOOGLE_API_KEY_CATEGORY` depuis `process.env`
- [ ] La route utilise le modèle Gemini Flash (`gemini-3.5-flash` ou le modèle flash disponible)
- [ ] Le prompt correspond au Prompt C du PRD06 (raisonnement structuré + exemples few-shot)
- [ ] La réponse est parsée pour extraire le JSON `{ categorieId, confidence, reasoning }`
- [ ] En cas d'erreur (timeout, clé absente, réponse invalide), la route retourne `{ error: "...", message: "..." }`
- [ ] Un timeout de 10 secondes est configuré sur l'appel à Gemini

**Verification:**
- [ ] Manuel : `curl -X POST http://localhost:3000/ai/categorize -H "Content-Type: application/json" -d '{"description":"PAIEMENT MAXI","categories":[...],"examples":[...]}'` retourne une proposition valide
- [ ] Manuel : si `GOOGLE_API_KEY_CATEGORY` est absente, la route retourne une erreur explicite

**Dependencies:** None

**Files likely touched:**
- `package.json`
- `server/routes/ai/categorize.js`

**Estimated scope:** Small (1-2 fichiers)

---

### Task 2: Créer le composable `useAiCategorize.js`

**Description:** Créer un composable Pinia (ou composable simple) `composables/useAiCategorize.js` qui encapsule toute la logique du flux de catégorisation : chargement des transactions unknown, extraction des descriptions uniques, boucle de traitement, appels à `/ai/categorize`, et mise à jour des transactions. Expose les états réactifs (`currentDescription`, `aiSuggestion`, `isLoading`, `progress`, `transactionsForCurrentDescription`, etc.) et les méthodes (`startFlow`, `validateCategory`, `applyCategory`, `quitFlow`).

**Acceptance criteria:**
- [ ] Le composable expose `descriptions` (liste des descriptions uniques à traiter)
- [ ] Le composable expose `currentIndex` (index courant dans la boucle)
- [ ] Le composable expose `currentDescription` (description en cours de traitement)
- [ ] Le composable expose `aiSuggestion` (proposition IA : `{ categorieId, confidence, reasoning }`)
- [ ] Le composable expose `isLoading` (booléen pour l'indicateur de chargement)
- [ ] Le composable expose `transactionsForCurrentDescription` (liste des transactions avec la même description)
- [ ] Le composable expose `selectedTransactionIds` (Set des IDs cochés)
- [ ] Le composable expose `categories` (liste des catégories pour le select)
- [ ] La méthode `startFlow()` charge les transactions unknown et les catégories, extrait les descriptions uniques
- [ ] La méthode `fetchAiSuggestion(description)` appelle `POST /ai/categorize` et stocke le résultat
- [ ] La méthode `validateCategory(categorieId)` enregistre la catégorie choisie (IA ou correction humaine)
- [ ] La méthode `applyCategory()` met à jour toutes les transactions cochées via `PUT /update/transaction`
- [ ] La méthode `nextDescription()` passe à la description suivante
- [ ] La méthode `quitFlow()` réinitialise l'état
- [ ] Une propriété `progress` calculée retourne `{ current, total, percentage }`

**Verification:**
- [ ] Manuel : appel de `startFlow()` → `descriptions` est peuplé, `currentIndex` = 0
- [ ] Manuel : appel de `fetchAiSuggestion()` → `aiSuggestion` est peuplé, `isLoading` passe à false
- [ ] Manuel : appel de `applyCategory()` → les transactions sont mises à jour en base

**Dependencies:** Task 1

**Files likely touched:**
- `composables/useAiCategorize.js`

**Estimated scope:** Medium (1 fichier, logique complexe)

---

### Checkpoint: Fondation
- [ ] La route `/ai/categorize` fonctionne et retourne une proposition valide
- [ ] Le composable expose les méthodes nécessaires au flux

---

## Phase 2 : UI — Page de catégorisation

### Task 3: Créer la page `pages/categorize.vue` avec le flux complet

**Description:** Créer la page `pages/categorize.vue` qui utilise le composable `useAiCategorize` pour implémenter le flux complet : barre de progression, affichage de la description courante, proposition IA avec score de confiance et raisonnement, select pour correction humaine, liste des transactions avec cases à cocher, boutons "Valider", "Appliquer" et "Quitter". Utiliser les composants PrimeVue existants (Card, Button, Select, Checkbox, ProgressBar, etc.).

**Acceptance criteria:**
- [ ] La page affiche une barre de progression "Description X sur Y"
- [ ] La page affiche un compteur de transactions inconnues restantes
- [ ] La description courante est affichée dans une zone dédiée
- [ ] Un indicateur de chargement (spinner) est affiché pendant l'appel IA
- [ ] La proposition IA est affichée avec : nom de la catégorie, couleur, score de confiance (0-100%), raisonnement
- [ ] Un dropdown/select permet de choisir une autre catégorie
- [ ] Un bouton "Valider cette catégorie" confirme le choix
- [ ] Après validation, la liste des transactions avec la même description s'affiche
- [ ] Chaque transaction a une case à cocher (cochée par défaut)
- [ ] Un bouton "Appliquer à X transactions" déclenche la mise à jour
- [ ] Un message de confirmation "X transactions associées à [Catégorie]" s'affiche
- [ ] Le flux passe automatiquement à la description suivante
- [ ] Un bouton "Quitter" permet de sortir du flux
- [ ] Un état vide est affiché si aucune transaction inconnue n'existe
- [ ] En cas d'erreur IA, un message d'erreur est affiché et l'utilisateur peut choisir manuellement

**Verification:**
- [ ] Manuel : navigation vers `/categorize` → la page charge les transactions unknown
- [ ] Manuel : la proposition IA s'affiche correctement
- [ ] Manuel : correction humaine via le select fonctionne
- [ ] Manuel : l'application en masse met à jour les transactions cochées
- [ ] Manuel : le bouton "Quitter" retourne à l'accueil

**Dependencies:** Task 2

**Files likely touched:**
- `pages/categorize.vue`

**Estimated scope:** Large (1 fichier, UI complexe)

---

### Task 4: Ajouter le lien "Classer les inconnus" dans `components/Navigation.vue`

**Description:** Ajouter un lien "Classer les inconnus" dans la sidebar de navigation (`components/Navigation.vue`). Le lien doit être visible uniquement s'il existe au moins une transaction avec `categorieId = 'unknown'`. Pour cela, charger le compte des transactions unknown au montage du composant.

**Acceptance criteria:**
- [ ] Un lien "Classer les inconnus" est ajouté dans la sidebar, sous "Vue d'ensemble"
- [ ] Le lien utilise une icône appropriée (ex: `pi pi-tags` ou `pi pi-sort-alt`)
- [ ] Le lien n'est visible que si `unknownCount > 0`
- [ ] Le lien redirige vers `/categorize` via `<NuxtLink>`
- [ ] Le compteur de transactions unknown est chargé au montage du composant

**Verification:**
- [ ] Manuel : s'il y a des transactions unknown, le lien apparaît dans la sidebar
- [ ] Manuel : s'il n'y a pas de transactions unknown, le lien est masqué
- [ ] Manuel : clic sur le lien → navigation vers `/categorize`

**Dependencies:** Task 3 (la page doit exister)

**Files likely touched:**
- `components/Navigation.vue`

**Estimated scope:** Small (1 fichier)

---

### Checkpoint: Core Features
- [ ] Le flux complet fonctionne : navigation → proposition IA → validation → application en masse
- [ ] La barre de progression s'affiche correctement
- [ ] Le bouton "Quitter" interrompt le flux proprement

---

## Phase 3 : Polish

### Task 5: Gestion des erreurs et états vides

**Description:** Vérifier et améliorer la gestion des erreurs et des états vides dans tout le flux : clé API absente, timeout Gemini, réponse IA mal formée, aucune transaction unknown, toutes les transactions déjà traitées, erreur réseau lors de la mise à jour.

**Acceptance criteria:**
- [ ] Si `GOOGLE_API_KEY_CATEGORY` est absente, un message clair est affiché et le flux fonctionne en mode manuel (sans IA)
- [ ] Si l'appel IA échoue (timeout, erreur réseau), un message d'erreur est affiché et l'utilisateur peut choisir manuellement
- [ ] Si la réponse IA n'est pas du JSON valide, fallback sur `unknown`
- [ ] Si aucune transaction unknown n'existe, un message "Aucune transaction à catégoriser" est affiché
- [ ] Si toutes les descriptions ont été traitées, un message de succès "Toutes les transactions ont été catégorisées !" est affiché
- [ ] Si une erreur survient lors de la mise à jour d'une transaction, l'erreur est loggée et l'utilisateur est informé

**Verification:**
- [ ] Manuel : retirer la clé API du `.env` → le flux fonctionne en mode manuel
- [ ] Manuel : simuler un timeout → message d'erreur + fallback manuel
- [ ] Manuel : page `/categorize` sans transactions unknown → message approprié

**Dependencies:** Task 3, Task 4

**Files likely touched:**
- `server/routes/ai/categorize.js`
- `pages/categorize.vue`
- `composables/useAiCategorize.js`

**Estimated scope:** Small (améliorations sur fichiers existants)

---

### Task 6: Tests manuels et validation

**Description:** Exécuter une série de tests manuels pour valider l'ensemble du flux conformément aux critères d'acceptation du PRD06.

**Acceptance criteria:**
- [ ] Test 1 : Navigation → le lien "Classer les inconnus" apparaît dans la sidebar si des unknown existent
- [ ] Test 2 : Page `/categorize` → la barre de progression et la première description s'affichent
- [ ] Test 3 : Proposition IA → l'IA propose une catégorie avec confidence et reasoning
- [ ] Test 4 : Validation humaine → l'utilisateur peut accepter ou corriger la proposition
- [ ] Test 5 : Application en masse → les transactions cochées sont mises à jour, les décochées non
- [ ] Test 6 : Progression → le flux passe à la description suivante automatiquement
- [ ] Test 7 : Quitter → le bouton "Quitter" interrompt le flux et retourne à l'accueil
- [ ] Test 8 : Reprise → revenir sur `/categorize` reprend les descriptions restantes
- [ ] Test 9 : État vide → si 0 unknown, message approprié
- [ ] Test 10 : Erreur IA → si l'IA échoue, fallback manuel fonctionnel

**Verification:**
- [ ] Tous les tests ci-dessus passent

**Dependencies:** Task 5

**Files likely touched:**
- Aucun (tests manuels uniquement)

**Estimated scope:** XS (validation uniquement)

---

### Checkpoint: Complete
- [ ] Tous les critères d'acceptation du PRD06 sont satisfaits
- [ ] 0 transaction modifiée sans consentement
- [ ] Prêt pour revue