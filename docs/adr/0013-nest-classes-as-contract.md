# ADR 0013 — Les classes Nest font foi pour les contrats d'API

**Statut :** Acceptée — 29/11/2026. Complète [ADR 0007](0007-shared-package-source.md).

## Contexte

Une réponse d'API était déclarée trois fois : une interface dans
`@loomkeep/shared/contracts`, une classe Nest `*-response.dto.ts` qui
l'`implements` (pour que `@nestjs/swagger` la décrive), puis le type que
`openapi-typescript` génère pour le web. Le web lisait les deux familles :
`typedRequest` typait les réponses depuis le schéma généré, mais les corps de
requête venaient des interfaces de shared. Ajouter un champ demandait de
toucher deux ou trois fichiers, et `implements` ne vérifie qu'un sens : une
classe peut avoir des champs en plus (audit d'architecture du 26/11/2026,
MON-04).

Deux sources possibles : des schémas zod dans shared, dont on dériverait la
validation, l'OpenAPI et les types ; ou les classes Nest. La première
remplace class-validator et ajoute une dépendance ; la seconde réutilise ce
qui existe.

## Décision

**La classe Nest est le contrat.** Une forme de requête ou de réponse est
déclarée une fois, dans `apps/api/src/<module>/dto/`, avec ses validations
(class-validator) et sa documentation (JSDoc, que le plugin Swagger reporte
dans l'OpenAPI).

- **L'API** type ses services et ses mappers avec ces classes (elles n'ont
  pas de méthode : un objet littéral les satisfait).
- **Le web** ne lit que l'OpenAPI généré. `generate:api-types` écrit
  `schema.d.ts` (openapi-typescript), puis
  `scripts/generate-contracts.mjs` écrit `src/lib/api/generated/contracts.ts`,
  un alias nommé par schéma : `XResponseDto` devient `XDto`
  (`GameEntryResponseDto` → `GameEntryDto`), une classe de requête garde son
  nom. Un écran importe `GameEntryDto` depuis
  `#lib/api/generated/contracts.js`. Deux schémas qui donneraient le même
  nom font échouer le script : on renomme la classe, ou on l'inscrit dans
  sa table `RENAMED`.
- **`typedRequest` type aussi le corps** depuis le `requestBody` de la route :
  un champ que la classe ne connaît pas, ou une valeur que sa validation
  refuserait (`@IsIn`), ne compile plus côté web.
- **`@loomkeep/shared/contracts` garde ce qu'OpenAPI ne décrit pas** : les
  limites de validation et les listes de clés (tri, filtres) que les deux côtés
  lisent, les événements socket.io et les formes génériques
  (`PagedResult<T>`).

Un champ qu'aucun schéma ne détaille (une réponse WebAuthn transmise telle
quelle) se déclare `@ApiProperty({ type: "object", additionalProperties: true })`,
et le web le passe par `openJson()`.

## Migration

Elle se fait par domaine, comme celle de l'ADR 0012 : les jeux d'abord, puis
les autres. Pour un domaine, on reporte la JSDoc des interfaces sur les
classes, on retire les `implements`, on supprime les interfaces de shared, et
le web importe depuis les alias générés. Deux specs suivent l'avancement :

- `apps/api/src/common/shared-dto-ratchet.spec.ts` liste les types `…Dto`
  encore déclarés dans shared. La liste ne peut que raccourcir : un nouveau DTO
  la fait échouer, un DTO supprimé doit en sortir.
- `response-dto-implements.spec.ts` exige l'`implements` tant que shared
  déclare encore l'interface que la classe reflète (`XResponseDto` reflète
  `XDto`). Il disparaît avec le dernier lot.

## Conséquences

- Ajouter un champ, c'est modifier la classe : l'OpenAPI, puis le web, le
  reçoivent à la génération suivante.
- Le web dépend du document OpenAPI pour se typer : après un changement de
  classe, on lance `pnpm generate` (ou `generate:openapi` puis
  `generate:api-types`), comme la CI le fait déjà.
- Une interface de shared qui en référence une autre bloque sa suppression
  (`list.ts` et `chat.ts` citent `ReviewTargetSummaryDto`) : elle reste dans la
  liste du cliquet jusqu'à la migration de son propre fichier.
