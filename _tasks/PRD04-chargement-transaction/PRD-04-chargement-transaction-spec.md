# PRD — Chargement de transactions par téléversement CSV (PRD04)

## 1. Executive Summary

### Problème
Aujourd'hui, l'import de transactions se fait via un `<input type="file">` brut, directement posé dans `pages/index.vue` (fonction `handleFileUpload`). L'expérience est minimale : aucun bouton clair « Téléverser », aucun choix explicite du fichier via une interface dédiée, et la détection du format des CSV est implicite (basée uniquement sur le nombre de colonnes). L'utilisateur n'a pas de retour précis sur le nombre de transactions importées, ignorées ou déjà présentes.

### Solution proposée
Ajouter un **bouton « Téléverser »** qui ouvre une **modal (Dialog PrimeVue)** dans laquelle l'utilisateur sélectionne un fichier `.csv`. Le fichier est parsé avec PapaParse, puis une **détection automatique du format** identifie s'il s'agit d'un CSV **PC Finance** (6 colonnes avec en-tête) ou **Manuvie** (4 colonnes). Les transactions sont normalisées au format du modèle `Transaction` et insérées en base de façon **idempotente** (déduplication via `transactionId` + `createMany({ skipDuplicates: true })`).

### Critères de succès (KPIs)
- **100 %** des lignes valides d'un CSV PC Finance sont converties au format `Transaction` (en-tête ignorée).
- **100 %** des lignes valides d'un CSV Manuvie sont converties au format `Transaction`.
- **0 doublon** : rejouer le téléversement du même fichier n'insère aucune transaction déjà présente (idempotence).
- **0 transaction** insérée sans `categorieId` résolue (aucune FK invalide).
- L'utilisateur reçoit un retour explicite : nombre de transactions **téléversées**, **ignorées** et **déjà existantes** (dédupliquées).

## 2. User Experience & Functionality

### Personas
- **Utilisateur final (propriétaire des finances)** : importe régulièrement ses relevés bancaires CSV pour alimenter les vues année/mois et la vue « Overview ».
- **Développeur / mainteneur** : ajoute ou ajuste des formats CSV de banques au fil du temps.

### User Stories
- **Story 1** : En tant qu'utilisateur, je veux un bouton « Téléverser » visible, afin de comprendre où et comment importer mes transactions.
- **Story 2** : En tant qu'utilisateur, je veux sélectionner un fichier `.csv` dans une modal dédiée, afin d'éviter tout déclenchement d'import accidentel.
- **Story 3** : En tant qu'utilisateur, je veux que le format (PC Finance ou Manuvie) soit détecté automatiquement, afin de ne pas avoir à choisir moi-même le type de fichier.
- **Story 4** : En tant qu'utilisateur, je veux un retour clair après l'import (transactions ajoutées / ignorées / déjà présentes), afin de savoir si l'opération a réussi.

### Critères d'acceptation (Acceptance Criteria)

**Story 1 — Bouton « Téléverser »**
- [ ] Un bouton intitulé « Téléverser » est visible dans la vue (en remplacement de l'`<input type="file">` nu actuel).
- [ ] Cliquer sur ce bouton ouvre la modal d'import.

**Story 2 — Modal de sélection de fichier**
- [ ] La modal contient un champ de sélection de fichier limité aux extensions `.csv` (`accept=".csv"`).
- [ ] La modal contient une action de confirmation/import et une action d'annulation.
- [ ] Aucun import n'est déclenché tant que l'utilisateur n'a pas choisi un fichier et validé.

**Story 3 — Détection automatique du format**
- [ ] Un CSV PC Finance (6 colonnes, en-tête `"Description","Catégorie","Nom du titulaire","Date","Heure","Montant"`) est détecté et sa 1ʳᵉ ligne (en-tête) est ignorée.
- [ ] Un CSV Manuvie (4 colonnes, en-tête `"compte","date","montant","description"`) est détecté.
- [ ] La détection s'appuie d'abord sur l'en-tête quand il est présent, avec repli sur le nombre de colonnes (6 ↔ PC Finance, 4 ↔ Manuvie).
- [ ] Un fichier non reconnu affiche un message d'erreur explicite et n'insère rien.

**Story 4 — Retour utilisateur**
- [ ] Après l'import, l'utilisateur voit le nombre de transactions téléversées, ignorées (lignes invalides) et déjà présentes (dédupliquées).
- [ ] Une notification (Toast PrimeVue) confirme le succès ou l'échec de l'opération.

### Non-Goals (hors périmètre)
- **Ne pas gérer la catégorisation automatique** (affectation d'une catégorie par mots-clés/règles métier) : ceci sera traité dans un PRD ultérieur. Les transactions importées reçoivent uniquement une catégorie par défaut (voir §4.6).
- Ne pas créer de nouvelle catégorie ni modifier le modèle `Category`.
- Ne pas gérer d'autres formats de banque que PC Finance et Manuvie (extensible plus tard).
- Ne pas modifier les vues existantes (année/mois, Overview) au-delà de l'ajout du bouton/modal.
- Ne pas gérer l'édition/suppression de transactions dans ce PRD.

## 3. AI System Requirements

Aucune composante IA n'est impliquée : il s'agit d'un parsing CSV déterministe et d'une insertion en base.

## 4. Technical Specifications

### 4.1 Vue d'ensemble

```
┌──────────────────────────────────────────────────────────────┐
│ Utilisateur clique « Téléverser »                            │
└──────────────────────────┬───────────────────────────────────┘
                           ▼
┌──────────────────────────────────────────────────────────────┐
│ Modal (PrimeVue Dialog) : sélection fichier .csv            │
└──────────────────────────┬───────────────────────────────────┘
                           ▼ fichier
┌──────────────────────────────────────────────────────────────┐
│ Parsing PapaParse (encoding utf-8 / iso-8859-1)             │
│  - détection format (en-tête puis nb colonnes)              │
│  - normalisation → Transaction                              │
│  - génération transactionId (clé stable)                    │
└──────────────────────────┬───────────────────────────────────┘
                           ▼ liste normalisée
┌──────────────────────────────────────────────────────────────┐
│ POST /create/transaction (createMany + skipDuplicates)      │
└──────────────────────────┬───────────────────────────────────┘
                           ▼ Prisma Client
┌──────────────────────────────────────────────────────────────┐
│ MySQL nuxt-sd — Transaction model                           │
└──────────────────────────────────────────────────────────────┘
```

### 4.2 Modèle de données cible (rappel)

```prisma
model Transaction {
  id              String   @id @default(uuid())
  transactionId   String?  @unique
  transactionDate String
  year            Int
  month           Int
  description     String
  amount          Float
  categorie       Category @relation(fields: [categorieId], references: [id])
  categorieId     String
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
}
```

Les champs produits par le parseur sont : `transactionDate`, `year`, `month`, `description`, `amount`, `categorieId`, `transactionId`. `id` est auto-généré (UUID).

### 4.3 Formats CSV source

#### 4.3.1 Format PC Finance (6 colonnes)

En-tête (à ignorer) :
```
"Description","Catégorie","Nom du titulaire","Date","Heure","Montant"
```

Exemple de lignes :
```
"SOCIETE IMMOBILIERE BE","PURCHASE","GAEL","07/31/2026","08:05 PM","-16.00"
"SUBWAY 68880","PURCHASE","GAEL","07/31/2026","06:35 PM","-11.03"
"CINEMA BELOEIL","PURCHASE","GAEL","07/31/2026","12:47 AM","-22.00"
```

Mapping PC Finance → Transaction :

| Index | Colonne source | Champ cible | Règle |
|-------|----------------|-------------|-------|
| 0 | `Description` | `description` | Copie directe (trim). |
| 1 | `Catégorie` | — (non utilisé) | Ignoré (catégorisation hors périmètre). |
| 2 | `Nom du titulaire` | — (non utilisé) | Ignoré. |
| 3 | `Date` | `transactionDate`, `year`, `month` | Format `MM/DD/YYYY`. |
| 4 | `Heure` | — (non utilisé) | Ignoré. |
| 5 | `Montant` | `amount` | `Number(valeur)`, ex. `-16.00`. |

#### 4.3.2 Format Manuvie (4 colonnes)

En-tête :
```
"compte","date","montant","description"
```

Exemple de lignes :
```
"Compte joint 1680483",08/22/2025,-64.61,"TPV Achat PARC SIX FLAGS 62283760"
"Compte joint 1680483",08/22/2025,-123.73,"Virement Interac-Envoyer des fonds"
"Compte joint 1680483",08/25/2025,-72.41,"INS TRADERS MTL."
```

Mapping Manuvie → Transaction :

| Index | Colonne source | Champ cible | Règle |
|-------|----------------|-------------|-------|
| 0 | `compte` | — (non utilisé) | Ignoré. |
| 1 | `date` | `transactionDate`, `year`, `month` | Format `MM/DD/YYYY`. |
| 2 | `montant` | `amount` | `Number(valeur)`, ex. `-64.61`. |
| 3 | `description` | `description` | Copie directe (trim). |

### 4.4 Détection automatique du format

1. **Par en-tête (prioritaire)** : si la 1ʳᵉ ligne contient `"Description","Catégorie","Nom du titulaire"` → **PC Finance** ; si elle contient `"compte","date","montant","description"` → **Manuvie**.
2. **Par nombre de colonnes (repli)** : 6 colonnes → **PC Finance**, 4 colonnes → **Manuvie**.
3. **Non reconnu** : format inconnu → erreur utilisateur explicite, aucun insert.

Remarque : la logique de détection actuelle dans `pages/index.vue` (`row.length === 6` ↔ PC Finance, `row.length === 4` ↔ Manuvie) est conservée comme repli ; l'en-tête est ajoutée pour fiabiliser la détection et ignorer proprement la ligne d'en-tête PC Finance.

### 4.5 Normalisation et validation

Pour chaque ligne (hors en-tête) :

- **Date** : valider par regex `^\d{2}/\d{2}/\d{4}$` (format `MM/DD/YYYY`). Extraire `month = Number(date.split('/')[0])`, `year = Number(date.split('/')[2])`, `transactionDate = date` (string brute).
- **Montant** : valider par regex `^-?\d+\.\d{2}$` (float 2 décimales). `amount = Number(valeur)`.
- **Description** : `trim()`.
- Lignes invalides (date ou montant non conformes) → comptabilisées comme **ignorées**, non insérées.
- Aucun filtrage métier additionnel n'est requis dans ce PRD (l'ancienne logique `ignoredTransactionsArray`/`Paiement MBC`/`unique` est sortie du périmètre, sauf si besoin explicite).

### 4.6 Catégorie par défaut (catégorisation hors périmètre)

- **`amount > 0`** → `categorieId = 'income'` (règle simple conservée).
- **`amount <= 0`** → `categorieId = 'unknown'`.
- Toute logique de catégorisation par mots-clés est **déférée à un prochain PRD** et ne doit pas être réintroduite ici (voir §2 Non-Goals).

### 4.7 Clé de déduplication (`transactionId`)

- Générer un `transactionId` **déterministe et stable** à partir du tuple `(transactionDate, amount, description)`, par exemple `slugify(dateSansSlash + amountSansPoint + descriptionNormalisée)` (approche déjà utilisée dans `handleFileUpload` pour construire l'id).
- `transactionId` est `@unique` dans le modèle : `createMany({ skipDuplicates: true })` s'appuie sur cette contrainte pour ignorer les doublons en réimport.
- Les transactions déjà présentes sont comptabilisées comme **déjà existantes** (dédupliquées), pas comme doublons insérés.

### 4.8 Integration Points

- **Route API** : `POST /create/transaction` (`server/routes/create/transaction.js`) — déjà en place, utilise `prisma.transaction.createMany({ data, skipDuplicates: true })`. Aucune modification requise.
- **Impact UI** : `pages/index.vue` — remplacer l'`<input type="file">` nu par un bouton « Téléverser » + modal. Extraire la logique `handleFileUpload` dans un composable/helper réutilisable si pertinent (ex. `composables/useCsvImport.js`).
- **Librairies** : `papaparse` (`^5.4.1`, déjà dépendance), `slugify` (`^1.6.6`), PrimeVue `Dialog`/`Button`/`FileUpload`/`Toast` (`primevue ^3.32.2`).
- **Stores** : `useTransactionsStore` (recharger les transactions après import), `useCategoriesStore` (résolution des catégories par défaut `income`/`unknown`).
- **Encoding** : parser en `utf-8` avec repli `iso-8859-1` (l'ancien code utilisait `encoding: 'iso-8859-1'`) pour gérer les accents.

### 4.9 Sécurité & Privacy

- Le fichier est traité **côté client** (parsing PapaParse), puis seuls les champs normalisés du modèle sont envoyés au serveur via l'API existante.
- Aucune donnée n'est envoyée à un tiers ; tout reste en base locale.
- Le serveur ne lit pas le fichier directement ; les données transitent en JSON via `/create/transaction`.
- L'import est **additif** : les enregistrements existants ne sont jamais écrasés ni supprimés.
- Aucune donnée personnelle nouvelle n'est stockée au-delà des relevés déjà possédés par l'utilisateur.

## 5. Risks & Roadmap

### Rollout phasé
- **MVP (v1.0)** :
  - Bouton « Téléverser » + modal de sélection de fichier dans `pages/index.vue`.
  - Détection automatique PC Finance / Manuvie (en-tête + repli colonnes).
  - Parsing, normalisation, validation et insertion `createMany` idempotente.
  - Retour utilisateur (ajoutées / ignorées / déjà présentes) via compteurs + Toast.
  - Catégorie par défaut `income`/`unknown` (catégorisation automatique hors périmètre).
- **v1.1** :
  - Extraction de la logique d'import dans `composables/useCsvImport.js` pour plus de testabilité.
  - Journalisation/conservation du décompte des lignes ignorées avec motif (date/montant invalide, format inconnu).
  - Tests unitaires sur la détection de format et la normalisation.
- **v2.0** (optionnel) :
  - Support de formats de banques additionnels via une config déclarative.
  - Gestion de la catégorisation automatique (PRD dédié).

### Risques techniques
- **Détection de format ambiguë** : un CSV à 4 ou 6 colonnes sans en-tête peut être mal classé. Contre-mesure : privilégier l'en-tête, documenter le repli, et afficher une erreur claire en cas de doute.
- **Date locale vs `MM/DD/YYYY`** : les formats `MM/DD` vs `DD/MM` peuvent être inversés selon la locale. Contre-mesure : se conformer strictement à `MM/DD/YYYY` (documenté dans les deux formats) et rejeter les dates non conformes.
- **Précision `Float` sur les montants** : risque d'arrondi binaire sur les centimes. Contre-mesure : conserver 2 décimales (`Math.round(amount * 100) / 100` à l'insertion si nécessaire).
- **Déduplication sans `transactionId`** : si `transactionId` est omis/non généré, un réimport peut créer des doublons. Contre-mesure : garantir la génération d'un `transactionId` stable pour chaque ligne et s'appuyer sur `skipDuplicates`.
- **Encoding des accents** : un mauvais encodage altère les descriptions. Contre-mesure : repli `iso-8859-1` → `utf-8`.
- **Volume** : fichiers de relevés de taille modérée (centaines/quelques milliers de lignes), trivial pour MySQL via `createMany`.

## Définition de « Done »
- Un bouton « Téléverser » visible ouvre une modal de sélection de fichier `.csv`.
- Les formats PC Finance (6 colonnes, en-tête ignorée) et Manuvie (4 colonnes) sont détectés automatiquement et convertis correctement.
- Les transactions sont insérées en base sans doublon (réimport idempotent) et chaque transaction a un `categorieId` valide (`income`/`unknown`).
- L'utilisateur reçoit un retour explicite (ajoutées / ignorées / déjà présentes) via compteurs et Toast.
- La catégorisation automatique par mots-clés n'est pas implémentée (reportée à un prochain PRD).
- Ce PRD reflète l'implémentation réellement réalisée.