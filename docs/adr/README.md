# Décisions d'architecture

Une décision structurante, son contexte et ce qu'elle implique, en une page.
Un ADR se remplace par un nouveau, qui dit lequel il remplace ; il ne se
réécrit pas.

| ADR                                          | Décision                                                                   |
| -------------------------------------------- | -------------------------------------------------------------------------- |
| [0001](0001-open-core-agpl.md)               | Open-core sous AGPL, premium dans `ee/`                                    |
| [0002](0002-one-api-process.md)              | Un seul processus API par instance                                         |
| [0003](0003-on-demand-catalog-cache.md)      | Les catalogues en cache à la demande, pas en miroir                        |
| [0004](0004-one-table-set-per-domain.md)     | Un jeu de tables par domaine                                               |
| [0005](0005-polymorphic-targets.md)          | Cibles polymorphes sans clé étrangère (remplacée par 0014 pour les œuvres) |
| [0006](0006-progress-counters-by-trigger.md) | Les compteurs de progression tenus par des triggers                        |
| [0007](0007-shared-package-source.md)        | `packages/shared` lu depuis ses sources par le web, compilé pour l'API     |
| [0008](0008-no-repository-layer.md)          | Pas de couche repository, des requêtes nommées chez le propriétaire        |
| [0009](0009-capacitor-remote-shell.md)       | L'app Android est une coque qui charge l'instance                          |
| [0010](0010-module-layers.md)                | Des couches de modules, et des événements pour remonter                    |
| [0011](0011-domain-adapter.md)               | Un adaptateur par domaine pour les modules qui les lisent tous             |
| [0012](0012-entry-events.md)                 | Les effets de bord des bibliothèques passent par des événements            |
| [0013](0013-nest-classes-as-contract.md)     | Les classes Nest font foi pour les contrats d'API                          |
| [0014](0014-work-target-hub.md)              | Une table pivot pour les cibles d'œuvre                                    |
