# PRD — Assignation automatique des catégories par mots-clés (PRD05)

## 1. Executive Summary

### Problème
Actuellement, à l'import d'un CSV (PRD04), chaque transaction reçoit une catégorie « brute » fondée uniquement sur le signe du montant : `amount > 0 → income`, sinon `unknown`. La grande majorité des transactions tombent donc dans `unknown`, et l'utilisateur doit corriger manuellement les catégories a posteriori. Le champ `Category.keywords` est déjà peuplé dans le seed mais n'est **jamais exploité**.

### Solution proposée
À l'import, assigner automatiquement une catégorie à chaque transaction en comparant sa `description` aux mots-clés (`keywords`) de chaque catégorie. Un mot-clé (qui peut être une combinaison de plusieurs mots) est « contenu » dans la description, insensible à la casse. En cas de correspondance unique, la catégorie est assignée. En cas de conflit (plusieurs catégories correspondent à la même description), un avertissement s'affiche dans une modal et l'utilisateur ajuste les mots-clés concernés avant ré-assignation. Si aucun mot-clé ne correspond, la transaction est placée dans `unknown`.

### Critères de succès (KPIs)
- **100 %** des transactions dont la description contient exactement un mot-clé d'une catégorie sont assignées à cette catégorie.
- **0 transaction** assignée à une catégorie ambiguë sans résolution explicite (tout conflit est bloqué jusqu'à correction).
- **100 %** des transactions sans correspondance sont placées dans `unknown` (aucune transaction sans `categorieId` résolue / FK invalide).
- **0 doublon** conservé côté import : le mécanisme d'idempotence du PRD04 (`transactionId` + `skipDuplicates`) reste intact.
- **Temps de catégorisation manuelle réduit** : la proportion de transactions restant en `unknown` après import diminue significativement (les mots-clés du seed couvrent les libellés récurrents).

## 2. User Experience & Functionality

### Personas
- **Utilisateur final (propriétaire des finances)** : importe ses relevés CSV et souhaite que les catégories soient pré-remplies automatiquement, sans intervention manuelle systématique.
- **Utilisateur gestionnaire des règles** : maintient la liste des mots-clés par catégorie et corrige les conflits.

### User Stories
- **Story 1** : En tant qu'utilisateur, je veux que la catégorie d'une transaction soit déduite automatiquement de sa description, afin de ne pas catégoriser chaque ligne à la main.
- **Story 2** : En tant qu'utilisateur, je veux que les mots-clés à plusieurs mots soient reconnus comme une combinaison complète (et non mot à mot), afin que des libellés comme « paiement sainte-julie ville de - taxes » matchent correctement.
- **Story 3** : En tant qu'utilisateur, je veux être averti quand une description correspond à plusieurs catégories, afin de lever l'ambiguïté en ajustant les mots-clés avant l'assignation.
- **Story 4** : En tant qu'utilisateur, je veux qu'une transaction sans correspondance soit placée dans `unknown`, afin qu'aucune transaction ne reste sans catégorie valide.

### Critères d'acceptation (Acceptance Criteria)

**Story 1 — Assignation automatique**
- [ ] Chaque transaction importée reçoit un `categorieId` résolu à partir de sa description.
- [ ] Le matching est insensible à la casse (`MAXI` ≡ `maxi`).
- [ ] Les espaces autour des mots-clés et de la description sont ignorés (`trim`).

**Story 2 — Mots-clés multi-mots**
- [ ] Un mot-clé composite (« paiement sainte-julie ville de - taxes ») est traité comme une chaîne unique et doit apparaître en intégralité dans la description pour matcher.
- [ ] Les mots-clés sont séparés par des virgules, chaque élément étant `trim`é ; les éléments vides sont ignorés.

**Story 3 — Conflit entre catégories**
- [ ] Si une description correspond à **2 catégories distinctes ou plus**, l'import est interrompu et une modal d'avertissement liste chaque conflit (description + catégories candidates + mots-clés fautifs).
- [ ] L'utilisateur peut **ajuster les mots-clés** (retirer/renommer le mot-clé en conflit sur l'une des catégories) directement depuis la modal.
- [ ] La correction des mots-clés est **enregistrée en base de données** (persistée via `PUT /update/category`), et non appliquée uniquement en mémoire.
- [ ] Une fois le conflit levé, la transaction est ré-assignée et l'import reprend.
- [ ] Aucune transaction ne peut être insérée tant qu'un conflit n'est pas résolu.

**Story 4 — Repli `unknown`**
- [ ] Une description sans aucune correspondance → `categorieId = 'unknown'`.
- [ ] La catégorie `unknown` (id `unknown`) est supposée exister en base (elle est créée par le seed) ; aucun code d'import ne la crée à la volée.

### Non-Goals (hors périmètre)
- **Ne pas supprimer** l'idempotence du PRD04 (`transactionId` + `createMany({ skipDuplicates: true })`).
- **Ne pas modifier** le modèle `Category` ni le schéma Prisma (le format `keywords` en chaîne séparée par virgules est conservé).
- **Ne pas introduire** de catégorisation côté serveur ni de nouveau endpoint : le matching s'effectue côté client, la route `POST /create/transaction` reste inchangée.
- **Ne pas gérer** l'édition/suppression de transactions ni la création de nouvelles catégories via l'UI d'import.
- **Ne pas implémenter** de scoring/flou (ex. distance de Levenshtein) : le matching est strictement un `includes` de sous-chaîne.

## 3. AI System Requirements

Aucune composante IA n'est impliquée : il s'agit d'un matching déterministe par sous-chaîne (`String.includes`) sur des mots-clés configurés.

## 4. Technical Specifications

### 4.1 Vue d'ensemble

```
┌──────────────────────────────────────────────────────────────┐
│ Import CSV (PRD04) : parse → normalisation de la description │
└──────────────────────────┬───────────────────────────────────┘
                           ▼
┌──────────────────────────────────────────────────────────────┐
│ Charger les catégories (id, name, keywords) depuis           │
│ /read/category (useCategoriesStore)                          │
└──────────────────────────┬───────────────────────────────────┘
                           ▼
┌──────────────────────────────────────────────────────────────┐
│ Matching par mots-clés (insensible à la casse, sous-chaîne)  │
│  0 correspondance  → 'unknown'                               │
│  1 correspondance  → cette catégorie                         │
│  N > 1 correspondances → CONFLIT                             │
└──────────────────────────┬───────────────────────────────────┘
                           ▼ (si conflit)
┌──────────────────────────────────────────────────────────────┐
│ Modal de résolution : ajuster les mots-clés, ré-assigner     │
└──────────────────────────┬───────────────────────────────────┘
                           ▼ (plus de conflit)
┌──────────────────────────────────────────────────────────────┐
│ POST /create/transaction (inchangé, skipDuplicates)          │
└──────────────────────────────────────────────────────────────┘
```

### 4.2 Modèle de données cible (rappel, inchangé)

```prisma
model Category {
  id           String        @id @default(uuid())
  name         String        @db.VarChar(255)
  keywords     String        // liste séparée par virgules : "maxi,iga,metro"
  groupe       String
  color        String
  transactions Transaction[]
}

model Transaction {
  // ...
  description String
  // ...
  categorie   Category @relation(fields: [categorieId], references: [id])
  categorieId String
}
```

- `keywords` reste une **chaîne unique** séparée par virgules (ex. `'maxi,kim phat,iga'`).
- `categorieId` est la FK vers `Category.id`.

### 4.3 Règle de matching

Pour chaque transaction importée :

1. **Normaliser** : `descriptionLower = description.trim().toLowerCase()`.
2. Pour chaque catégorie `c` (hors traitements spécifiques ci-dessous) :
   - `kwList = c.keywords.split(',')`
   - pour chaque `kw` de `kwList` : `kw = kw.trim().toLowerCase()` ; ignorer si `kw === ''`.
   - `match(c) = kwList.some(kw => kw !== '' && descriptionLower.includes(kw))`.
3. **Collecter** les catégories `matches = [c for c where match(c)]`.

Règles de décision :

| Nombre de correspondances | Action |
|---------------------------|--------|
| 0 | `categorieId = 'unknown'` |
| 1 | `categorieId = matches[0].id` |
| ≥ 2 | **Conflit** : suspendre, résoudre via modal, puis ré-exécuter le matching |

### 4.4 Catégorie `unknown` (id : `unknown`)

- La catégorie de repli a l'id **`unknown`** (et non `unknow`), conformément au `prisma/seed.js`.
- Ses `keywords` sont vides (`''`) : elle ne peut donc **jamais** être retournée par le matching, uniquement comme repli.
- Elle est considérée comme **déjà présente en base** ; aucun code d'import ne la crée dynamiquement.

### 4.5 Gestion des conflits

Un conflit est défini par : `(transactionId, description, [{ id, name, keyword }])`.

Flux de résolution :
1. Le matching détecte `N ≥ 2` catégories pour une description.
2. Une **modal d'avertissement** (PrimeVue Dialog) s'ouvre et liste chaque conflit avec :
   - la description concernée ;
   - les catégories candidates et le mot-clé qui a déclenché chacune ;
   - un contrôle d'édition des mots-clés (pour retirer/renommer le mot-clé fautif).
3. L'utilisateur **ajuste** les mots-clés. La modification est persistée via `updateCategory` (`PUT /update/category`).
4. Le matching est **ré-exécuté** pour les transactions en conflit (et uniquement celles-ci).
5. Boucle 2→4 jusqu'à ce qu'il n'y ait plus aucun conflit ; l'import se poursuit alors.

### 4.6 Choix d'architecture : frontend vs backend

| Critère | Frontend (`useCsvImport.js` + `pages/index.vue`) | Backend (`create/transaction.js`) |
|---------|--------------------------------------------------|-----------------------------------|
| **Résolution interactive des conflits** | ✅ Naturel : la modal de conflit s'intègre au Dialog d'import déjà existant. | ❌ Complexe : nécessite un aller-retour asynchrone et un second flux « pending conflicts ». |
| **Fraîcheur des catégories** | ⚠️ Nécessite de charger `/read/category` avant matching. | ✅ Recharge en base au moment de l'écriture. |
| **Source de vérité unique** | ⚠️ La logique vit côté client ; un second point d'entrée devrait la dupliquer. | ✅ Unique, appliquée à tout point d'écriture. |
| **Testabilité / pureté** | ✅ Le matching peut être extrait en fonction pure testable. | ✅ Fonction pure côté route également possible. |
| **Complexité / coût de mise en œuvre** | ✅ Faible : réutilise l'infrastructure d'import + store existants. | ❌ Élevé : refonte du flux POST + gestion d'état « en attente ». |
| **Retour utilisateur immédiat** | ✅ La détection de conflit se fait avant l'envoi, sans insertion partielle. | ⚠️ Risque d'insertion partielle puis de correction différée. |

**Recommandation : Frontend.**
La résolution de conflit est fondamentalement **interactive** (l'utilisateur doit corriger les mots-clés via une modal). Le frontend dispose déjà de toute l'infrastructure nécessaire (`Dialog` d'import, `useCategoriesStore`, `updateCategory`). Le matching est isolé dans une **fonction pure** (testable et réutilisable), tandis que la route `POST /create/transaction` reste inchangée (elle ne fait qu'insérer des transactions déjà catégorisées).

### 4.7 Suppression de la règle `amount > 0 → income`

- L'ancien repli `numericAmount > 0 ? 'income' : 'unknown'` (dans `normalizeRow` de `useCsvImport.js`) est **supprimé** et remplacé par le matching par mots-clés.
- **Conséquence assumée** : un montant positif dont la description ne matche aucune catégorie tombera dans `unknown`. Les libellés de revenus récurrents sont couverts par les mots-clés de la catégorie `income` (`cas mfq-af`, `pay canada`, etc.).
- **Note de repli secondaire (option, à confirmer en implémentation)** : conserver `amount > 0 → income` comme filet **uniquement** si aucun mot-clé `income` ne matche, afin d'éviter qu'un salaire non reconnu bascule dans `unknown`. Ce point est listé en question ouverte (§5).

### 4.8 Integration Points

- **Fichiers concernés** :
  - `composables/useCsvImport.js` : ajouter le matching (fonction pure) et renvoyer les conflits détectés.
  - `pages/index.vue` : brancher le matching, afficher la modal de conflit, boucler la résolution, poursuivre l'import.
  - `store/categories.js` : fiabiliser `getAllCategories` (voir §5, bug existant : `categories` est un `reactive({})`, or le code lui assigne `categories.value`).
  - `server/routes/create/transaction.js` : **inchangé** (insertion `createMany({ skipDuplicates: true })`).
- **Librairies** : PrimeVue `Dialog`/`Button`/`Toast` (déjà présents), `papaparse` (parsing), aucune dépendance nouvelle.
- **Stores** : `useCategoriesStore` (récupérer les catégories + `updateCategory` pour persister l'ajustement des mots-clés), `useTransactionsStore` (rechargement après import).

### 4.9 Sécurité & Privacy

- Le matching s'effectue **côté client**, à partir des catégories déjà présentes dans l'app ; aucune donnée supplémentaire n'est exposée.
- La seule écriture additionnelle est la mise à jour des `keywords` d'une catégorie via `PUT /update/category` (opération déjà existante, limitée aux catégories).
- Aucune donnée n'est envoyée à un tiers ; tout reste en base locale.
- L'import reste **additif** et idempotent : les enregistrements existants ne sont ni écrasés ni supprimés.

## 5. Risks & Roadmap

### Rollout phasé
- **MVP (v1.0)** :
  - Fonction pure `matchCategories(description, categories)` → `{ categorieId }` ou `{ conflicts }`.
  - Assignation `0 → unknown`, `1 → catégorie`, `N ≥ 2 → conflit`.
  - Modal de résolution de conflit (ajuster mots-clés + persister) + boucle de ré-assignation.
  - Intégration dans `useCsvImport.js` / `pages/index.vue`.
- **v1.1** :
  - Tests unitaires du matching (casse, multi-mots, espaces, conflits).
  - Amélioration du retour utilisateur : décompte des transactions assignées par catégorie et de celles restées en `unknown`.
  - Correction du store `categories.js` (passage à un `ref`/`shallowRef` cohérent).
- **v2.0** (optionnel) :
  - UI dédiée de gestion des mots-clés par catégorie (hors flux d'import).
  - Support d'un séparateur/config plus riche de `keywords` (ex. JSON) si le besoin émerge.

### Risques techniques
- **Faux négatifs (pas de match)** : libellés non couverts → transaction en `unknown`. Contre-mesure : le seed couvre les libellés récurrents ; v1.1 informe l'utilisateur du volume restant en `unknown`.
- **Conflits fréquents sur mots-clés génériques** (ex. « amazon » présent dans `Maison` et `Récurrent`) : le matching remonte un conflit qui force une correction ponctuelle. Contre-mesure : la modal identifie précisément le mot-clé fautif pour un ajustement ciblé.
- **Mots-clés très courts** (ex. sous-chaînes accidentelles) : risque de faux positifs. Contre-mesure : documenter la règle `includes` et recommander des mots-clés suffisamment spécifiques ; pas de fuzzy match en v1.
- **Bug `categories.js`** : `categories` est déclaré `reactive({})` mais utilisé comme `categories.value`. Contre-mesure : corriger le store dans ce PRD (ou au plus tard en v1.1) pour fiabiliser le chargement des catégories.
- **Casse/accent** : variations accentuées (« Épicerie » vs « epicerie »). Contre-mesure : normalisation `toLowerCase()` côté matching ; pas de normalisation d'accents en v1 (à documenter).

### Questions ouvertes
- **Filet `income`** : faut-il conserver `amount > 0 → income` comme repli secondaire (avant `unknown`) pour les montants positifs non reconnus ? *Proposition par défaut : non, suivre strictement la règle « aucun mot-clé → unknown », les libellés de revenus étant déjà couverts par les mots-clés `income`.*
- **Mots-clés vides ou dupliqués au sein d'une même catégorie** : dédupliquer ou laisser tel quel ? *Proposition : ignorer les éléments vides ; ne dédupliquer que si nécessaire en v1.1.*

## Définition de « Done »
- Chaque transaction importée reçoit un `categorieId` via matching par mots-clés, ou `unknown` en absence de correspondance.
- Les mots-clés multi-mots sont supportés (sous-chaîne intégrale, insensible à la casse).
- Un conflit (≥ 2 catégories) bloque l'import et force une résolution via modal avant insertion.
- La règle `amount > 0 → income` est remplacée par le matching par mots-clés.
- La route d'insertion reste inchangée et l'idempotence du PRD04 est préservée.
- Ce PRD reflète l'implémentation réellement réalisée.