# Implementation Plan: Intégration d'une table de relevés bancaires (PRD03)

## Overview
Rapatrier les catégories et transactions d'un dump PostgreSQL (`releves-bancaires.sql`, ~2 868 lignes couvrant 2023-03 → 2025-02) vers la base MySQL/Prisma existante (`nuxt-sd`), sans écraser ni supprimer les données déjà présentes. L'intégration est **additive** et **idempotente** : elle ajoute la catégorie manquante `loan`, réconcilie le slug `unknown`/`unknow`, enrichit `color`/`groupe`/`keywords` des catégories existantes, puis insère uniquement les transactions absentes.

## Architecture Decisions

- **Ajout de `transactionId` au schéma (`String? @unique`)** dès le départ : le PRD recommande ce champ pour une déduplication fiable (recommandation v1.1) ; sans lui, la détection de doublons serait approximative. La colonne est **nullable**, donc les lignes existantes ne sont pas impactées ; l'index `UNIQUE` est réservé aux nouvelles transactions.
- **Script Node.js autonome `prisma/integrate-releves.js`** (hors seed) : la migration est ponctuelle et ne fait pas partie du bootstrap applicatif normal. Il est exécuté manuellement via un script npm dédié (`npm run integrate`).
- **Parsing TSV natif des blocs `COPY`** : aucune dépendance nouvelle. Les 10 lignes `COPY public.category` et ~2 868 lignes `COPY public.transaction` sont extraites, découpées par tabulation, avec normalisation UTF-8 des caractères mal encodés.
- **Upsert des catégories par slug** : `title` (source) devient `Category.id` (cible). `id = 'loan'`, etc. Les champs `color`, `groupe` sont backfillés ; `keywords` est **fusionnée** avec l'existant sans perte.
- **Normalisation `unknown`/`unknow`** : le seed actuel contient le typo `unknow`. On crée `unknown`, on re-pointe les transactions existantes (`updateMany` `categorieId='unknow'` → `'unknown'`), puis on supprime `unknow`.
- **Déduplication par `transactionId`** : on pré-charge les `transactionId` existants en base, puis on ne conserve que les lignes du dump absentes, et on insère via `createMany({ data, skipDuplicates: true })` (même approche que `server/routes/create/transaction.js`).
- **Conversion `numeric(10,2)` → `Float`** : arrondi à 2 décimales (`Math.round(amount * 100) / 100`) pour éviter les artefacts binaires sur les centimes.
- **Mapping documenté** : la section 4.2 du PRD est la référence de mapping source → cible ; ce plan la reprend et la complète (Story 1 du PRD).

## Task List

### Phase 1: Fondation (schéma)
- [ ] Task 1: Ajouter la colonne `transactionId` (nullable, unique) au modèle `Transaction` + migration Prisma

### Checkpoint: Fondation
- [ ] Migration appliquée, client Prisma régénéré, `npm run dev` démarre sans erreur

### Phase 2: Intégration des catégories
- [ ] Task 2: Créer le parser du dump PostgreSQL (blocs `COPY`)
- [ ] Task 3: Synchroniser les catégories (upsert + backfill + normalisation `unknown`/`unknow`)

### Checkpoint: Catégories
- [ ] 10 catégories présentes en base, `loan` visible, slug `unknown` normalisé, `color`/`groupe`/`keywords` enrichis

### Phase 3: Intégration des transactions
- [ ] Task 4: Importer les transactions manquantes (résolution catégorie + dédup + insert)
- [ ] Task 5: Orchestrer la commande d'intégration + journalisation

### Checkpoint: Transactions
- [ ] Import idempotent (rejeu = 0 insertion), 0 FK invalide, script npm `integrate` opérationnel, exécution ≤ 30 s

### Phase 4: Seed & validation
- [ ] Task 6: Mettre à jour le seed (`prisma/seed.js`) pour les installations neuves
- [ ] Task 7: Valider les KPIs et exécuter les tests de non-régression (année/mois + Overview)

### Checkpoint: Complete
- [ ] 100 % des KPIs du PRD satisfaits, vues année/mois et Overview fonctionnelles sans erreur
- [ ] Prêt pour revue

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Déduplication sans clé naturelle | High | Ajout de `transactionId String? @unique` avant l'import (Task 1) |
| Typo `unknow` dans le seed | Med | Normalisation vers `unknown` + re-pointage des transactions existantes (Task 3) |
| Précision `Float` vs `numeric(10,2)` | Med | Arrondi à 2 décimales au parse (`Math.round(x * 100) / 100`) |
| FK non résolue (`categoryId` null ou inconnu) | High | Échec explicite (exit ≠ 0) si une transaction n'a pas de slug résolu |
| Caractères mal encodés (mojibake) | Low | Normalisation UTF-8 lors du parse des blocs `COPY` |
| `createdAt`/`updatedAt` au format `YYYY-MM-DD HH:mm:ss.SSS` | Low | Conversion explicite en objet `Date` avant `createMany` |
| Volume (~2 868 lignes) | Low | `createMany` par lots si nécessaire (trivial pour MySQL) |

## Open Questions
- La base cible contient-elle déjà des transactions dupliquées (mêmes `transactionId`) insérées lors d'une migration antérieure ? À vérifier au moment de l'exécution (Task 7).
- Faut-il exécuter l'intégration sur la base de dev (`.env`) et/ou prod (`.env.prod`) ? Le script lit `DATABASE_URL` ; l'exécution est décidée au moment du run.