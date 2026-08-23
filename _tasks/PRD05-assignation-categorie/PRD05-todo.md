# PRD05 — Liste des tâches d'implémentation

## Phase 1 : Matching par mots-clés (fonction pure)

### Task 1: Créer la fonction pure de matching `matchCategories`

**Description:** Créer une fonction pure `matchCategories(description, categories)` qui, pour une description donnée, retourne soit `{ categorieId }` (correspondance unique ou `unknown`), soit `{ conflicts }` (plusieurs catégories candidates). Pour chaque catégorie : découper `keywords` par `,`, `trim` chaque mot-clé, ignorer les vides, et vérifier `description.toLowerCase().includes(keyword.toLowerCase())`. La catégorie `unknown` (keywords vide) ne matche jamais et sert uniquement de repli.

**Acceptance criteria:**
- [ ] La fonction `matchCategories` existe et est pure (aucun effet de bord).
- [ ] `description.trim().toLowerCase()` est comparé à chaque mot-clé `trim().toLowerCase()`.
- [ ] Les mots-clés vides (`''`) sont ignorés.
- [ ] 0 correspondance → `{ categorieId: 'unknown' }`.
- [ ] 1 correspondance → `{ categorieId: <id> }`.
- [ ] ≥ 2 correspondances → `{ conflicts: [{ description, categories: [{ id, name, keyword }] }] }`.
- [ ] La catégorie `unknown` n'est jamais retournée comme match (repli uniquement).

**Verification:**
- [ ] Manuel : description « Maxi » matche la catégorie Épicerie (keyword `maxi`, casse différente).
- [ ] Manuel : description sans correspondance → `unknown`.
- [ ] Manuel : description matche 2 catégories → conflit listé.
- [ ] Manuel : mot-clé multi-mots (« paiement sainte-julie ville de - taxes ») matche intégralement.

**Dependencies:** None

**Files likely touched:**
- `composables/useCsvImport.js` (ou un helper dédié)

**Estimated scope:** Small (1-2 fichiers)

---

### Task 2: Charger les catégories avant le matching

**Description:** Avant d'assigner les catégories, charger la liste des catégories via `useCategoriesStore.getAllCategories()` (route `GET /read/category`). Chaque catégorie doit exposer `id`, `name`, `keywords`. Utiliser cette liste pour alimenter `matchCategories`.

**Acceptance criteria:**
- [ ] Les catégories sont chargées depuis `/read/category`.
- [ ] Chaque catégorie expose `id`, `name`, `keywords`.
- [ ] Les catégories chargées sont passées à `matchCategories`.

**Verification:**
- [ ] Manuel : le matching utilise bien les `keywords` retournés par `/read/category`.

**Dependencies:** Task 1

**Files likely touched:**
- `composables/useCsvImport.js`, `pages/index.vue`

**Estimated scope:** Small (1-2 fichiers)

---

### Checkpoint: Matching
- [ ] Le matching par mots-clés retourne correctement `unknown`, une catégorie ou un conflit
- [ ] Les mots-clés multi-mots et la casse sont gérés
- [ ] La catégorie `unknown` sert uniquement de repli

---

## Phase 2 : Intégration dans le flux d'import

### Task 3: Remplacer la règle `amount > 0 → income` par le matching

**Description:** Dans `normalizeRow` (composables/useCsvImport.js), supprimer la ligne `categorieId: numericAmount > 0 ? 'income' : 'unknown'`. À la place, appliquer `matchCategories` sur la description de chaque transaction pour résoudre `categorieId`. Les transactions sans correspondance reçoivent `unknown`.

**Acceptance criteria:**
- [ ] La règle `amount > 0 ? 'income' : 'unknown'` est supprimée.
- [ ] Chaque transaction reçoit son `categorieId` via `matchCategories`.
- [ ] Les transactions sans correspondance reçoivent `unknown`.
- [ ] Le `transactionId` et l'idempotence du PRD04 sont préservés.

**Verification:**
- [ ] Manuel : import d'un CSV → les transactions matchent leurs catégories via description.
- [ ] Manuel : une description non reconnue → `unknown`.
- [ ] Manuel : réimport du même fichier → toujours idempotent (0 doublon).

**Dependencies:** Task 1, Task 2

**Files likely touched:**
- `composables/useCsvImport.js`

**Estimated scope:** Small (1-2 fichiers)

---

### Task 4: Détecter et remonter les conflits au flux UI

**Description:** Modifier `parseCsvFile` (ou le flux d'import dans `pages/index.vue`) pour que, lorsque des conflits sont détectés, l'import soit **suspendu** et que la liste des conflits soit retournée à la vue au lieu d'envoyer directement les transactions au serveur.

**Acceptance criteria:**
- [ ] `parseCsvFile` retourne une structure permettant d'identifier les conflits.
- [ ] En présence de conflits, aucune écriture serveur (`POST /create/transaction`) n'est déclenchée.
- [ ] En l'absence de conflit, l'import suit le flux existant.

**Verification:**
- [ ] Manuel : CSV générant un conflit → aucun envoi serveur, conflits remontés.
- [ ] Manuel : CSV sans conflit → envoi serveur normal.

**Dependencies:** Task 3

**Files likely touched:**
- `composables/useCsvImport.js`, `pages/index.vue`

**Estimated scope:** Medium (3-5 fichiers)

---

### Checkpoint: Intégration
- [ ] Le matching remplace la règle par montant
- [ ] Les conflits bloquent l'import avant toute écriture serveur

---

## Phase 3 : UI — Modal de résolution de conflit

### Task 5: Créer la modal de résolution de conflit

**Description:** Dans `pages/index.vue`, ajouter un Dialog PrimeVue dédié aux conflits. Il liste chaque conflit (description + catégories candidates + mot-clé fautif) et permet d'ajuster les mots-clés d'une catégorie (retirer/renommer le mot-clé en conflit). L'ajustement est persisté via `useCategoriesStore.updateCategory` (`PUT /update/category`).

**Acceptance criteria:**
- [ ] Un Dialog PrimeVue affiche les conflits (description, catégories, mots-clés fautifs).
- [ ] L'utilisateur peut éditer les mots-clés d'une catégorie dans la modal.
- [ ] La modification est persistée en base de données via `updateCategory` (`PUT /update/category`), et non appliquée uniquement en mémoire.
- [ ] Un bouton permet de relancer le matching après correction.

**Verification:**
- [ ] Manuel : conflit → la modal s'ouvre et liste les informations requises.
- [ ] Manuel : suppression d'un mot-clé fautif → la catégorie est mise à jour en base.

**Dependencies:** Task 4

**Files likely touched:**
- `pages/index.vue`

**Estimated scope:** Medium (3-5 fichiers)

---

### Task 6: Boucle de ré-assignation après résolution

**Description:** Relancer `matchCategories` uniquement sur les transactions précédemment en conflit après la correction des mots-clés. Répéter jusqu'à absence de conflit, puis poursuivre l'import (`POST /create/transaction`).

**Acceptance criteria:**
- [ ] Après correction, seules les transactions en conflit sont ré-évaluées.
- [ ] La boucle se termine dès qu'il n'y a plus de conflit.
- [ ] L'import serveur reprend une fois tous les conflits résolus.
- [ ] L'utilisateur peut annuler la résolution (l'import est alors abandonné).

**Verification:**
- [ ] Manuel : correction d'un conflit → la transaction est ré-assignée et l'import reprend.
- [ ] Manuel : annulation pendant la résolution → aucun envoi serveur.

**Dependencies:** Task 5

**Files likely touched:**
- `pages/index.vue`

**Estimated scope:** Small (1-2 fichiers)

---

### Checkpoint: UI
- [ ] La modal de conflit affiche et permet de corriger les conflits
- [ ] La ré-assignation reprend l'import sans écriture partielle

---

## Phase 4 : Nettoyage et conformité PRD

### Task 7: Fiabiliser le store `categories.js` et nettoyer le code

**Description:** Corriger `store/categories.js` : `categories` est déclaré `reactive({})` mais utilisé via `categories.value` — aligner sur un `ref`/`shallowRef` cohérent. Nettoyer le code mort dans `pages/index.vue` (refs/imports inutilisés liés à l'ancienne catégorisation). Vérifier qu'aucune transaction ne reste sans `categorieId` valide et que l'import reste idempotent.

**Acceptance criteria:**
- [ ] `store/categories.js` utilise un type réactif cohérent (`ref`/`shallowRef`), plus de `.value` sur `reactive({})`.
- [ ] `getAllCategories` retourne correctement la liste des catégories.
- [ ] Le code mort de l'ancienne catégorisation est supprimé.
- [ ] Aucune transaction insérée sans `categorieId` valide.
- [ ] L'idempotence du PRD04 est préservée (0 doublon au réimport).

**Verification:**
- [ ] Manuel : `getAllCategories` retourne les catégories et leurs `keywords`.
- [ ] Manuel : import réussi, transactions correctement catégorisées.
- [ ] Manuel : réimport → 0 doublon.

**Dependencies:** Task 3, Task 6

**Files likely touched:**
- `store/categories.js`, `pages/index.vue`

**Estimated scope:** Small (1-2 fichiers)

---

### Checkpoint: Complete
- [ ] Tous les critères d'acceptation du PRD05 sont satisfaits
- [ ] 0 transaction insérée sans `categorieId` valide
- [ ] 0 doublon au réimport
- [ ] Les conflits sont bloqués jusqu'à résolution
- [ ] Prêt pour revue