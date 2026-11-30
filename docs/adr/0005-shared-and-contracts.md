# ADR 0005 — `packages/shared` et les contrats d'API

- **Statut :** Acceptée
- **Date :** 30/11/2026, regroupe des décisions du 26 au 29/11/2026 (anciens
  ADR 0007 et 0013)
- **Décideurs :** @Logan2234

## Décision

1. **Le web et la doc lisent `packages/shared` depuis ses sources, l'API
   depuis son `dist/` compilé.**
2. **shared a quatre points d'entrée par nature**, sans racine.
3. **La classe Nest est le contrat d'API** : le web se type depuis l'OpenAPI
   généré, et shared ne déclare plus de DTO.

### 1. Sources pour le web, `dist/` pour l'API

Le `package.json` de shared déclare une condition d'export `source` vers
`src/`, avant `types` et `default` vers `dist/`. Le web (Vite, Vitest,
`svelte-check`, ESLint) et la doc (Astro) la demandent et lisent le
TypeScript directement ; l'API ne la demande pas et lit `dist/`, en
développement comme dans son image. Le paquet reste en CommonJS : le passer
en ESM ne servirait qu'à l'API, au prix d'un suffixe `.js` sur chaque import.

### 2. Quatre points d'entrée

`@loomkeep/shared/contracts` (limites de validation, clés de tri et de
filtre, événements socket.io, formes qu'OpenAPI ne porte pas), `/enums`
(miroirs des enums Prisma), `/rules` (logique exécutée des deux côtés) et
`/catalog` (listes fixes : alertes, codes d'erreur, flags, locales). Chaque
dossier a son `index.ts` ; un nouveau fichier rejoint celui de sa nature.

### 3. Les classes Nest font foi

Une forme de requête ou de réponse est déclarée une fois, dans
`apps/api/src/<module>/dto/`, avec ses validations (class-validator) et sa
JSDoc, que le plugin Swagger reporte dans l'OpenAPI.

- L'API type ses services et mappers avec ces classes (sans méthode, un objet
  littéral les satisfait).
- Le web ne lit que l'OpenAPI généré : `generate:api-types` écrit
  `schema.d.ts`, puis `scripts/generate-contracts.mjs` écrit
  `src/lib/api/generated/contracts.ts`, un alias par schéma (`XResponseDto`
  devient `XDto`, une classe de requête garde son nom). Deux schémas au même
  alias font échouer le script : on renomme, ou on l'inscrit dans `RENAMED`.
- `typedRequest` type aussi le corps depuis le `requestBody` de la route : un
  champ inconnu ou une valeur que la validation refuserait ne compile pas.
- Un champ qu'aucun schéma ne détaille (une réponse WebAuthn) se déclare
  `@ApiProperty({ type: "object", additionalProperties: true })`, et le web le
  passe par `openJson()`.
- `apps/api/src/common/shared-contracts.spec.ts` échoue sur un type `…Dto`
  dans shared, hors cinq formes qu'OpenAPI ne porte pas (un dictionnaire, deux
  génériques, deux unions discriminées). Une union que l'API décrit par
  plusieurs classes (`LoginResponseDto`) est un type de l'API ; un événement
  socket qui transporte un contrat le prend en paramètre
  (`ChatMessageEvent<Message>`).

## Contexte

shared était compilé en CommonJS et tout le monde lisait son `dist/` : un
`dist/` en retard faisait typer contre du code disparu, et le web contournait
le format. Une réponse d'API était déclarée trois fois (interface dans shared,
classe Nest qui l'`implements`, type généré), et `implements` ne vérifie
qu'un sens : la migration vers les classes a révélé des champs que l'OpenAPI
ne décrivait pas. L'autre piste, des schémas zod dans shared, remplaçait
class-validator et ajoutait une dépendance.

## Conséquences

- Un changement dans shared se voit aussitôt dans le web et la doc ; l'API
  demande `pnpm build:package` (automatique sous `pnpm dev`).
- shared active `isolatedModules`, pour qu'un type ré-exporté sans
  `export type` échoue dans son propre `check` et pas seulement dans le web.
- Ajouter un champ, c'est modifier la classe ; le web le reçoit au prochain
  `pnpm generate`, que la CI lance aussi.
