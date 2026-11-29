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

Elle s'est faite par domaine, comme celle de l'ADR 0012 : les jeux d'abord,
puis les autres, en dix PR, de Logan2234/loomkeep#720 à celle du chat. Pour chaque lot, on a reporté la JSDoc des interfaces sur les
classes, retiré les `implements`, supprimé les interfaces de shared, et fait
importer le web depuis les alias générés. Typer l'API et le web par les classes
a fait apparaître des champs que les classes ne déclaraient pas
(`ServiceStatusItemResponseDto.license`, `ReviewTargetSummaryResponseDto.seasonNumber`…),
et donc absents de l'OpenAPI : `implements` ne vérifie pas un champ optionnel.

`apps/api/src/common/shared-contracts.spec.ts` garde le résultat : shared ne
déclare plus de type `…Dto`, sauf les formes qu'OpenAPI ne porte pas, listées
avec leur raison (un dictionnaire, deux génériques, deux unions
discriminées). Une union de réponse que l'API décrit par plusieurs classes
(`LoginResponseDto`, `ImportItemContext`) est un type de l'API, construit à
partir de ces classes. Un événement socket qui transporte un contrat le prend
en paramètre de type (`ChatMessageEvent<Message>`).

## Conséquences

- Ajouter un champ, c'est modifier la classe : l'OpenAPI, puis le web, le
  reçoivent à la génération suivante.
- Le web dépend du document OpenAPI pour se typer : après un changement de
  classe, on lance `pnpm generate` (ou `generate:openapi` puis
  `generate:api-types`), comme la CI le fait déjà.
- Un nouveau contrat ne va jamais dans shared : `shared-contracts.spec.ts`
  échoue sur un type `…Dto` qu'il ne connaît pas.
