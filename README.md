# Depenses Nuxt

## Scripts d'import de relevés bancaires

### `scripts/convert-csv.js` — Conversion CSV format A → format B

Convertit un relevé bancaire brut (format A) en CSV structuré (format B).

**Format A** (entrée) : lignes entre guillemets, sans séparateur
```
"jj/mm jj/mm DESCRIPTION VARIABLE MONTANT $"
```

**Format B** (sortie) : `mm/jj/aaaa,"description",montant`
```csv
01/05/2025,"JEAN COUTU 188 SAINTE JULIE QC",-9.33
```

**Règles appliquées :**
- La 2ᵉ date est supprimée
- La 1ʳᵉ date passe de `jj/mm` à `mm/jj/2025`
- Le signe du montant est inversé, l'unité `$` et les espaces de milliers sont retirés, la virgule devient un point décimal
- La description est entourée de guillemets (compatible CSV)

```bash
node scripts/convert-csv.js "chemin/vers/releve.csv"
# Sortie → archive/archive-converti.csv
```

---

### `prisma/integrate-csv.js` — Intégration CSV format B → base de données

Importe un fichier CSV au format B dans la table `Transaction` avec déduplication.

**Fonctionnalités :**
- Parsing du format `mm/dd/yyyy,"description",montant`
- Déduplication par `transactionId` (hash MD5 de `date|description|montant`) → ré-exécution sans doublon
- Catégorie `unknown` créée automatiquement si absente en base
- Insertion par batch de 1000 avec `skipDuplicates: true`

```bash
# Dry-run (vérification sans écriture)
node prisma/integrate-csv.js "archive/archive-converti.csv" --dry-run

# Import réel
node prisma/integrate-csv.js "archive/archive-converti.csv"
```

**Chaîne complète :**
```bash
node scripts/convert-csv.js "mon-releve.csv"
node prisma/integrate-csv.js "archive/archive-converti.csv"
```

---

### `prisma/assign-categories.js` — Catégorisation rétroactive des transactions « unknown »

Recatégorise automatiquement les transactions déjà présentes en base et ayant
la catégorie `unknown`. Applique la même logique de matching par mots-clés que
l'import (`matchCategories` / `assignCategories`) :

- **0 correspondance** → la transaction reste en `unknown`
- **1 correspondance** → la catégorie est assignée
- **N correspondances (conflit)** → le conflit est signalé et la transaction reste en `unknown` (à corriger manuellement)

```bash
# Dry-run (vérification sans écriture)
node prisma/assign-categories.js --dry-run

# Catégorisation réelle
node prisma/assign-categories.js

# Ou via npm
npm run assign-categories
```

---

## Nuxt 3

Look at the [Nuxt 3 documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup

Make sure to install the dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm run dev

# yarn
yarn dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm run build

# yarn
yarn build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm run preview

# yarn
yarn preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.
