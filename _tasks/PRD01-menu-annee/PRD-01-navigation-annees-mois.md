# PRD — Navigation par année et par mois

## 1. Executive Summary

### Problème
Le menu de navigation (`components/Navigation.vue`) n'affiche que **l'année courante** (codée en dur via `new Date().getFullYear()`). L'utilisateur ne peut donc pas consulter les transactions des années antérieures déjà présentes en base de données.

### Solution proposée
Remplacer le menu actuel par un **accordéon** listant uniquement les années présentes en base de données. Chaque année se déplie pour exposer les mois disponibles, qui pointent vers les vues existantes `/year-<année>/<mois>`.

### Critères de succès (KPIs)
- **100 %** des années présentes en base sont affichées dans le menu.
- **100 %** des mois d'une année présents en base sont accessibles depuis l'accordéon de cette année.
- **0** année affichée sans transaction correspondante (aucune année « fantôme »).
- L'utilisateur accède à la vue d'un mois donné en **≤ 2 clics** depuis n'importe quelle page (1 clic pour déplier l'année, 1 clic sur le mois).
- Le temps de chargement du menu reste **≤ 300 ms** sur un jeu de données de 10 000 transactions.

## 2. User Experience & Functionality

### Personas
- **Utilisateur unique / propriétaire des finances** : personne qui suit ses dépenses et revenus personnels sur plusieurs années, et qui souhaite retrouver l'historique d'un mois précis.

### User Stories
- **Story 1** : En tant qu'utilisateur, je veux voir la liste des années pour lesquelles j'ai des transactions, afin de savoir jusqu'où remonte mon historique.
- **Story 2** : En tant qu'utilisateur, je veux déplier une année pour afficher ses mois disponibles, afin de naviguer vers un mois précis.
- **Story 3** : En tant qu'utilisateur, je veux cliquer sur un mois pour ouvrir la page des transactions correspondantes, afin de consulter le détail de ce mois.

### Critères d'acceptation (Acceptance Criteria)

**Story 1 — Affichage des années**
- [ ] Le menu affiche une entrée par année existante en base (colonne `Transaction.year`).
- [ ] Seules les années ayant au moins une transaction sont listées.
- [ ] Les années sont triées par ordre **décroissant** (année la plus récente en premier).
- [ ] Aucune année n'est codée en dur ou déduite de la date système.
- [ ] Si la base est vide, l'accordéon est vide et ne plante pas (état vide sans erreur).

**Story 2 — Dépliage des mois**
- [ ] Chaque année est un panneau d'accordéon repliable/dépliable.
- [ ] Au dépliage, seuls les mois ayant au moins une transaction pour cette année sont listés (`Transaction.month`).
- [ ] Les libellés des mois utilisent les noms français de `globalMonths()` (Janvier → Décembre).
- [ ] Les mois sont triés dans l'ordre calendaire croissant (Janvier → Décembre).
- [ ] L'ouverture d'un panneau ne recharge pas inutilement les données déjà chargées.

**Story 3 — Navigation vers un mois**
- [ ] Chaque mois est un lien `NuxtLink` vers `/year-<année>/<mois>` (route existante `pages/year-[year]/[month].vue`).
- [ ] Le clic sur un mois ouvre la page de détail du mois, qui affiche les transactions correspondantes.
- [ ] Le lien « Accueil » et le bouton « Tout voir » existants restent fonctionnels.

### Non-Goals (hors périmètre)
- Ne pas ajouter de filtre par catégorie dans le menu.
- Ne pas modifier le parsage CSV ni la catégorisation automatique des transactions.
- Ne pas restructurer les pages de détail mensuel (`[month].vue`).
- Ne pas gérer de pagination ou de recherche dans le menu.
- Ne pas supprimer de la notion de « mois affichable » les mois sans transaction (c'est le cœur du besoin, mais on ne recrée pas la logique de tri des transactions).

## 3. AI System Requirements

Aucune composante IA n'est impliquée dans cette fonctionnalité.

## 4. Technical Specifications

### Architecture Overview
1. **Récupération des données** : un endpoint serveur renvoie la liste des années distinctes et, pour chacune, les mois distincts présents en base.
2. **Store** : le store des transactions expose une méthode pour charger ces années/mois, et les stocke dans un état réactif.
3. **Composant** : `Navigation.vue` consomme cet état pour construire l'accordéon PrimeVue et générer les liens.

### Flux de données
```
Base MySQL (transactions.year, transactions.month)
        │  Prisma distinct
        ▼
GET /read/years  ──►  [{ year: 2024, months: [1, 2, 3] }, { year: 2025, months: [...] }]
        │
        ▼
useTransactionsStore.years  (state réactif)
        │
        ▼
Navigation.vue (PanelMenu / Accordion PrimeVue)
        │
        ▼
NuxtLink /year-<year>/<month>  ──► pages/year-[year]/[month].vue
```

### Integration Points
- **API** : nouvel endpoint `GET /read/years` (route Nitro dans `server/routes/read/years.js`).
  - Requête Prisma : `prisma.transaction.findMany({ select: { year: true, month: true }, distinct: ['year', 'month'] })` puis regroupement.
  - Alternative : une requête par année pour les mois distincts (`distinct: ['month']` avec `where: { year }`).
- **Store** (`store/transactions.js`) : nouvelle méthode `getAvailableYears()` qui appelle l'endpoint et remplit un état `availableYears`.
- **Composant** (`components/Navigation.vue`) : remplacer la logique basée sur `currentYear` par un `computed` construit depuis `availableYears`.
- **Base de données** : `prisma/schema.prisma` (pas de changement de schéma requis).

### Sécurité & Privacy
- Aucune donnée personnelle sensible supplémentaire n'est exposée : l'endpoint ne renvoie que des années et des mois (pas de descriptions ni de montants).
- Les données restent locales (MySQL via WampServer) ; aucune autorisation n'est requise pour le périmètre actuel (application mono-utilisateur).
- Valider/nettoyer tout paramètre éventuel (tri, filtres) pour éviter les injections ; ici, aucun paramètre utilisateur n'est transmis.

## 5. Risks & Roadmap

### Rollout phasé
- **MVP (v1.0)** :
  - Endpoint `GET /read/years` renvoyant années + mois distincts.
  - Store : chargement des années disponibles.
  - `Navigation.vue` : accordéon années → mois (libellés français), liens vers `/year-<année>/<mois>`.
- **v1.1** :
  - État de chargement et état vide explicites (spinner, message « Aucune transaction »).
  - Ordre et regroupement affinés selon le retour utilisateur (ex. mois les plus récents en premier).
- **v2.0** (optionnel) :
  - Ouverture automatique de l'année courante / de l'année de la page consultée.
  - Surbrillance du mois actif dans le menu.

### Risques techniques
- **Performance** : sur un grand nombre de transactions, les requêtes « distinct » peuvent être lentes. Contre-mesure : indexer les colonnes `year` et `month`, ou utiliser une agrégation `groupBy`.
- **Cohérence des libellés** : le composant actuel utilise des clés d'objet et `globalMonths()` ; tout écart de format (ex. `Août` vs `Aout`, `Février` vs `Fevrier`) casserait les liens. Contre-mesure : réutiliser strictement `globalMonths()` comme source unique.
- **État réactif** : le store actuel mélange `reactive({})` et affectations `.value` de manière fragile. Contre-mesure : typer/clarifier l'état `availableYears` (tableau réactif) et éviter les mutations `.value` sur des objets déclarés `reactive`.
- **Données vides** : si la table est vide, l'endpoint doit renvoyer `[]` sans erreur.

## Définition de « Done »
- L'endpoint `/read/years` est implémenté et testé sur des données multi-années.
- Le menu affiche exactement les années et mois présents en base, avec libellés français corrects.
- La navigation vers un mois existant fonctionne sans erreur.
- Les cas « base vide » et « année sans mois disponible » sont gérés sans plantage.
- La documentation de ce PRD est à jour.