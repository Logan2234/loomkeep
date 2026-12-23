# ADR 0004 — La structure de l'API

- **Statut :** Acceptée
- **Date :** décisions du 26 au 28/11/2026
- **Décideurs :** @Logan2234

## Décision

1. **Pas de couche repository** : les services appellent Prisma, et chaque
   table n'est écrite que par son module propriétaire.
2. **Des couches de modules** : un module n'importe que sa couche ou plus bas,
   et prévient plus haut par un événement.
3. **Un adaptateur par domaine** pour les modules qui lisent tous les domaines.
4. **Les écritures de bibliothèque publient des événements**, et les règles
   d'XP et d'activité vivent chez leurs écouteurs.

### 1. Prisma direct, requêtes nommées, propriétaire unique

Prisma est déjà un data mapper typé : le type se déduit du `select`, ce qu'un
`findById()` générique fait perdre, et un `UserRepository` injectable partout
ne couple pas moins que `PrismaService` injectable partout.

- Une forme de requête ou une requête que d'autres modules réutilisent vit
  dans `<module>/<modèle>.queries.ts` chez le propriétaire, écrite
  `satisfies Prisma.…` (`users/user.queries.ts`, `USER_SUMMARY_SELECT`). Une
  requête qu'un seul service utilise reste dans ce service.
- Le propriétaire d'une table est le dossier de `src/` nommé comme son fichier
  de schéma (`games.prisma` → `games/`). Un autre module appelle le
  propriétaire (un service) ou publie un événement. Quand l'écriture doit
  rester dans la transaction de l'appelant, le propriétaire expose un writer
  : une fonction de `<module>/<sujet>.writer.ts` qui prend le client Prisma
  ou la transaction et renvoie l'opération (`users/user.writer.ts`). Les
  lectures restent libres. `src/table-ownership.spec.ts` le vérifie ; seuls
  `auth/` et `account/` coécrivent `User`.

### 2. Couches et événements

| Couche          | Rôle                                        | Exemples                                                 |
| --------------- | ------------------------------------------- | -------------------------------------------------------- |
| infra           | Transport, stockage, configuration          | prisma, config, mail, events (socket.io), jobs, quota    |
| plateforme      | Identité, droits, services transverses      | auth, entitlements, notifications, gamification, reports |
| communauté      | Ce que les membres partagent                | social, reviews, comments, lists, chat                   |
| domaines        | Catalogue et bibliothèque de chaque domaine | media, games, books, music                               |
| transverses     | Ce qui croise les domaines                  | library, links, search, stats, session-timer, creators   |
| fonctionnalités | Ce qui assemble tout                        | account, admin, import, public-api, users, chat-api, ee  |

`src/module-layers.spec.ts` porte la liste. Elle vaut aussi pour les
imports de fichiers : un DTO, une garde, un décorateur, une configuration ou un
service lu par une couche basse descend dans cette couche. Restent lisibles de
partout ce qu'un module publie exprès (`*.events.ts`, `*.writer.ts`,
`*.queries.ts`) et les règles sans état (`*.util.ts`, `work/`). Pour prévenir une couche
supérieure, un module publie un événement : une classe par événement dans
`<module>.events.ts` (nom en constante `NAME`), `@OnEvent` dans un
`*.listener.ts` du module qui réagit, publication par `emitAsync()` attendu
(les écouteurs s'exécutent avant la réponse, leur erreur remonte). Un appel
vers le bas reste un appel direct.

### 3. `DomainAdapter` et `DomainRegistry`

Chaque module de domaine fournit un `DomainAdapter`
(`src/work/domain-adapter.ts`) : compter les entrées, les lister en
`LibraryRow`, donner un titre, produire sa part des exports JSON et CSV,
nommer ses œuvres pour les avis. `DomainRegistry` (`library/`) les rassemble
dans un objet dont le type exige les quatre : un domaine sans adaptateur ne
compile pas. L'adaptateur ne porte que ce qu'au moins deux modules demandent ;
le reste reste dans le module qui l'utilise.

### 4. Événements d'entrée

Une écriture de bibliothèque publie ce qui s'est passé
(`src/work/entry.events.ts`) :

| Événement                     | Publié quand                                      | Qui réagit                                                |
| ----------------------------- | ------------------------------------------------- | --------------------------------------------------------- |
| `EntryAddedEvent`             | une œuvre entre dans la bibliothèque              | gamification : WORK_ADDED, DOMAIN_STARTED                 |
| `EntryStatusChangedEvent`     | à chaque écriture d'une entrée                    | social : jalon de statut, FAVORITED                       |
| `EntryCompletionChangedEvent` | l'entrée atteint ou quitte le statut « fini »     | gamification : XP de complétion, donnée ou reprise        |
| `EntryRemovedEvent`           | l'entrée est supprimée, avec les lignes emportées | gamification : révocation de l'XP de ces lignes           |
| `CycleCompletionChangedEvent` | une lecture ou une partie devient finie, ou plus  | gamification : XP de fin selon la longueur, ou révocation |
| `SagaCompletedEvent`          | une fin complète la saga de l'œuvre               | gamification : SAGA_COMPLETED et ses succès               |

Les séances de lecture et de jeu publient les leurs
(`src/work/session.events.ts` : enregistrée, modifiée, supprimée), dont
gamification tire l'XP du jour et social le post de progression. Le media
publie aussi les siens (`media/media.events.ts` : épisodes, saisons, séries,
revisionnages), dont gamification tire l'XP et social les posts de
progression, et les livres l'objectif de lecture atteint
(`books/book.events.ts`). Le domaine publie le fait (la saga est complète,
l'objectif est atteint) ; gamification décide de ce qu'il paie (la taille de
la saga, un objectif assez grand et posé depuis un mois). Les règles vivent
dans les `*.listener.ts` de gamification et de social. C'est une exception
assumée au point 2 : l'événement descend, pour que la règle s'écrive une
fois au lieu de quatre.

## Contexte

Les services faisaient environ 1 350 appels Prisma, et la même forme « carte
d'utilisateur » était recopiée dans sept modules. Le graphe des modules
n'était acyclique que par discipline : `UsersModule`, importé par treize
modules, importait `chat`, `social` et `reviews`. Les modules transverses
nommaient chacun les quatre tables d'entrées, et l'XP de chaque domaine était
recopiée dans chaque service.

## Conséquences

- Renommer une colonne partagée se fait dans le `*.queries.ts` du
  propriétaire ; une écriture hors propriétaire, un import vers le haut ou un
  domaine sans adaptateur échouent en CI.
- Un événement ne se trouve pas par « aller à la définition » : le nom en
  constante et un `*.events.ts` par module le rendent cherchable.
- Les tests d'un domaine construisent le bus avec les vrais écouteurs
  (`test-utils/entry-event-bus.ts`).
- Les couches basses ne peuvent pas importer `library/` : gamification,
  notifications, chat, comments et social lisent encore les tables
  directement.

## À revoir si

- on veut encadrer aussi les lectures (`User` est lu par 19 modules) : les
  requêtes nommées en seraient le point d'appui.
