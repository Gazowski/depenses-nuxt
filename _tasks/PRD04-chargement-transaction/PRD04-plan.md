# Plan d'implémentation : Chargement de transactions par téléversement CSV (PRD04)

## Overview
Remplacement de l'`<input type="file">` brut dans `pages/index.vue` par un bouton « Téléverser » qui ouvre une modal PrimeVue Dialog. Le parsing CSV est fiabilisé avec détection d'en-tête, la catégorisation par mots-clés est retirée au profit d'une règle simple `income`/`unknown`, et le retour utilisateur est enrichi (compteurs ajoutées/ignorées/déjà présentes + Toast).

## Architecture Decisions
- **Extraction dans un composable `useCsvImport`** : la logique de parsing, détection, normalisation et envoi est extraite de `pages/index.vue` dans `composables/useCsvImport.js` pour testabilité et réutilisabilité (anticipation v1.1).
- **Détection par en-tête prioritaire** : on parse d'abord la 1ʳᵉ ligne pour identifier le format (PC Finance ou Manuvie), avec repli sur le nombre de colonnes (6 vs 4). Un format inconnu lève une erreur explicite.
- **Suppression de la catégorisation par mots-clés** : conformément au PRD, seule la règle `amount > 0 → income` / `amount <= 0 → unknown` est conservée. La logique `categoriesWithoutUnknown` + `keywords` est retirée.
- **Suppression des filtres métier obsolètes** : `ignoredTransactionsArray` (`Paiement MBC`) et `isUnique` sont retirés.
- **Génération de `transactionId` déterministe** : conservée et fiabilisée via `slugify(dateSansSlash + amountSansPoint + descriptionNormalisée)`.
- **Retour utilisateur enrichi** : l'API `createMany` retourne `{ count }` (nombre d'insertions). On dérive `déjà présentes = total envoyé - count`. Les lignes invalides sont comptées côté client.

## Task List

### Phase 1 : Extraction et refactoring du parsing CSV
- [ ] Task 1: Créer le composable `useCsvImport` avec la logique de parsing et détection de format
- [ ] Task 2: Implémenter la détection automatique par en-tête + repli colonnes
- [ ] Task 3: Normaliser la génération du `transactionId` et la validation des champs

### Checkpoint: Parsing
- [ ] Le composable parse correctement un CSV PC Finance et un CSV Manuvie
- [ ] La détection par en-tête fonctionne, le repli par colonnes aussi
- [ ] Les formats inconnus sont rejetés avec une erreur explicite

### Phase 2 : UI — Bouton + Modal
- [ ] Task 4: Remplacer l'`<input type="file">` par un bouton « Téléverser » + Dialog PrimeVue
- [ ] Task 5: Intégrer le composable dans le flux UI et gérer le retour utilisateur (compteurs + Toast)

### Checkpoint: UI
- [ ] Le bouton « Téléverser » est visible et ouvre la modal
- [ ] La modal permet de sélectionner un .csv, de valider ou d'annuler
- [ ] Le retour utilisateur affiche ajoutées / ignorées / déjà présentes

### Phase 3 : Nettoyage et conformité PRD
- [ ] Task 6: Supprimer la catégorisation par mots-clés, les filtres obsolètes, et appliquer la règle income/unknown
- [ ] Task 7: Nettoyer `pages/index.vue` (code mort, imports inutilisés) et vérifier l'idempotence

### Checkpoint: Complete
- [ ] Tous les critères d'acceptation du PRD sont satisfaits
- [ ] 0 doublon au réimport
- [ ] 0 transaction sans categorieId valide
- [ ] Prêt pour revue

## Risks and Mitigations
| Risk | Impact | Mitigation |
|------|--------|------------|
| Détection ambiguë (4 ou 6 colonnes sans en-tête) | Medium | Priorité à l'en-tête ; si absent, repli sur nb colonnes ; si toujours ambigu, erreur explicite |
| Inversion MM/DD vs DD/MM | Medium | Validation stricte par regex `^\d{2}/\d{2}/\d{4}$` ; rejet des dates non conformes |
| Précision Float sur les montants | Low | `Math.round(amount * 100) / 100` avant insertion |
| Encoding des accents | Low | Parser en utf-8 avec repli iso-8859-1 |
| Régression sur les vues année/mois | Medium | Ne pas toucher aux stores/vues existants ; seul `pages/index.vue` est modifié |

## Open Questions
- Aucune — le PRD est complet et sans ambiguïté.