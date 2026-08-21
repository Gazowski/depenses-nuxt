# Tâches d'intégration — Table de relevés bancaires (PRD03)

---

## Task 1: Ajouter la colonne `transactionId` (nullable, unique) au modèle `Transaction`

**Description:** Ajouter un champ `transactionId String? @unique` au modèle `Transaction` du schéma Prisma (`prisma/schema.prisma`), puis créer et appliquer la migration correspondante (`prisma migrate dev --name add_transaction_id`). Le champ sert de clé métier de déduplication pour un import idempotent. Il est **nullable** pour ne pas impacter les lignes existantes, et `UNIQUE` pour garantir l'idempotence des insertions à venir.

**Acceptance criteria:**
- [ ] Le modèle `Transaction` expose `transactionId String? @unique`
- [ ] Une migration Prisma nommée (ex. `add_transaction_id`) est générée et appliquée
- [ ] Le client Prisma régénéré inclut `transactionId`
- [ ] Les transactions existantes ne sont pas rejetées (la colonne est nullable)
- [ ] `prisma migrate status` est à jour (aucune migration en attente)

**Verification:**
- [ ] `npx prisma migrate dev --name add_transaction_id` s'exécute sans erreur
- [ ] Build/load succeeds: `npm run dev` démarre sans erreur (le client régénéré compile)
- [ ] Manual check: `npx prisma studio` (ou `describe Transaction`) montre `transactionId VARCHAR(191) NULL UNIQUE`

**Dependencies:** None

**Files likely touched:**
- `prisma/schema.prisma`
- `prisma/migrations/<timestamp>_add_transaction_id/migration.sql` (généré)

**Estimated scope:** Small (1 fichier modifié + 1 migration générée)

---

## Task 2: Créer le parser du dump PostgreSQL (blocs `COPY`)

**Description:** Créer le module/script `prisma/integrate-releves.js` (ou un module util `prisma/parse-releves.js`) capable de lire `_tasks/PRD03-integration-table/releves-bancaires.sql`, d'extraire les 10 lignes du bloc `COPY public.category` et les ~2 868 lignes du bloc `COPY public.transaction`, puis de les découper en TSV (tabulations) en conservant l'ordre des colonnes source. Normaliser l'encodage UTF-8 des caractères mojibake (ex. `INTÃ‰RÃŠT`) et exposer des fonctions pures testables (`parseCategories()`, `parseTransactions()`).

**Acceptance criteria:**
- [ ] Les blocs `COPY public.category` et `COPY public.transaction` sont correctement localisés dans le fichier
- [ ] Chaque ligne est découpée en colonnes selon la liste `(id, "transactionId", "transactionDate", description, amount, "createdAt", "updatedAt", "categoryId")` (et son équivalent catégorie)
- [ ] Les 10 catégories et ~2 868 transactions sont extraites sans doublon ni perte
- [ ] Les caractères mal encodés sont normalisés en UTF-8
- [ ] Les montants sont parsés en `Number` et arrondis à 2 décimales (`Math.round(amount * 100) / 100`)
- [ ] `createdAt`/`updatedAt` sont convertis en `Date` valides
- [ ] `transactionDate` reste au format `YYYY-MM-DD` (String) et dérive `year`/`month` (entiers)
- [ ] Le module n'effectue aucun accès base (couplage lâche, testable)

**Verification:**
- [ ] Tests pass: exécution d'un mini-script node qui parse et affiche `categories.length === 10` et `transactions.length` ~ 2 868
- [ ] Build succeeds: `node prisma/integrate-releves.js --dry-run` (ou le mode sec équivalent) sans erreur
- [ ] Manual check: inspecter une ligne importée et vérifier `transactionDate`, `year`, `month`, `amount` corrects

**Dependencies:** None (peut être développé en parallèle de Task 1)

**Files likely touched:**
- `prisma/integrate-releves.js` (nouveau, ou `prisma/parse-releves.js`)

**Estimated scope:** Medium (1 fichier de parsing + helpers, sans code Prisma)

---

## Task 3: Synchroniser les catégories (upsert + backfill + normalisation `unknown`/`unknow`)

**Description:** Implémenter dans le script la synchronisation des catégories sources vers la table `Category`. Pour chaque catégorie source : `slug = title` ; upsert par `id = slug` (create si absent, update si présent). Backfiller `name`, `color`, `groupe` et **fusionner** `keywords` (union sans perte avec l'existant). Gérer la normalisation `unknown`/`unknow` : créer `unknown`, re-pointer les transactions existantes `categorieId='unknow'` vers `'unknown'`, puis supprimer `unknow`.

**Acceptance criteria:**
- [ ] Les 10 catégories source sont upsertées par slug `id` (`loan`, `income`, `investment`, `groceries`, `reccurent`, `home`, `health`, `leisure`, `unknown`, `blacklist`)
- [ ] La catégorie `loan` (`Pret Hypothécaire`, `#580AFF`, `Dépense`) est créée
- [ ] `color` et `groupe` sont backfillés sur toutes les catégories
- [ ] `keywords` est fusionnée sans perte (l'existant + le contenu du dump)
- [ ] Le slug `unknown` est normalisé ; `unknow` n'existe plus en fin de script
- [ ] Aucune catégorie orpheline : toute catégorie résolue par les transactions existe en base
- [ ] Le slug généré est unique (pas de collision sur `id`)

**Verification:**
- [ ] Tests pass: après exécution, `prisma.category.findMany()` retourne 10 catégories avec `id='loan'` et `id='unknown'`
- [ ] Build succeeds: `node prisma/integrate-releves.js` sans erreur
- [ ] Manual check: via `npx prisma studio`, vérifier `loan`, `color`/`groupe` remplis, `keywords` enrichies, absence de `unknow`

**Dependencies:** Task 2 (le parser doit fournir les catégories)

**Files likely touched:**
- `prisma/integrate-releves.js`

**Estimated scope:** Medium (1 fichier, logique d'upsert + normalisation)

---

## Task 4: Importer les transactions manquantes (résolution catégorie + dédup + insert)

**Description:** Implémenter l'import additif des transactions : construire un index `categoryId(int) → slug`, résoudre `categorieId` (slug string) pour chaque transaction, pré-charger les `transactionId` déjà présents en base, filtrer les lignes nouvelles (clé `transactionId` absente), puis insérer via `prisma.transaction.createMany({ data, skipDuplicates: true })`. Échouer explicitement si une transaction n'a pas de catégorie résolue.

**Acceptance criteria:**
- [ ] Le mapping `categoryId` (10-19) vers les slugs cibles est implémenté (10→loan, 11→income, … 18→unknown, 19→blacklist)
- [ ] Les transactions déjà présentes (même `transactionId`) ne sont pas réinsérées
- [ ] Les transactions du dump dont `transactionId` est absent sont insérées avec `transactionId` renseigné
- [ ] Chaque transaction insérée a un `categorieId` valide (aucune FK invalide)
- [ ] Si un `categoryId` source est inconnu → le script échoue (exit code ≠ 0) avec un message clair
- [ ] `year`/`month`/`transactionDate`/`amount` transposés conformément au PRD (section 4.2)
- [ ] Le rejeu du script n'insère aucun doublon (idempotence)

**Verification:**
- [ ] Tests pass: premier run insère N transactions ; second run insère 0 transaction
- [ ] Build succeeds: `node prisma/integrate-releves.js` sans erreur
- [ ] Manual check: `prisma.transaction.count()` augmente de N, chaque ligne avec `categorieId` non null et `transactionId` non null

**Dependencies:** Task 1 (colonne `transactionId`), Task 3 (catégories synchronisées)

**Files likely touched:**
- `prisma/integrate-releves.js`

**Estimated scope:** Medium (1 fichier, logique d'import + dédup)

---

## Task 5: Orchestrer la commande d'intégration + journalisation

**Description:** Finaliser le script `prisma/integrate-releves.js` en un point d'entrée exécutable : séquencement complet (parse → catégories → transactions), journalisation du nombre de catégories upsertées et de transactions insérées, arrêt explicite en cas d'échec, et ajout d'un script npm `integrate` dans `package.json`. Choisir le fichier dump de façon robuste (path relatif au repo).

**Acceptance criteria:**
- [ ] `npm run integrate` exécute le script de bout en bout
- [ ] Le script journalise : nombre de catégories upsertées, de transactions insérées, de transactions sautées (déjà présentes)
- [ ] Le script retourne un code de sortie non nul en cas d'erreur (catégorie non résolue, connexion échouée)
- [ ] `package.json` expose `"integrate": "node prisma/integrate-releves.js"`
- [ ] L'exécution se termine en ≤ 30 s pour les ~2 868 transactions
- [ ] Le script ferme proprement la connexion Prisma (`$disconnect()`)

**Verification:**
- [ ] Tests pass: `npm run integrate` affiche les compteurs attendus et se termine sans erreur
- [ ] Build succeeds: `npm run integrate` exécutable depuis la racine
- [ ] Manual check: rejouer `npm run integrate` → 0 insertion (idempotence), compteurs corrects

**Dependencies:** Tasks 2, 3, 4

**Files likely touched:**
- `prisma/integrate-releves.js`
- `package.json`

**Estimated scope:** Small (finalisation du point d'entrée + 1 ligne package.json)

---

## Task 6: Mettre à jour le seed (`prisma/seed.js`) pour les installations neuves

**Description:** Mettre à jour `prisma/seed.js` pour qu'une installation neuve (`prisma db seed`) reflète l'état post-intégration : ajouter la catégorie `loan`, corriger le slug `unknown` (au lieu de `unknow`), et enrichir `color`/`groupe`/`keywords` de toutes les catégories à partir du dump. Le seed reste idempotent (usage d'`upsert`).

**Acceptance criteria:**
- [ ] Le seed crée/upserte les 10 catégories (dont `loan` avec `#580AFF`, `Dépense`)
- [ ] Le slug `unknown` remplace `unknow` dans le seed
- [ ] Chaque catégorie a `color`, `groupe` et des `keywords` enrichies (alignées sur le dump)
- [ ] `prisma db seed` s'exécute sans erreur sur une base vide
- [ ] Aucune référence résiduelle à `unknow`

**Verification:**
- [ ] Tests pass: `npx prisma db seed` puis vérifier 10 catégories présentes
- [ ] Build succeeds: `npm run dev` démarre sans erreur après seed
- [ ] Manual check: `prisma.category.findMany()` confirme `loan` et `unknown`, plus de `unknow`

**Dependencies:** Task 3 (définit précisément l'état catégorie cible)

**Files likely touched:**
- `prisma/seed.js`

**Estimated scope:** Medium (réécriture/ajout de lignes dans 1 fichier)

---

## Task 7: Valider les KPIs et exécuter les tests de non-régression (année/mois + Overview)

**Description:** Exécuter les vérifications finales du PRD : confirmer les 5 KPIs, valider que les vues année/mois et la vue « Overview » affichent l'historique jusqu'à février 2025 sans erreur, et qu'aucune régression n'affecte l'existant (upload CSV, navigation, catégories).

**Acceptance criteria:**
- [ ] KPI 1 : 100 % des catégories source représentées (10 catégories, `loan` incluse)
- [ ] KPI 2 : 0 doublon (rejeu de l'intégration = 0 insertion)
- [ ] KPI 3 : 100 % des transactions du dump absentes en cible sont insérées
- [ ] KPI 4 : 0 transaction sans `categorieId` résolue
- [ ] KPI 5 : exécution ≤ 30 s pour ~2 868 transactions
- [ ] Story 3 : la catégorie `Pret Hypothécaire` (`loan`) est visible dans l'application
- [ ] Story 3 : les transactions 2023-03 → 2025-02 sont présentes et bien rattachées
- [ ] Régression : vues année/mois et `Overview` fonctionnent sans erreur après l'import
- [ ] Régression : l'upload CSV et la page d'accueil fonctionnent toujours

**Verification:**
- [ ] Tous les critères ci-dessus sont cochés
- [ ] Build succeeds: `npm run dev` sans erreur (serveur sur `http://localhost:3006`)
- [ ] Manual check: parcourir les vues dans le navigateur et vérifier les données de février 2025

**Dependencies:** Tasks 1-6

**Files likely touched:**
- Aucun (validation manuelle + requêtes de contrôle via Prisma)

**Estimated scope:** XS (validation uniquement)

---

## Checkpoints

### Checkpoint: Fondation (après Task 1)
- [ ] Colonne `transactionId` ajoutée, migration appliquée, client Prisma régénéré
- [ ] `npm run dev` démarre sans erreur

### Checkpoint: Catégories (après Tasks 2-3)
- [ ] 10 catégories en base, `loan` visible, slug `unknown` normalisé
- [ ] `color`/`groupe`/`keywords` enrichis sur toutes les catégories

### Checkpoint: Transactions (après Tasks 4-5)
- [ ] Import idempotent (rejeu = 0 insertion), 0 FK invalide
- [ ] Script npm `integrate` opérationnel, exécution ≤ 30 s

### Checkpoint: Complete (après Tasks 6-7)
- [ ] 100 % des KPIs du PRD satisfaits
- [ ] Vues année/mois et Overview fonctionnelles sans erreur
- [ ] Seed à jour pour les installations neuves
- [ ] Prêt pour revue