# ADR 0014 — Une table pivot pour les cibles d'œuvre

**Statut :** Acceptée — 29/11/2026. Remplace [ADR 0005](0005-polymorphic-targets.md)
pour les cibles d'œuvre ; les signalements gardent leurs deux colonnes.

## Contexte

Une critique, un élément de liste, un commentaire, une carte de message et un
événement d'activité visent une œuvre, une saison ou un épisode par deux
colonnes, `targetType` et `targetId`, sans clé étrangère (ADR 0005). Postgres
ne garantit pas que la cible existe : un `targetId` faux à l'écriture, ou une
œuvre supprimée (la purge du cache dans Admin › Cache, une intervention à la
main), laisse une ligne orpheline que rien ne signale (audit d'architecture du
26/11/2026, API-06). La purge vérifiait les critiques, commentaires et
activités qui visaient l'œuvre, mais pas les listes.

Une clé étrangère nullable par type de cible dans chaque table (un arc
exclusif, comme `Loan`) demanderait six colonnes et un `CHECK` par table, et
une colonne de plus dans chacune à chaque nouveau domaine.

## Décision

**Une table `WorkTarget` porte l'arc exclusif une seule fois.** Sa clé est le
couple `(type, targetId)` que les tables qui visent une œuvre portent déjà, et
elle a une colonne par type de `WorkTargetType` (`mediaItemId`, `seasonId`,
`episodeId`, `gameItemId`, `bookItemId`, `musicItemId`), chacune clé étrangère
vers sa table de catalogue. `WorkTarget_columns_check` impose que seule la
colonne du type soit remplie, et qu'elle répète `targetId`. Les tables qui
visent une œuvre gardent `targetType`/`targetId`, qui deviennent une clé
étrangère composite vers `WorkTarget`.

- **Une ligne `WorkTarget` se crée à la demande**, comme le catalogue
  ([ADR 0003](0003-on-demand-catalog-cache.md)) : un trigger
  `BEFORE INSERT` sur chaque table qui y fait référence
  (`work_target_ensure`) l'ajoute s'il n'y en a pas. Aucun chemin d'écriture
  ne peut l'oublier, et une cible qui n'existe pas échoue sur la clé
  étrangère de sa colonne. Une ligne que plus rien ne vise reste, sans gêne.
  Le code n'écrit jamais `WorkTarget`.
- **Le code et le contrat d'API changent peu** : les colonnes, les index et
  les requêtes restent les mêmes. La purge du cache saute les œuvres qui ont
  des critiques, des éléments de liste ou des commentaires, plus celles qui
  n'ont que de l'activité ; une carte de message dont l'œuvre a disparu dit
  `removed` ; lire ou mettre en sourdine la discussion d'une œuvre inconnue
  répond 404.
- **`ActivityEvent` vise une œuvre ou une liste** dans un `targetType` texte
  (`"LIST"` n'est pas un `WorkTargetType`). Le trigger
  `activity_event_targets` remplit `workType` (le type, quand c'en est un
  d'œuvre) ou `listId`, deux colonnes que l'app n'écrit pas
  (`trigger-columns.spec.ts`), et chacune a sa clé étrangère.
- **Les colonnes de `WorkTarget` ne sont pas générées** (`GENERATED ALWAYS`) :
  Prisma lit l'expression comme une valeur par défaut et voudrait la retirer à
  chaque `migrate dev`. Le `CHECK` donne la même garantie.

| Table                           | Vers sa cible                  | À la suppression de l'œuvre                                                                                        |
| ------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `Review`, `ListItem`, `Comment` | obligatoire                    | `Restrict` : du contenu écrit ou rangé par les membres se repointe, il ne se perd pas en silence                   |
| `CommentThreadRead`             | obligatoire                    | `Cascade` : un marqueur de lecture n'a pas de sens sans sa discussion                                              |
| `ActivityEvent`                 | `workType`/`listId`, nullables | `Cascade` : une activité n'a plus de sens sans sa cible ; une liste supprimée emporte aussi la sienne              |
| `MessageEmbed`                  | nullable                       | `SetNull` : la carte garde son instantané (titre, image) et n'est plus cliquable ; un message envoyé ne change pas |

`WorkTarget` suit sa table de catalogue en `Cascade` : supprimer une œuvre
supprime sa ligne pivot, et le `Restrict` des critiques bloque quand même la
suppression tant qu'il en reste.

`Report` et `ModerationDecision` gardent `targetType`/`targetId` sans clé
étrangère : leurs cibles sont des commentaires, des critiques, des profils,
pas des œuvres.

## Migration

Par lots de tables, une migration chacun : `Review` et `ListItem`, puis
`Comment` et `CommentThreadRead`, puis `MessageEmbed` et `ActivityEvent`.
Chaque migration supprime les lignes dont la cible n'existe plus (une ligne
orpheline empêcherait de créer la clé étrangère, et ne s'affiche nulle part ;
une carte de message perd seulement sa cible),
crée les lignes `WorkTarget` des cibles visées, puis pose le trigger et la clé
étrangère. Sur l'instance hébergée, le comptage préalable n'a trouvé aucune
œuvre manquante ; les seuls orphelins étaient 22 activités de listes
supprimées.

## Conséquences

- Postgres garantit qu'une critique ou un élément de liste vise une œuvre qui
  existe, et qu'on ne supprime pas une œuvre qui en a : la purge du cache les
  saute, comme elle saute déjà les œuvres commentées.
- Un nouveau domaine ajoute une valeur à `WorkTargetType`, une colonne et sa
  clé étrangère à `WorkTarget`, et une ligne au `CHECK` : rien dans les tables
  qui visent une œuvre. Une valeur sans colonne fait échouer chaque écriture
  de ce type.
- Les entrées de bibliothèque (`MediaEntry`, `GameEntry`…) suivent leur œuvre
  en `Cascade`, à l'inverse des critiques : à revoir avec l'ensemble des
  `onDelete` du schéma.
