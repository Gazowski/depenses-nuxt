# PRD — Intégration d'une table de relevés bancaires (PRD03)

## 1. Executive Summary

### Problème
Le projet dispose d'un dump de base de données PostgreSQL (`_tasks/PRD03-integration-table/releves-bancaires.sql`) contenant des **transactions** et des **catégories** issus d'un ancien système de suivi de dépenses (« suivi-depenses »). La structure de ce dump ne correspond pas à celle de la base MySQL actuelle gérée par Prisma (`nuxt-sd`), et les données (catégories enrichies + transactions manquantes) doivent être rapatriées sans casser l'existant.

### Solution proposée
Créer un **processus d'intégration idempotent** qui :
1. **Identifie les nouvelles catégories** présentes dans le dump mais absentes de la base cible (`loan` / « Pret Hypothécaire »).
2. **Identifie les nouvelles transactions** présentes dans le dump mais absentes de la base cible, via une clé métier déterministe (`transactionId`).
3. **Identifie les différences de structure** entre la table source (PostgreSQL) et la table en place (Prisma/MySQL), et produit la correspondance de champs.
4. **Ajoute** les catégories manquantes et les transactions manquantes (merge additif, sans écraser l'existant).

### Critères de succès (KPIs)
- **100 %** des catégories du dump source sont représentées en base cible après intégration (aucune catégorie orpheline).
- **0 doublon** de transaction : l'intégration est rejouable sans créer de doublons (idempotence).
- **100 %** des transactions du dump dont la clé métier (`transactionId`) est absente de la cible sont insérées.
- **0 %** de transaction insérée sans `categorieId` résolue (aucune FK invalide).
- L'intégration s'exécute en **≤ 30 s** pour ~2 868 transactions.

## 2. User Experience & Functionality

### Personas
- **Développeur / administrateur des données** : personne qui exécute la migration ponctuelle de données entre l'ancien système et l'application Nuxt.
- **Utilisateur final (propriétaire des finances)** : bénéficie des données rapatriées dans les vues par année/mois et dans la vue « Overview ».

### User Stories
- **Story 1** : En tant que développeur, je veux un mapping documenté entre le dump PostgreSQL et le schéma Prisma, afin de savoir exactement comment chaque champ est transposé.
- **Story 2** : En tant que développeur, je veux un script d'import qui n'insère que les transactions et catégories absentes, afin de pouvoir le rejouer sans risque.
- **Story 3** : En tant qu'utilisateur, je veux retrouver les transactions de l'ancien système (mars 2023 → février 2025) dans l'application, afin de conserver l'historique complet.

### Critères d'acceptation (Acceptance Criteria)

**Story 1 — Mapping de structure**
- [ ] Chaque colonne source de `category` et `transaction` (dump) possède une colonne cible Prisma documentée, même quand la transposition n'est pas directe (ex. `transactionDate` → `transactionDate` + `year` + `month`).
- [ ] Le mapping des slugs (`title` source) vers les IDs cibles (`Category.id`) est explicite (ex. `title='loan'` → `id='loan'`).

**Story 2 — Import idempotent**
- [ ] Le script lit le dump et extrait les catégories et transactions sans doublon.
- [ ] Le script consulte la base cible et n'insère que les enregistrements manquants.
- [ ] La clé de déduplication transactionnelle est `("transactionId")` (unique dans la source), complétée si besoin par `(transactionDate, description, amount)`.
- [ ] Le script résout `categoryId` (int) vers `categorieId` (slug string) via la table `category.title`.

**Story 3 — Résultat observable**
- [ ] La catégorie « Pret Hypothécaire » (`loan`) est visible dans l'application.
- [ ] Les transactions des 24 mois couverts par le dump sont présentes et rattachées à la bonne catégorie.
- [ ] Les vues par année/mois et la vue « Overview » continuent de fonctionner sans erreur après l'import.

### Non-Goals (hors périmètre)
- Ne pas modifier le fonctionnement métier de l'application (aucun changement d'UI requis dans ce PRD).
- Ne pas supprimer ni réécrire les transactions déjà présentes dans la base MySQL.
- Ne pas migrer le schéma PostgreSQL vers MySQL en l'état (on **mappe vers** le schéma Prisma existant, on n'adopte pas les `int`/`date`/`varchar` source).
- Ne pas automatiser la synchronisation récurrente (c'est une migration ponctuelle).
- Ne pas recréer l'historique antérieur à mars 2023 (hors contenu du dump).

## 3. AI System Requirements

Aucune composante IA n'est impliquée : il s'agit d'une migration de données déterministe.

## 4. Technical Specifications

### 4.1 Vue d'ensemble

```
┌──────────────────────────────────────────────────────────────┐
│ Source : releves-bancaires.sql (PostgreSQL 17)              │
│  - public.category (10 lignes)                              │
│  - public.transaction (~2 868 lignes, 2023-03 → 2025-02)   │
└──────────────────────────────────────────────────────────────┘
                             │ parsing + mapping
                             ▼
┌──────────────────────────────────────────────────────────────┐
│ Script d'intégration (Node.js, Prisma)                      │
│  1. parse le dump (COPY blocks catégories/transactions)     │
│  2. upsert des catégories (slug → id)                       │
│  3. résout categorieId, déduit year/month                   │
│  4. insert des transactions manquantes (createMany)         │
└──────────────────────────────────────────────────────────────┘
                             │ Prisma Client
                             ▼
┌──────────────────────────────────────────────────────────────┐
│ Cible : MySQL nuxt-sd (Prisma)                              │
│  - Category (id String uuid, name, keywords, groupe, color) │
│  - Transaction (id String uuid, transactionDate, year,      │
│    month, description, amount, categorieId, createdAt, ...) │
└──────────────────────────────────────────────────────────────┘
```

### 4.2 Différences de structure (Source vs Cible)

#### Table `category`

| Champ source (dump) | Type source | Champ cible (Prisma) | Type cible | Règle de transposition |
|---------------------|-------------|----------------------|------------|------------------------|
| `id` | `integer` (PK, seq) | — (non importé) | — | L'id numérique source est écarté ; on utilise le slug. |
| `name` | `varchar NOT NULL` | `name` | `String @db.VarChar(255)` | Copie directe. |
| `title` | `varchar NOT NULL` | `id` | `String @id` | **`title` devient l'id** slug (ex. `'income'`). |
| `color` | `varchar NOT NULL` | `color` | `String` | Copie directe (avec valeur par défaut si absente). |
| `groupe` | `varchar NOT NULL` | `groupe` | `String` | Copie directe (ex. `Dépense`, `Revenu`, `Interne`). |
| `keywords` | `text NOT NULL` | `keywords` | `String` | Copie directe (liste séparée par `,`). |
| — | — | `transactions` | relation | Générée par Prisma. |

**Contraintes à noter** : la source impose `UNIQUE(name)` et `UNIQUE(title)` ; la cible n'a pas d'unicité sur ces colonnes. Le script doit garantir l'unicité des slugs qu'il génère.

#### Table `transaction`

| Champ source (dump) | Type source | Champ cible (Prisma) | Type cible | Règle de transposition |
|---------------------|-------------|----------------------|------------|------------------------|
| `id` | `integer` (PK, seq) | — (non importé) | — | L'id numérique est écarté ; la cible génère un UUID. |
| `transactionId` | `varchar UNIQUE` | *(aucun)* | — | **Absent de la cible** → sert de clé métier de déduplication. |
| `transactionDate` | `date NOT NULL` | `transactionDate` | `String` | Formaté en `YYYY-MM-DD`. |
| — | — | `year` | `Int` | Dérivé de `transactionDate` (année). |
| — | — | `month` | `Int` | Dérivé de `transactionDate` (mois, 1-12). |
| `description` | `varchar NOT NULL` | `description` | `String` | Copie directe. |
| `amount` | `numeric(10,2)` | `amount` | `Float` | Copie directe (conversion numérique). |
| `categoryId` | `integer` (FK → category.id) | `categorieId` | `String` (FK → Category.id) | Résolu via `category.title` → `Category.id`. |
| `createdAt` | `timestamp` | `createdAt` | `DateTime @default(now())` | Copié s'il existe, sinon `now()`. |
| `updatedAt` | `timestamp` | `updatedAt` | `DateTime @updatedAt` | Copié s'il existe, sinon `now()`. |

**Points de divergence majeurs**
1. **Identifiants** : entiers + séquences (source) → UUID texte (cible). Les `id` source ne sont **pas** conservés.
2. **Clé naturelle absente côté cible** : `transactionId` est le seul moyen fiable de dédupliquer. C'est un **gap structurel** à traiter — soit en ajoutant `transactionId` au schéma cible (recommandé), soit en dédupliquant sur la clé composite `(transactionDate, description, amount)`.
3. **Type de la date** : `DATE` (source) vs `String` + `year`/`month` dérivés (cible).
4. **Précision du montant** : `numeric(10,2)` (source) vs `Float` (cible) — risque d'arrondi binaire sur les centimes.
5. **Champ `title`** : la cible n'a pas de colonne `title` ; elle est exploitée comme slug d'identification.

### 4.3 Nouvelles catégories

Le dump contient **10 catégories**. En les rapprochant du seed actuel (`prisma/seed.js`, qui en contient 9), on identifie :

#### Catégorie réellement nouvelle
| slug cible (`id`) | `name` (affichage) | `color` | `groupe` | Remarks |
|-------------------|--------------------|---------|----------|---------|
| `loan` | `Pret Hypothécaire` | `#580AFF` | `Dépense` | Absente du seed actuel et du `README_private.md`. |

#### Catégories à réconcilier (déjà existantes mais avec écarts)
| Slug source (`title`) | Slug seed actuel | Écart identifié |
|-----------------------|------------------|------------------|
| `unknown` | `unknow` | Typo d'id dans le seed (`unknow`). À corriger vers `unknown`, ou mapper explicitement. |
| `income`, `investment`, `groceries`, `reccurent`, `home`, `health`, `leisure`, `blacklist` | identiques | Pas d'écart d'id. |

#### Enrichissements pour TOUTES les catégories existantes
Le seed actuel ne renseigne ni `color`, ni `groupe`, et fournit des `keywords` **beaucoup moins riches** que le dump. L'intégration doit **backfiller** `color`, `groupe` et `keywords` (fusionner en conservant l'existant, ou aligner sur le dump). Exemples d'enrichissement notable :
- `income` : le dump ajoute `pay canada,pay paie/payroll,ctc canada,ins psdcp/rsdfp,rit canada,gouv. quebec,fed canada,ins admin by cl,ins cl pshcp,ins pshcp/rssfp,ins psdcp/rsdfp`…
- `home` : le dump ajoute `amazon.ca` + de nombreuses variantes (`amzn mktp`, `urban planet`, `shein`, etc.).
- `health` : le dump ajoute `centre dentaire,kinatex sports physio,clinique sante dix30,doyle,epiderma,bath & body works,oral science`, etc.
- `leisure` : le dump ajoute de nombreux commerçants (restos, cinéma, abonnements).
- `reccurent` : le dump ajoute `frais annuels,ins uv assurance,ssq,ins traders mtl.,cpsj,ins admin by cl`, etc.

### 4.4 Nouvelles transactions

Le bloc `COPY public.transaction` du dump contient **~2 868 lignes** (ids source 1998 → 4865), couvrant la période **2023-03-01 → 2025-02-28**.

**Définition d'une « nouvelle transaction »** : une transaction du dump est nouvelle si sa **clé métier** n'existe pas encore en base cible.

- Clé métier retenue (priorité) : `transactionId` (unique côté source).
- Clé de repli si `transactionId` n'est pas ajouté au schéma : `(transactionDate, description, amount)`.

> ⚠️ La cible actuelle n'expose **pas** `transactionId`. Pour que l'import soit fiable, le PRD recommande d'ajouter un champ `transactionId` (nullable, `UNIQUE`) au modèle `Transaction` **avant** l'import. Sans cela, la détection de doublons reste approximative.

### 4.5 Mapping de l'identifiant de catégorie

| `categoryId` source (int) | slug cible (`Category.id`) |
|---------------------------|----------------------------|
| 10 | `loan` |
| 11 | `income` |
| 12 | `investment` |
| 13 | `groceries` |
| 14 | `reccurent` |
| 15 | `home` |
| 16 | `health` |
| 17 | `leisure` |
| 18 | `unknown` (corrigé depuis `unknow`) |
| 19 | `blacklist` |

### 4.6 Flux d'intégration détaillé

1. **Préparation du schéma** (option recommandée) : ajouter `transactionId String? @unique` au modèle `Transaction` + migration Prisma.
2. **Parser le dump** : extraire les 10 lignes `COPY public.category` et les ~2 868 lignes `COPY public.transaction`. Conserver les valeurs en TSV (`\t`).
3. **Synchroniser les catégories** :
   - Pour chaque ligne source, déterminer `slug = title`.
   - `upsert` par `id = slug` : créer si absent, sinon mettre à jour `name`, `color`, `groupe` et fusionner `keywords`.
   - Cas particulier `unknown`/`unknow` : normaliser vers `unknown`.
4. **Résoudre la catégorie** : construire un index `categoryId(int) → slug`. Utiliser le slug comme `categorieId`.
5. **Déduire `year` et `month`** : parser `transactionDate` (ISO) → `year`, `month` (entiers), et conserver `transactionDate` en `String` (même format ISO).
6. **Filtrer les transactions nouvelles** :
   - Récupérer les clés déjà présentes (ex. tous les `transactionId` existants).
   - Ne conserver que les lignes du dump dont la clé est absente.
7. **Insérer** : utiliser `prisma.transaction.createMany({ data, skipDuplicates: true })` (même approche que `server/routes/create/transaction.js`), avec un `connect`/`categorieId` résolu.
8. **Vérifier** : journaliser le nombre de catégories upsertées et de transactions insérées ; échouer si des transactions n'ont pas de catégorie résolue.

### 4.7 Integration Points

- **Base cible** : MySQL `nuxt-sd` via `DATABASE_URL` (`.env`), client Prisma (`@prisma/client`).
- **Seed actuel** : `prisma/seed.js` (9 catégories) — à compléter avec `loan` et à enrichir.
- **Route existante** : `server/routes/create/transaction.js` illustre déjà `createMany({ skipDuplicates: true })` ; le script d'intégration peut s'en inspirer.
- **Route de lecture** : `server/routes/read/category.js` et `read/transactions.js` — inchangées.
- **Script à créer** : `prisma/integrate-releves.js` (hors seed) ou intégré à la commande de seed, selon le choix d'exécution.

### 4.8 Sécurité & Privacy
- Le script est exécuté ponctuellement en local, aucune exposition réseau supplémentaire.
- Aucune donnée tiers n'est envoyée ; tout reste en base locale.
- L'import est **additif** : les enregistrements existants ne sont jamais supprimés ni écrasés.
- Les mots-clés de catégories restent des listes séparées par virgules ; aucune donnée personnelle n'est ajoutée au-delà des relevés déjà possédés.

## 5. Risks & Roadmap

### Rollout phasé
- **MVP (v1.0)** :
  - Mapping de structure documenté (ce PRD).
  - Ajout de `loan` (`Pret Hypothécaire`) et réconciliation `unknown`/`unknow`.
  - Backfill `color`, `groupe`, `keywords` des catégories existantes.
  - Script d'import des transactions nouvelles avec déduplication.
- **v1.1** :
  - Ajout du champ `transactionId` (`@unique`) dans le schéma `Transaction` pour une déduplication robuste et rejouable.
  - Tests de non-régression sur les vues année/mois et Overview.
- **v2.0** (optionnel) :
  - Automatisation de l'import incrémental à chaque nouveau dump.

### Risques techniques
- **Déduplication sans clé naturelle** : sans `transactionId`, un rejeu peut recréer des doublons. Contre-mesure : ajouter `transactionId` + index unique avant l'import.
- **Mismatch `unknown`/`unknow`** : le slug du seed est un typo. Contre-mesure : normaliser vers `unknown` et mettre à jour les transactions existantes si nécessaire.
- **Précision `Float` vs `numeric(10,2)`** : risque d'arrondi sur les centimes. Contre-mesure : arrondir à 2 décimales à l'import (`Math.round(amount * 100) / 100`).
- **FK non résolue (`categoryId` inconnu)** : toutes les valeurs source (10-19) couvrent la table `category`. Contre-mesure : valider à l'exécution et échouer si un `categoryId` n'a pas de slug correspondant.
- **Volume** : ~2 868 lignes, trivial pour MySQL. Contre-mesure : `createMany` par lots si besoin.
- **Encoding** : le dump contient quelques caractères mal encodés (ex. `INTÃ‰RÃŠT`, `PAYÃ...`). Contre-mesure : normaliser en UTF-8 lors du parse.

## Définition de « Done »
- Le mapping source → cible est documenté (section 4.2).
- `loan` est présent en base et toutes les catégories ont `color`, `groupe` et des `keywords` enrichis.
- Le script insère uniquement les transactions absentes, sans doublon, et toutes les lignes ont un `categorieId` valide.
- Les vues année/mois et Overview affichent l'historique jusqu'à février 2025 sans erreur.
- Ce PRD reflète l'implémentation réellement réalisée.