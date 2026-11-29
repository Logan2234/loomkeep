# ADR 0014 — Une table pivot pour les cibles d'œuvre

**Statut :** Acceptée — 29/11/2026. Remplace [ADR 0005](0005-polymorphic-targets.md)
pour les cibles d'œuvre ; les signalements gardent leurs deux colonnes.

## Contexte

Une critique, un commentaire, un élément de liste, une carte de message et un
événement d'activité visent une œuvre par deux colonnes, `targetType` et
`targetId`, sans clé étrangère (ADR 0005). Postgres ne garantit pas que la
cible existe : un `targetId` faux à l'écriture, ou une œuvre supprimée à la
main, laisse une ligne orpheline que rien ne signale (audit d'architecture du
26/11/2026, API-06).

Une clé étrangère nullable par type de cible dans chaque table (un arc
exclusif) demanderait six colonnes et un `CHECK` par table, et une colonne de
plus dans chacune à chaque nouveau domaine.

## Décision

**Une table `WorkTarget` porte l'arc exclusif une seule fois.** Elle a une
colonne nullable et unique par type de `WorkTargetType` (`mediaItemId`,
`seasonId`, `episodeId`, `gameItemId`, `bookItemId`, `musicItemId`), chacune
clé étrangère vers sa table de catalogue, et un
`CHECK (num_nonnulls(...) = 1)`. Les tables qui visent une œuvre ont une seule
colonne, `workTargetId`, clé étrangère vers `WorkTarget`.

- **Une ligne `WorkTarget` se crée à la demande**, comme le catalogue
  ([ADR 0003](0003-on-demand-catalog-cache.md)) : la première critique,
  le premier commentaire ou le premier ajout à une liste d'une œuvre la crée
  (`upsert` sur sa colonne). Une cible inconnue échoue sur la clé étrangère,
  donc à l'écriture. Une ligne que plus rien ne vise reste, sans gêne.
- **Le module `work-targets/`, dans la couche plateforme**
  ([ADR 0010](0010-module-layers.md)), possède la table et résout un couple
  `(targetType, targetId)` en `workTargetId` : les modules communautaires, qui
  sont au-dessous des domaines, l'appellent.
- **Le contrat d'API ne change pas** : il garde `targetType`/`targetId`, et
  les services passent de l'un à l'autre.

| Table                           | `workTargetId` | À la suppression de l'œuvre                                                                   |
| ------------------------------- | -------------- | --------------------------------------------------------------------------------------------- |
| `Review`, `Comment`, `ListItem` | obligatoire    | `Restrict` : du contenu écrit ou rangé par les membres se repointe, ne se perd pas en silence |
| `CommentThreadRead`             | obligatoire    | `Cascade` : un marqueur de lecture n'a pas de sens sans sa discussion                         |
| `MessageEmbed`, `ActivityEvent` | nullable       | `SetNull` : la ligne garde son instantané (titre, image) et survit à l'œuvre                  |

`WorkTarget` suit sa table de catalogue en `Cascade` : supprimer une œuvre
supprime sa ligne pivot, et le `Restrict` des critiques bloque quand même la
suppression tant qu'il en reste.

`Report` et `ModerationDecision` gardent `targetType`/`targetId` : leurs
cibles sont des commentaires, des critiques, des profils, pas des œuvres.

## Migration

Par lots de tables : `Review` et `ListItem`, puis `Comment` et
`CommentThreadRead`, puis `MessageEmbed` et `ActivityEvent`. Chaque migration
crée les lignes `WorkTarget` des cibles déjà visées, remplit `workTargetId`,
pose la clé étrangère puis retire `targetType`/`targetId`, et ses index
passent sur `workTargetId`. Une ligne orpheline ferait échouer la clé
étrangère : la migration supprime celles des tables où `workTargetId` est
obligatoire et met `NULL` dans les autres, après un comptage sur l'instance
hébergée.

## Conséquences

- Postgres garantit qu'une critique, un commentaire ou un élément de liste
  vise une œuvre qui existe ; `polymorphicTargetCleanup()` ne fait plus que
  ce qui relève de l'entrée supprimée, pas de l'intégrité.
- Un nouveau domaine ajoute une colonne à `WorkTarget`, pas une à chaque table
  qui vise une œuvre.
- Lire l'œuvre d'une critique passe par une jointure sur `WorkTarget`.
- Les entrées de bibliothèque (`MediaEntry`, `GameEntry`…) suivent leur œuvre
  en `Cascade`, à l'inverse des critiques : à revoir avec l'ensemble des
  `onDelete` du schéma.
