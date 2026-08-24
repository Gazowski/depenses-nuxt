# Implementation Plan: PRD06 — Catégorisation assistée par IA

## Overview
Implémentation d'un flux de catégorisation assistée par Gemini Flash pour les transactions `unknown`. L'utilisateur accède à une page dédiée `/categorize` via un lien dans la sidebar, l'IA propose une catégorie pour chaque description inconnue unique, l'humain valide/corrige, puis applique en masse à toutes les transactions partageant cette description.

## Architecture Decisions
- **Route serveur proxy** : tous les appels à Gemini Flash transitent par `server/routes/ai/categorize.js` pour ne jamais exposer la clé API côté client
- **Prompt C retenu** : raisonnement structuré avec 3-5 exemples few-shot
- **Données limitées** : l'IA reçoit uniquement description + catégories + exemples (pas de montants, dates, ou données personnelles)
- **Lien dans la sidebar** : `components/Navigation.vue` plutôt que `pages/index.vue`
- **Mise à jour transaction par transaction** : la route `PUT /update/transaction` existante ne supporte pas le batch — on boucle côté client avec `Promise.all`
- **Composable dédié** : `useAiCategorize.js` encapsule toute la logique du flux (état, boucle, appels API)

## Task List

### Phase 1: Fondation — Route IA et dépendances
- [ ] Task 1: Installer `@google/generative-ai` et créer la route `POST /ai/categorize`
- [ ] Task 2: Créer le composable `useAiCategorize.js`

### Checkpoint: Fondation
- [ ] La route `/ai/categorize` fonctionne et retourne une proposition valide
- [ ] Le composable expose les méthodes nécessaires au flux

### Phase 2: UI — Page de catégorisation
- [ ] Task 3: Créer la page `pages/categorize.vue` avec le flux complet
- [ ] Task 4: Ajouter le lien "Classer les inconnus" dans `components/Navigation.vue`

### Checkpoint: Core Features
- [ ] Le flux complet fonctionne : navigation → proposition IA → validation → application en masse
- [ ] La barre de progression s'affiche correctement
- [ ] Le bouton "Quitter" interrompt le flux proprement

### Phase 3: Polish
- [ ] Task 5: Gestion des erreurs et états vides
- [ ] Task 6: Tests manuels et validation

### Checkpoint: Complete
- [ ] Tous les critères d'acceptation du PRD06 sont satisfaits
- [ ] 0 transaction modifiée sans consentement
- [ ] Prêt pour revue

## Risks and Mitigations
| Risk | Impact | Mitigation |
|------|--------|------------|
| Clé API absente ou invalide | Élevé | Détection dans la route, message d'erreur explicite, fallback manuel |
| Timeout Gemini > 5s | Moyen | Timeout configuré, indicateur de chargement, fallback `unknown` |
| Réponse IA non parsable (pas du JSON) | Moyen | Try/catch avec fallback `unknown` |
| Route `PUT /update/transaction` ne supporte qu'une transaction à la fois | Faible | `Promise.all` sur les transactions cochées |

## Open Questions
- Aucune — toutes les décisions ont été prises dans le PRD06