# Implementation Plan: Navigation par année et par mois

## Overview
Remplacement du menu de navigation actuel (qui n'affiche que l'année courante codée en dur) par un accordéon PrimeVue listant les années présentes en base de données. Chaque année se déplie pour exposer les mois disponibles, qui pointent vers les vues existantes `/year-<année>/<mois>`.

## Architecture Decisions

- **Endpoint dédié `GET /read/years`** : plutôt que de réutiliser l'endpoint `/read/transactions` existant, un nouvel endpoint spécialisé renvoie uniquement les années et mois distincts. Cela évite de sur-fetch les transactions complètes pour le menu.
- **Requête Prisma `distinct` + regroupement JS** : `prisma.transaction.findMany({ select: { year: true, month: true }, distinct: ['year', 'month'] })` puis regroupement par année côté serveur. Simple, efficace pour le volume attendu.
- **Nouvel état `availableYears` dans le store transactions** : état réactif dédié au menu, séparé de `currentYearTransactions` qui reste pour la page d'accueil. Évite les conflits d'usage.
- **Composant `PanelMenu` PrimeVue** : remplace le `Menu` actuel. Le `PanelMenu` est natif à PrimeVue et gère nativement l'accordéon hiérarchique (années → mois), ce qui évite de composer manuellement un `Accordion` + `Menu`.
- **Réutilisation stricte de `globalMonths()`** : les libellés des mois dans le menu utilisent la même source que le reste de l'application, garantissant la cohérence.

## Task List

### Phase 1: Fondation (Backend)

- [ ] Task 1: Créer l'endpoint `GET /read/years`
- [ ] Task 2: Ajouter la méthode `getAvailableYears()` au store transactions

### Checkpoint: Fondation
- [ ] L'endpoint `/read/years` retourne les données correctes (testable via curl ou navigateur)
- [ ] Le store expose `availableYears` et la méthode `getAvailableYears()`

### Phase 2: Interface (Frontend)

- [ ] Task 3: Refactorer `Navigation.vue` avec l'accordéon PanelMenu
- [ ] Task 4: Gérer les états vides et de chargement dans le menu

### Checkpoint: Interface
- [ ] Le menu affiche les années et mois de la base
- [ ] La navigation vers `/year-<année>/<mois>` fonctionne
- [ ] Les cas "base vide" et "chargement" sont gérés sans erreur

### Phase 3: Polish & Vérification

- [ ] Task 5: Tests manuels et validation des critères d'acceptation

### Checkpoint: Complete
- [ ] Tous les critères d'acceptation du PRD sont satisfaits
- [ ] Le menu est fonctionnel sur toutes les pages
- [ ] Aucune régression sur les fonctionnalités existantes (Accueil, Tout voir, upload CSV)

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Performance sur grand volume de transactions | Low | La requête `distinct` sur colonnes indexées est efficace ; le PRD mentionne ≤300ms pour 10k transactions |
| Incompatibilité PrimeVue PanelMenu avec la version installée | Med | Vérifier la disponibilité du composant dans la version PrimeVue du projet ; fallback sur `Accordion` + `Menu` manuel si nécessaire |
| État réactif fragile (mix `reactive`/`.value`) | Med | Utiliser `ref([])` pour `availableYears` plutôt que `reactive({})`, plus simple et cohérent avec l'usage dans le template |
| Cohérence des libellés de mois | Low | `globalMonths()` est déjà la source unique ; le nouveau code l'utilise exclusivement |

## Open Questions
- Quelle version de PrimeVue est installée ? Le composant `PanelMenu` est-il disponible ? (à vérifier dans `package.json` et `plugins/primevue.js`)