# ADR 0003 — Le modèle de données

- **Statut :** Acceptée
- **Date :** 30/11/2026, regroupe des décisions prises entre l'origine du
  projet et le 29/11/2026 (anciens ADR 0003, 0004, 0005, 0006 et 0014)
- **Décideurs :** @Logan2234

## Décision

1. **Les catalogues sont un cache à la demande, pas un miroir.**
2. **Chaque domaine a ses tables.**
3. **Les compteurs de progression sont tenus par des triggers Postgres.**
4. **Ce qui vise une œuvre passe par la table pivot `WorkTarget`**, avec une
   vraie clé étrangère.

### 1. Cache à la demande

La recherche interroge le fournisseur en direct : TMDB (et AniList pour
l'anime), IGDB, Open Library, MusicBrainz. Une ligne
`MediaItem`/`GameItem`/`BookItem`/`MusicItem` n'est créée que quand un
utilisateur suit l'œuvre, par le `upsertFromSource()` du domaine. Elle se
rafraîchit ensuite : TTL de 24 h (7 jours pour une série terminée), et un job
`refreshStale` toutes les 6 h dans chacun des quatre domaines (la musique
depuis novembre 2026 : sans lui, une correction de MusicBrainz n'atteignait
jamais un album déjà suivi).

- Une instance reste petite et respecte les conditions des fournisseurs (pas
  de copie intégrale). Une œuvre suivie reste affichable quand le fournisseur
  est en panne ; la recherche, elle, en dépend.
- Un rafraîchissement ne supprime jamais de saison ni d'épisode : les
  `EpisodeWatch` gardent leur cible.
- `QuotaTrackerService` compte chaque appel, et Admin alerte à l'approche
  d'une limite quotidienne.

### 2. Des tables par domaine

`MediaItem`/`MediaEntry`, `GameItem`/`GameEntry`, `BookItem`/`BookEntry`,
`MusicItem`/`MusicEntry`, chacune avec ses statuts, ses champs et ses tables
filles (saisons et épisodes, sessions et parties, lectures…), plutôt qu'une
table `Item` et une table `Entry` polymorphes avec des champs optionnels.

- Chaque table garde des contraintes réelles : `NOT NULL`, enums de statut
  propres, clés étrangères vers ses filles.
- Ce que les domaines partagent s'écrit une fois dans `apps/api/src/work/`, et
  `work/domain-parity.spec.ts` vérifie chaque comportement que les quatre
  doivent avoir. Les modules qui lisent tous les domaines passent par leurs
  adaptateurs ([ADR 0004](0004-api-structure.md)).

### 3. Compteurs par trigger

`MediaEntry.watchedEpisodes` (épisodes réguliers distincts vus),
`MediaEntry.lastWatchedAt` et `MediaItem.episodeCount` sont recalculés par
des triggers `FOR EACH STATEMENT`, dans la transaction de l'écriture
(migration `20261019160000_materialized_library_progress`). Avant, chaque page
de la bibliothèque agrégeait `Season × Episode × EpisodeWatch`.

- Aucun chemin d'écriture ne peut les oublier : imports en `createMany`,
  `deleteMany`, suppressions en cascade, épisodes ajoutés par le catalogue.
- Le trigger recompte depuis les lignes : deux écritures simultanées ne se
  marchent pas dessus.
- L'app ne les écrit jamais (`src/prisma/trigger-columns.spec.ts`, et un
  commentaire `///` sur chaque champ du schéma).

### 4. `WorkTarget` pour les cibles d'œuvre

Une critique, un élément de liste, un commentaire, un marqueur de lecture, une
carte de message et un événement d'activité visent une œuvre, une saison ou
un épisode par `targetType`/`targetId`. Ces deux colonnes deviennent une clé
étrangère composite vers `WorkTarget`, dont la clé est ce même couple et qui a
une colonne par type (`mediaItemId`, `seasonId`, `episodeId`, `gameItemId`,
`bookItemId`, `musicItemId`), chacune clé étrangère vers son catalogue.
`WorkTarget_columns_check` impose que seule la colonne du type soit remplie et
qu'elle répète `targetId`.

- Un trigger `BEFORE INSERT` (`work_target_ensure`) ajoute la ligne pivot à la
  première référence : aucun chemin d'écriture ne peut l'oublier, et une cible
  qui n'existe pas échoue sur la clé étrangère. L'app n'écrit jamais
  `WorkTarget`.
- `ActivityEvent` vise une œuvre ou une liste dans un `targetType` texte : le
  trigger `activity_event_targets` remplit `workType` ou `listId`, chacun avec
  sa clé étrangère.
- Les colonnes de `WorkTarget` ne sont pas `GENERATED` : Prisma lirait
  l'expression comme une valeur par défaut et voudrait la retirer à chaque
  `migrate dev`. Le `CHECK` donne la même garantie.
- Un nouveau domaine ajoute une colonne et sa clé étrangère à `WorkTarget` et
  une ligne au `CHECK`, rien dans les tables qui visent une œuvre.

| Table                           | À la suppression de l'œuvre                                                     |
| ------------------------------- | ------------------------------------------------------------------------------- |
| `Review`, `ListItem`, `Comment` | `Restrict` : le contenu des membres se repointe, il ne se perd pas en silence   |
| `CommentThreadRead`             | `Cascade` : un marqueur de lecture n'a pas de sens sans sa discussion           |
| `ActivityEvent`                 | `Cascade`, comme à la suppression de sa liste                                   |
| `MessageEmbed`                  | `SetNull` : la carte garde son instantané, sans lien ; un message ne change pas |

`WorkTarget` suit son catalogue en `Cascade`, et le `Restrict` des critiques
bloque quand même la suppression. La purge du cache (Admin › Cache) saute les
œuvres qui ont des critiques, des éléments de liste ou des commentaires.

`Report` et `ModerationDecision` gardent `targetType`/`targetId` **sans** clé
étrangère : leurs cibles sont des commentaires, des critiques, des profils.
Postgres ne garantit donc pas qu'elles existent ; supprimer ce qu'ils visent
doit les traiter.

## Contexte

Avant `WorkTarget` (audit d'architecture du 26/11/2026, API-06), ces tables
n'avaient aucune clé étrangère : un `targetId` faux ou une œuvre purgée
laissait des orphelins que rien ne signalait. La purge du cache ne vérifiait
pas les listes, et une liste supprimée laissait son activité dans les fils
(22 événements sur l'instance hébergée). Une clé étrangère par type dans
chaque table aurait coûté six colonnes et un `CHECK` par table, plus une
colonne dans chacune par nouveau domaine.

## À revoir si

- les signalements doivent survivre à leur cible ou y être liés : ils
  justifieraient leur propre table pivot ;
- l'audit des règles de suppression change le sort des entrées de
  bibliothèque, qui suivent leur œuvre en `Cascade` à l'inverse des critiques.
