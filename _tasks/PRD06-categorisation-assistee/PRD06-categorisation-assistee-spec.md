# PRD06 — Catégorisation assistée par IA des transactions inconnues

## 1. Executive Summary

### Problem Statement
Après l'import CSV (PRD04) et le matching par mots-clés (PRD05), un nombre significatif de transactions reste non catégorisé (`categorieId = 'unknown'`). L'utilisateur doit actuellement les catégoriser manuellement une par une, ce qui est fastidieux et répétitif — de nombreuses transactions partagent la même description et devraient recevoir la même catégorie.

### Proposed Solution
Un flux de catégorisation assistée par IA (Gemini Flash) qui, pour chaque description inconnue unique :
1. Propose une catégorie via l'IA
2. Laisse l'humain valider ou corriger la proposition
3. Applique la catégorie choisie à **toutes** les transactions partageant cette description (avec cases à cocher pour désélectionner)

Le tout depuis une page dédiée `/categorize`, accessible via un lien "Classer les inconnus" dans la barre de navigation latérale (sidebar).

### Success Criteria
- **Taux de proposition correcte** : ≥ 80 % des propositions de l'IA sont acceptées sans correction humaine
- **Temps de catégorisation** : réduire d'au moins 70 % le temps nécessaire pour catégoriser un lot de transactions inconnues (par rapport à la méthode manuelle une-par-une)
- **Couverture** : après un passage complet du flux, 0 transaction avec `categorieId = 'unknown'` ne partageant une description déjà traitée
- **Temps de réponse IA** : chaque appel à Gemini Flash retourne en ≤ 3 secondes
- **Aucune transaction modifiée sans consentement** : l'humain valide chaque catégorie avant toute écriture en base

---

## 2. User Experience & Functionality

### User Personas
- **Gael** : utilisateur unique, importe ses relevés bancaires CSV tous les mois, souhaite catégoriser rapidement les nouvelles transactions inconnues.

### User Stories

| # | Story | Priority |
|---|-------|----------|
| US1 | En tant qu'utilisateur, je veux cliquer sur un lien "Classer les inconnus" dans la sidebar pour accéder à la page de catégorisation assistée | P0 |
| US2 | En tant qu'utilisateur, je veux que l'IA me propose une catégorie pour chaque description inconnue | P0 |
| US3 | En tant qu'utilisateur, je veux pouvoir accepter la proposition de l'IA ou choisir une autre catégorie dans une liste déroulante | P0 |
| US4 | En tant qu'utilisateur, je veux que la catégorie choisie s'applique à toutes les transactions ayant la même description, avec possibilité de décocher certaines transactions | P0 |
| US5 | En tant qu'utilisateur, je veux voir une barre de progression indiquant combien de descriptions inconnues restent à traiter | P1 |
| US6 | En tant qu'utilisateur, je veux pouvoir quitter le flux à tout moment et reprendre plus tard | P1 |

### Acceptance Criteria

#### US1 — Accès à la page de catégorisation
- [ ] Un lien "Classer les inconnus" est présent dans la sidebar de navigation (`components/Navigation.vue`)
- [ ] Le lien n'est visible que s'il existe au moins une transaction avec `categorieId = 'unknown'`
- [ ] Le clic redirige vers `/categorize`
- [ ] La page `/categorize` affiche un état vide si aucune transaction inconnue n'existe

#### US2 — Proposition IA
- [ ] À l'arrivée sur `/categorize`, le système récupère toutes les transactions avec `categorieId = 'unknown'`
- [ ] Les descriptions uniques sont extraites et regroupées
- [ ] Pour chaque description unique, un appel à Gemini Flash est effectué avec :
  - La description à classifier
  - La liste des catégories existantes (id, name, keywords)
  - 3 à 5 exemples de transactions déjà catégorisées (description → catégorie)
- [ ] L'IA retourne un JSON structuré : `{ categorieId, confidence, reasoning }`
- [ ] Un indicateur de chargement est affiché pendant l'appel IA
- [ ] En cas d'échec de l'appel IA (timeout, erreur API), la catégorie `unknown` est proposée par défaut et l'utilisateur peut choisir manuellement

#### US3 — Validation humaine
- [ ] La proposition de l'IA est affichée avec :
  - La description de la transaction
  - Le nom de la catégorie proposée (avec couleur associée)
  - Le score de confiance (0-100)
  - Le raisonnement court de l'IA
- [ ] Un select/dropdown permet de choisir une autre catégorie parmi toutes les catégories existantes
- [ ] Un bouton "Valider" confirme la catégorie (celle proposée ou celle corrigée)

#### US4 — Application en masse
- [ ] Après validation, toutes les transactions ayant la même description sont listées
- [ ] Chaque transaction est affichée avec : date, description, montant, et une case à cocher (cochée par défaut)
- [ ] L'utilisateur peut décocher des transactions spécifiques à exclure
- [ ] Un bouton "Appliquer" associe la catégorie choisie à toutes les transactions cochées via `PUT /update/transaction`
- [ ] Un résumé confirme : "X transactions associées à [Nom Catégorie]"
- [ ] Le flux passe automatiquement à la description inconnue suivante

#### US5 — Barre de progression
- [ ] Une barre de progression indique "Description X sur Y" (descriptions uniques traitées / total)
- [ ] Un compteur indique le nombre total de transactions inconnues restantes

#### US6 — Interruption et reprise
- [ ] Un bouton "Quitter" permet de sortir du flux à tout moment
- [ ] Les transactions déjà catégorisées restent en base
- [ ] Les transactions non encore traitées restent `unknown`
- [ ] Revenir sur `/categorize` reprend le flux là où il s'était arrêté (nouvelles descriptions inconnues restantes)

### Non-Goals
- **Pas de ré-entraînement automatique** : l'IA n'apprend pas des corrections humaines pour les appels suivants (v1)
- **Pas de catégorisation automatique sans validation humaine** : chaque décision passe par l'humain
- **Pas de modification des keywords des catégories** : l'IA propose une catégorie, elle ne modifie pas les règles de matching existantes
- **Pas de gestion des conflits** : si l'IA hésite, elle propose quand même une seule catégorie (avec confidence faible) — la résolution de conflit reste dans le scope du PRD05
- **Pas de batch processing asynchrone** : le flux est synchrone et interactif (une description à la fois)

---

## 3. AI System Requirements

### Tool Requirements
- **Modèle** : Gemini Flash (Google Generative AI)
- **Clé API** : `GOOGLE_API_KEY_CATEGORY` déclarée dans `.env`
- **SDK** : `@google/generative-ai` (à ajouter aux dépendances si absent)
- **Timeout** : 10 secondes par appel

### Prompt Design (Prompt C — Raisonnement structuré)

```
Tu es un expert en classification de transactions bancaires personnelles.

CONTEXTE :
Voici les catégories disponibles avec leurs mots-clés associés :
- {id}: {name} → mots-clés: {keywords}
- {id}: {name} → mots-clés: {keywords}
- ...

EXEMPLES DE TRANSACTIONS CLASSIFIÉES :
| Description | Catégorie |
|-------------|-----------|
| {description} | {categoryName} |
| {description} | {categoryName} |
| {description} | {categoryName} |

TRANSACTION À CLASSIFIER :
Description : "{description}"

INSTRUCTIONS :
1. Analyse la description pour identifier le commerçant, le service ou la nature de la dépense.
2. Choisis la catégorie la plus appropriée parmi la liste.
3. Si plusieurs catégories sont possibles, choisis la plus probable.
4. Si aucune catégorie ne correspond vraiment, utilise "unknown".

Retourne UNIQUEMENT ce JSON (pas de markdown, pas de texte autour) :
{"categorieId":"<id>","confidence":<0-100>,"reasoning":"<1 phrase>"}
```

**Variables du prompt :**
- `{id}`, `{name}`, `{keywords}` : issus de `GET /read/category`
- `{description}`, `{categoryName}` : 3 à 5 exemples aléatoires de transactions déjà catégorisées (hors `unknown`)
- `{description}` : la description à classifier

### Data Privacy & Security
- **L'IA ne reçoit jamais** : les montants, les dates, l'identité de l'utilisateur, la totalité des transactions
- **Données envoyées à Google** : uniquement la description à classifier + noms de catégories + mots-clés + 3-5 exemples anonymisés
- **Aucune donnée personnelle** : les descriptions bancaires peuvent contenir des informations personnelles (nom de commerçant local) — à documenter dans les limitations
- **La clé API** n'est jamais exposée côté client — tous les appels à Gemini transitent par une route serveur Nuxt (`server/routes/ai/categorize.js`)

### Evaluation Strategy
- **Test initial** : exécuter le flux sur 20 descriptions inconnues variées, mesurer le taux d'acceptation sans correction
- **Seuil de succès** : ≥ 80 % d'acceptation directe
- **Métriques continues** : logger `confidence` retourné par l'IA pour chaque appel, suivre la distribution
- **Ajustement** : si le taux d'acceptation est < 80 %, enrichir les exemples few-shot ou ajuster le prompt

---

## 4. Technical Specifications

### Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│  components/Navigation.vue (sidebar)                        │
│  ┌──────────────────────────────────────┐                   │
│  │  Lien "Classer les inconnus"         │                   │
│  │  (visible si nb unknown > 0)         │                   │
│  └──────────────┬───────────────────────┘                   │
│                 │ navigateTo('/categorize')                  │
└─────────────────┼───────────────────────────────────────────┘
                  ▼
┌─────────────────────────────────────────────────────────────┐
│  pages/categorize.vue                                       │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  Étape 1 : Chargement                                │   │
│  │  - GET /read/transactions (categorieId = unknown)    │   │
│  │  - Extraction des descriptions uniques               │   │
│  │  - GET /read/category (liste des catégories)         │   │
│  └──────────────┬───────────────────────────────────────┘   │
│                 ▼                                            │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  Étape 2 : Boucle par description unique             │   │
│  │  ┌────────────────────────────────────────────────┐  │   │
│  │  │ 2a. POST /ai/categorize                        │  │   │
│  │  │     → Gemini Flash → { categorieId,            │  │   │
│  │  │       confidence, reasoning }                  │  │   │
│  │  └──────────────────┬─────────────────────────────┘  │   │
│  │                     ▼                                │   │
│  │  ┌────────────────────────────────────────────────┐  │   │
│  │  │ 2b. Affichage proposition + select correction   │  │   │
│  │  │     → Humain valide ou corrige                 │  │   │
│  │  └──────────────────┬─────────────────────────────┘  │   │
│  │                     ▼                                │   │
│  │  ┌────────────────────────────────────────────────┐  │   │
│  │  │ 2c. Liste des transactions même description     │  │   │
│  │  │     → Cases à cocher (cochées par défaut)      │  │   │
│  │  │     → Bouton "Appliquer"                       │  │   │
│  │  └──────────────────┬─────────────────────────────┘  │   │
│  │                     ▼                                │   │
│  │  ┌────────────────────────────────────────────────┐  │   │
│  │  │ 2d. PUT /update/transaction (par lot)          │  │   │
│  │  │     → categorieId mis à jour pour les cochées  │  │   │
│  │  └──────────────────┬─────────────────────────────┘  │   │
│  │                     ▼                                │   │
│  │               Prochaine description                  │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  Barre de progression : "Description 3/12"                  │
│  Bouton "Quitter"                                           │
└─────────────────────────────────────────────────────────────┘
```

### Integration Points

#### Nouvelles routes API

| Méthode | Endpoint | Description |
|---------|----------|-------------|
| `POST` | `/ai/categorize` | Appelle Gemini Flash avec description + catégories + exemples, retourne la proposition |

**`POST /ai/categorize` — Request Body :**
```json
{
  "description": "PAIEMENT MAXI DOLLARD 12/05",
  "categories": [
    { "id": "uuid-1", "name": "Épicerie", "keywords": "maxi, super c, iga, metro" },
    { "id": "uuid-2", "name": "Restaurant", "keywords": "restaurant, st-hubert, subway" }
  ],
  "examples": [
    { "description": "SUPER C DOLLARD", "categoryName": "Épicerie" },
    { "description": "ST-HUBERT PIZZA", "categoryName": "Restaurant" }
  ]
}
```

**`POST /ai/categorize` — Response Body (succès) :**
```json
{
  "categorieId": "uuid-1",
  "confidence": 92,
  "reasoning": "MAXI est une chaîne d'épicerie, correspond aux mots-clés de la catégorie Épicerie"
}
```

**`POST /ai/categorize` — Response Body (erreur) :**
```json
{
  "error": "AI_SERVICE_UNAVAILABLE",
  "message": "Gemini API returned an error"
}
```

#### Routes API existantes utilisées

| Méthode | Endpoint | Usage |
|---------|----------|-------|
| `GET` | `/read/category` | Récupérer toutes les catégories pour le select et le prompt |
| `POST` | `/read/transactions` | Récupérer les transactions `unknown` + les exemples few-shot |
| `PUT` | `/update/transaction` | Mettre à jour le `categorieId` des transactions sélectionnées |

#### Fichiers à créer

| Fichier | Rôle |
|---------|------|
| `pages/categorize.vue` | Page dédiée au flux de catégorisation assistée |
| `server/routes/ai/categorize.js` | Route serveur proxy vers Gemini Flash |
| `composables/useAiCategorize.js` | Composable pour la logique du flux (état, boucle, appels API) |

#### Fichiers à modifier

| Fichier | Modification |
|---------|-------------|
| `components/Navigation.vue` | Ajout du lien "Classer les inconnus" dans la sidebar |
| `package.json` | Ajout de `@google/generative-ai` si absent |

### Security & Privacy
- La clé `GOOGLE_API_KEY_CATEGORY` est lue côté serveur uniquement (`process.env.GOOGLE_API_KEY_CATEGORY`)
- La route `/ai/categorize` ne forwarde jamais la clé au client
- Les données envoyées à Google sont limitées au strict nécessaire (pas de montants, pas de dates, pas de PII)
- Timeout de 10 secondes pour éviter les appels bloqués
- Rate limiting : maximum 1 appel à la fois (le flux est synchrone)

---

## 5. Risks & Roadmap

### Phased Rollout

#### MVP (PRD06 v1.0)
- Page `/categorize` avec le flux complet
- Lien "Classer les inconnus" dans la sidebar de navigation
- Route `/ai/categorize` avec Prompt C
- Validation humaine + application en masse
- Barre de progression

#### v1.1 (améliorations futures)
- Cache des résultats IA par description (éviter de ré-appeler l'IA pour une description déjà vue)
- Bouton "Appliquer à toutes les descriptions similaires" (fuzzy matching)
- Historique des catégorisations assistées

#### v2.0 (futur lointain)
- Mode "auto-accept" pour les propositions avec confidence > 95 %
- Enrichissement automatique des keywords basé sur les corrections humaines
- Suggestions de nouveaux keywords pour les catégories existantes

### Technical Risks

| Risque | Probabilité | Impact | Mitigation |
|--------|-------------|--------|------------|
| **Latence API Gemini** : appels > 3s dégradent l'UX | Moyenne | Moyen | Timeout à 5s, indicateur de chargement, fallback manuel |
| **Coût API** : volume d'appels élevé si beaucoup d'inconnues | Faible | Faible | Gemini Flash est économique ; 1 appel par description unique (pas par transaction) |
| **Hallucination IA** : proposition incohérente | Moyenne | Faible | L'humain valide toujours ; confidence affichée ; fallback `unknown` |
| **Clé API absente** : `GOOGLE_API_KEY_CATEGORY` non définie | Faible | Élevé | Détection au démarrage, message d'erreur explicite, le flux fonctionne en mode 100% manuel |
| **Description identique mais contexte différent** : même description pourrait avoir des catégories différentes | Faible | Moyen | L'utilisateur peut décocher les transactions qui ne correspondent pas |
| **Données sensibles dans les descriptions** : envoi à Google | Moyen | Moyen | Documenté ; les descriptions bancaires standard contiennent peu de PII ; l'utilisateur en est conscient |

### Dependencies
- **PRD05** : le matching par mots-clés doit être en place (catégories avec keywords, transactions avec `categorieId`)
- **PRD04** : l'import CSV doit fonctionner (transactions en base avec `categorieId`)
- **Gemini Flash API** : disponibilité du service Google
- **`@google/generative-ai`** : package npm à installer

---

## 6. UI Mockup (Description textuelle)

### Page `/categorize`

```
┌─────────────────────────────────────────────────────────┐
│  ← Retour à l'accueil                                   │
│                                                         │
│  Catégorisation assistée                                │
│  ═══════════════════════════════════════════════════    │
│  Progression : ████████░░░░░░░░ 8/12 descriptions       │
│  Transactions inconnues restantes : 34                  │
│                                                         │
│  ┌─────────────────────────────────────────────────┐   │
│  │  Description à classer                          │   │
│  │  ┌─────────────────────────────────────────────┐│   │
│  │  │  "PAIEMENT MAXI DOLLARD 12/05"              ││   │
│  │  └─────────────────────────────────────────────┘│   │
│  │                                                 │   │
│  │  🤖 Proposition de l'IA                        │   │
│  │  ┌─────────────────────────────────────────────┐│   │
│  │  │  Catégorie : 🟢 Épicerie  (confiance: 92%) ││   │
│  │  │  Raisonnement : "MAXI est une chaîne        ││   │
│  │  │  d'épicerie"                                ││   │
│  │  └─────────────────────────────────────────────┘│   │
│  │                                                 │   │
│  │  Ou choisir une autre catégorie :              │   │
│  │  ┌─────────────────────────────────────────────┐│   │
│  │  │  [Sélectionner une catégorie ▼]            ││   │
│  │  └─────────────────────────────────────────────┘│   │
│  │                                                 │   │
│  │  [ Valider cette catégorie ]                   │   │
│  └─────────────────────────────────────────────────┘   │
│                                                         │
│  ┌─────────────────────────────────────────────────┐   │
│  │  Transactions avec cette description (3)        │   │
│  │  ┌─────────────────────────────────────────────┐│   │
│  │  │ ☑ 12/05/2025  PAIEMENT MAXI...  -82,45 $  ││   │
│  │  │ ☑ 19/05/2025  PAIEMENT MAXI...  -47,20 $  ││   │
│  │  │ ☑ 26/05/2025  PAIEMENT MAXI...  -63,10 $  ││   │
│  │  └─────────────────────────────────────────────┘│   │
│  │                                                 │   │
│  │  [ Appliquer à 3 transactions sélectionnées ]   │   │
│  └─────────────────────────────────────────────────┘   │
│                                                         │
│  [ Quitter ]                                           │
└─────────────────────────────────────────────────────────┘
```

---

## 7. Open Questions & Decisions Log

| # | Question | Décision | Date |
|---|----------|----------|------|
| 1 | Accès IA aux données : JSON complet ou limité ? | Limité : description + catégories + exemples | PRD |
| 2 | Label du bouton | "Classer les inconnus" | PRD |
| 3 | Emplacement + navigation | Lien dans la sidebar (`components/Navigation.vue`), redirige vers `/categorize` | PRD |
| 4 | Prompt IA | Prompt C — Raisonnement structuré avec exemples few-shot | PRD |
| 5 | Modèle LLM | Gemini Flash via `GOOGLE_API_KEY_CATEGORY` | PRD |
| 6 | Timeout appel IA | 10 secondes | PRD |
| 7 | Nombre d'exemples few-shot | 3 à 5 exemples aléatoires | PRD |