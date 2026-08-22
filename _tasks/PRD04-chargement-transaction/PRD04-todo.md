# PRD04 — Liste des tâches d'intégration

## Phase 1 : Extraction et refactoring du parsing CSV

### Task 1: Créer le composable `useCsvImport` avec la logique de parsing et détection de format

**Description:** Extraire la logique de parsing CSV actuellement dans `handleFileUpload` (pages/index.vue) vers un nouveau composable `composables/useCsvImport.js`. Le composable expose une fonction `parseCsvFile(file)` qui retourne un objet `{ transactions, ignored, errors }`. Il utilise PapaParse avec encoding utf-8 + repli iso-8859-1. Les mappings PC Finance et Manuvie sont définis comme constantes dans le composable.

**Acceptance criteria:**
- [ ] Le composable `composables/useCsvImport.js` existe et exporte une fonction `useCsvImport()`
- [ ] `useCsvImport()` retourne une méthode `parseCsvFile(file)` qui parse un fichier CSV avec PapaParse
- [ ] Les mappings PC Finance (6 colonnes) et Manuvie (4 colonnes) sont définis comme constantes dans le composable
- [ ] Le parsing gère l'encoding utf-8 avec repli iso-8859-1
- [ ] La fonction retourne un objet structuré : `{ transactions: [], ignored: [], errors: [] }`

**Verification:**
- [ ] Build succeeds: `npm run build`
- [ ] Manuel : appeler `parseCsvFile` avec un fichier PC Finance valide → retourne des transactions parsées
- [ ] Manuel : appeler `parseCsvFile` avec un fichier Manuvie valide → retourne des transactions parsées

**Dependencies:** None

**Files likely touched:**
- `composables/useCsvImport.js` (création)

**Estimated scope:** Medium (3-5 fichiers)

---

### Task 2: Implémenter la détection automatique par en-tête + repli colonnes

**Description:** Dans le composable `useCsvImport`, implémenter la fonction `detectFormat(firstRow, columnCount)` qui détecte le format du CSV. Priorité 1 : analyser l'en-tête (1ʳᵉ ligne) — si elle contient `"Description","Catégorie","Nom du titulaire"` → PC Finance ; si elle contient `"compte","date","montant","description"` → Manuvie. Priorité 2 (repli) : 6 colonnes → PC Finance, 4 colonnes → Manuvie. Format inconnu → erreur explicite.

**Acceptance criteria:**
- [ ] La fonction `detectFormat` identifie PC Finance via l'en-tête `"Description","Catégorie","Nom du titulaire"`
- [ ] La fonction `detectFormat` identifie Manuvie via l'en-tête `"compte","date","montant","description"`
- [ ] En l'absence d'en-tête reconnaissable, le repli sur le nombre de colonnes fonctionne (6 → PC Finance, 4 → Manuvie)
- [ ] Un format non reconnu produit une erreur explicite (ex. `"Format de fichier non reconnu"`) et aucun parsing n'est effectué
- [ ] La ligne d'en-tête PC Finance est correctement ignorée (sautée lors du parsing des données)

**Verification:**
- [ ] Build succeeds: `npm run build`
- [ ] Manuel : fichier PC Finance avec en-tête → détecté comme PC Finance, en-tête ignorée
- [ ] Manuel : fichier Manuvie avec en-tête → détecté comme Manuvie
- [ ] Manuel : fichier 6 colonnes sans en-tête → détecté comme PC Finance (repli)
- [ ] Manuel : fichier 4 colonnes sans en-tête → détecté comme Manuvie (repli)
- [ ] Manuel : fichier 5 colonnes → erreur "Format non reconnu"

**Dependencies:** Task 1

**Files likely touched:**
- `composables/useCsvImport.js`

**Estimated scope:** Small (1-2 fichiers)

---

### Task 3: Normaliser la génération du `transactionId` et la validation des champs

**Description:** Dans le composable `useCsvImport`, implémenter la validation et la normalisation de chaque ligne parsée. Pour chaque ligne : valider la date (regex `^\d{2}/\d{2}/\d{4}$`), valider le montant (regex `^-?\d+\.\d{2}$`), extraire `year`/`month`/`transactionDate`, générer un `transactionId` déterministe via `slugify(dateSansSlash + amountSansPoint + descriptionNormalisée)`, arrondir le montant à 2 décimales (`Math.round(amount * 100) / 100`). Les lignes invalides sont comptabilisées comme `ignored`.

**Acceptance criteria:**
- [ ] La date est validée par regex `^\d{2}/\d{2}/\d{4}$` ; les dates invalides sont ignorées
- [ ] Le montant est validé par regex `^-?\d+\.\d{2}$` ; les montants invalides sont ignorés
- [ ] `year`, `month`, `transactionDate` sont correctement extraits de la date (format MM/DD/YYYY)
- [ ] `transactionId` est généré de façon déterministe : `slugify(date.replace(/\//g, '') + amount.replace('.', '') + description.replace(/\s/g, '').substring(0, 5))`
- [ ] Le montant est arrondi à 2 décimales : `Math.round(amount * 100) / 100`
- [ ] Les lignes invalides sont comptabilisées dans le tableau `ignored` avec un motif (date invalide, montant invalide)
- [ ] La description est nettoyée (`trim()`)

**Verification:**
- [ ] Build succeeds: `npm run build`
- [ ] Manuel : ligne avec date valide et montant valide → transaction normalisée produite
- [ ] Manuel : ligne avec date invalide → comptabilisée comme ignorée
- [ ] Manuel : ligne avec montant invalide → comptabilisée comme ignorée
- [ ] Manuel : deux lignes identiques (même date, montant, description) → même `transactionId` généré

**Dependencies:** Task 1, Task 2

**Files likely touched:**
- `composables/useCsvImport.js`

**Estimated scope:** Small (1-2 fichiers)

---

### Checkpoint: Parsing
- [ ] Le composable parse correctement un CSV PC Finance et un CSV Manuvie
- [ ] La détection par en-tête fonctionne, le repli par colonnes aussi
- [ ] Les formats inconnus sont rejetés avec une erreur explicite
- [ ] `npm run build` passe sans erreur

---

## Phase 2 : UI — Bouton + Modal

### Task 4: Remplacer l'`<input type="file">` par un bouton « Téléverser » + Dialog PrimeVue

**Description:** Dans `pages/index.vue`, remplacer l'`<input type="file" id="file" accept=".csv" @change="handleFileUpload" />` par un bouton PrimeVue « Téléverser » qui ouvre un `Dialog` PrimeVue. Le Dialog contient un champ de sélection de fichier (`<input type="file" accept=".csv">`), un bouton de confirmation « Importer » et un bouton « Annuler ». Le Dialog est piloté par une ref `displayImportModal`. Aucun import n'est déclenché tant que l'utilisateur n'a pas choisi un fichier ET cliqué sur « Importer ».

**Acceptance criteria:**
- [ ] Un bouton « Téléverser » (PrimeVue Button) est visible dans la vue, en remplacement de l'`<input type="file">` nu
- [ ] Cliquer sur « Téléverser » ouvre un Dialog PrimeVue (`v-model:visible`)
- [ ] Le Dialog contient un `<input type="file" accept=".csv">` pour sélectionner un fichier
- [ ] Le Dialog contient un bouton « Importer » et un bouton « Annuler »
- [ ] Le bouton « Annuler » ferme le Dialog sans déclencher d'import
- [ ] Le bouton « Importer » est désactivé tant qu'aucun fichier n'est sélectionné
- [ ] Le fichier sélectionné est stocké dans une ref (`selectedFile`)

**Verification:**
- [ ] Build succeeds: `npm run build`
- [ ] Manuel : clic sur « Téléverser » → le Dialog s'ouvre
- [ ] Manuel : sélection d'un fichier .csv → le nom du fichier est affiché, le bouton « Importer » est actif
- [ ] Manuel : clic sur « Annuler » → le Dialog se ferme, aucun import
- [ ] Manuel : clic sur « Importer » sans fichier → bouton désactivé, rien ne se passe

**Dependencies:** Task 1, Task 2, Task 3

**Files likely touched:**
- `pages/index.vue`

**Estimated scope:** Medium (3-5 fichiers)

---

### Task 5: Intégrer le composable dans le flux UI et gérer le retour utilisateur (compteurs + Toast)

**Description:** Connecter le composable `useCsvImport` au flux UI. Au clic sur « Importer » dans le Dialog, appeler `parseCsvFile(selectedFile)`, puis envoyer les transactions normalisées à l'API `POST /create/transaction`. Après la réponse, afficher un Toast PrimeVue avec le décompte : transactions téléversées (`count`), ignorées (`ignored.length`), déjà présentes (`transactions.length - count`). Recharger les transactions via le store (`transactionsStore.getAllTransactions`) pour mettre à jour les graphiques. Fermer le Dialog et réinitialiser le fichier sélectionné.

**Acceptance criteria:**
- [ ] Au clic sur « Importer », `parseCsvFile` est appelé avec le fichier sélectionné
- [ ] Les transactions normalisées sont envoyées à `POST /create/transaction` via `fetch`
- [ ] La réponse de l'API est traitée : `count` = nombre d'insertions réelles
- [ ] Un Toast PrimeVue affiche : `X transactions téléversées, Y ignorées, Z déjà présentes`
- [ ] En cas d'erreur (format inconnu, échec réseau), un Toast d'erreur est affiché
- [ ] Après succès, le store `transactionsStore.getAllTransactions()` est appelé pour recharger les données
- [ ] Le Dialog est fermé et le fichier sélectionné est réinitialisé
- [ ] Le Toast utilise `severity: 'success'` pour le succès, `severity: 'error'` pour les erreurs

**Verification:**
- [ ] Build succeeds: `npm run build`
- [ ] Manuel : import d'un fichier PC Finance valide → Toast avec décompte correct
- [ ] Manuel : réimport du même fichier → Toast indique 0 téléversée, toutes déjà présentes
- [ ] Manuel : import d'un fichier avec des lignes invalides → Toast indique le nombre d'ignorées
- [ ] Manuel : import d'un format inconnu → Toast d'erreur, aucun insert
- [ ] Manuel : après import réussi, les graphiques sont mis à jour

**Dependencies:** Task 4

**Files likely touched:**
- `pages/index.vue`

**Estimated scope:** Small (1-2 fichiers)

---

### Checkpoint: UI
- [ ] Le bouton « Téléverser » est visible et ouvre la modal
- [ ] La modal permet de sélectionner un .csv, de valider ou d'annuler
- [ ] Le retour utilisateur affiche ajoutées / ignorées / déjà présentes
- [ ] `npm run build` passe sans erreur

---

## Phase 3 : Nettoyage et conformité PRD

### Task 6: Supprimer la catégorisation par mots-clés, les filtres obsolètes, et appliquer la règle income/unknown

**Description:** Dans le composable `useCsvImport`, appliquer la règle de catégorisation simplifiée du PRD : `amount > 0 → categorieId = 'income'`, `amount <= 0 → categorieId = 'unknown'`. Supprimer toute logique de catégorisation par mots-clés (`categoriesWithoutUnknown`, `keywords.split`, `description.includes`). Supprimer les filtres obsolètes : `ignoredTransactionsArray` (`Paiement MBC`), `isUnique` (ligne contenant "unique"), et l'ajout de `(remboursement)` pour les REFUND PC Finance. La déduplication par `transactionId` dans `transactionsList` (fusion des montants) est également retirée — la déduplication est désormais entièrement gérée par `skipDuplicates` côté serveur.

**Acceptance criteria:**
- [ ] `amount > 0` → `categorieId = 'income'`
- [ ] `amount <= 0` → `categorieId = 'unknown'`
- [ ] Aucune logique de catégorisation par mots-clés n'est présente dans le composable
- [ ] Le filtre `ignoredTransactionsArray` (`Paiement MBC`) est supprimé
- [ ] Le filtre `isUnique` est supprimé
- [ ] L'ajout de `(remboursement)` pour les REFUND PC Finance est supprimé
- [ ] La fusion des montants par `transactionId` dans `transactionsList` est supprimée (chaque ligne produit une transaction distincte, la déduplication est gérée par `skipDuplicates`)

**Verification:**
- [ ] Build succeeds: `npm run build`
- [ ] Manuel : import d'un CSV avec des montants positifs → `categorieId = 'income'`
- [ ] Manuel : import d'un CSV avec des montants négatifs → `categorieId = 'unknown'`
- [ ] Manuel : une ligne contenant "Paiement MBC" n'est plus filtrée
- [ ] Manuel : une ligne contenant "unique" n'est plus filtrée
- [ ] Manuel : une ligne REFUND PC Finance n'ajoute pas `(remboursement)` à la description

**Dependencies:** Task 1, Task 2, Task 3

**Files likely touched:**
- `composables/useCsvImport.js`

**Estimated scope:** Small (1-2 fichiers)

---

### Task 7: Nettoyer `pages/index.vue` (code mort, imports inutilisés) et vérifier l'idempotence

**Description:** Nettoyer `pages/index.vue` : supprimer l'ancienne fonction `handleFileUpload`, les constantes `Manuvie`/`PCFinance`, les refs `transactionsList`/`transactionsAdded`, les imports devenus inutilisés (`slugify`, `useCategoriesStore` si plus utilisé directement). Vérifier que l'import reste fonctionnel et idempotent : réimporter le même fichier deux fois ne crée aucun doublon. Vérifier que les graphiques (chartData) continuent de fonctionner après import. S'assurer que le `Toast` est bien importé et utilisé.

**Acceptance criteria:**
- [ ] La fonction `handleFileUpload` est supprimée de `pages/index.vue`
- [ ] Les constantes `Manuvie` et `PCFinance` sont supprimées
- [ ] Les refs `transactionsList` et `transactionsAdded` sont supprimées
- [ ] Les imports inutilisés (`slugify`, `useCategoriesStore` si non utilisé) sont retirés
- [ ] L'import `useToast` et le `Toast` dans le template sont conservés et fonctionnels
- [ ] Réimporter le même fichier 2 fois → 0 doublon en base
- [ ] Les graphiques se mettent à jour après un import réussi
- [ ] `npm run build` passe sans erreur ni warning

**Verification:**
- [ ] Build succeeds: `npm run build`
- [ ] Manuel : import d'un fichier → transactions visibles dans les graphiques
- [ ] Manuel : réimport du même fichier → Toast indique 0 téléversée, toutes déjà présentes
- [ ] Manuel : vérification en base de données qu'aucun doublon n'existe
- [ ] Manuel : navigation vers les vues année/mois → les données importées sont visibles

**Dependencies:** Task 4, Task 5, Task 6

**Files likely touched:**
- `pages/index.vue`

**Estimated scope:** Small (1-2 fichiers)

---

### Checkpoint: Complete
- [ ] Tous les critères d'acceptation du PRD sont satisfaits
- [ ] 0 doublon au réimport
- [ ] 0 transaction sans categorieId valide
- [ ] `npm run build` passe sans erreur
- [ ] Prêt pour revue