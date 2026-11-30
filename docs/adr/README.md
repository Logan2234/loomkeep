# Décisions d'architecture

Une décision structurante, son contexte et ce qu'elle implique. Chaque ADR
commence par sa décision ; un changement de décision met l'ADR à jour et le
dit dans sa date, l'historique reste dans git.

| ADR                                  | Décision                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------- |
| [0001](0001-open-core-agpl.md)       | Open-core sous AGPL, premium dans `ee/` avec une clé de licence                       |
| [0002](0002-one-api-process.md)      | Un seul processus API par instance                                                    |
| [0003](0003-data-model.md)           | Le modèle de données : cache à la demande, tables par domaine, triggers, `WorkTarget` |
| [0004](0004-api-structure.md)        | La structure de l'API : Prisma direct, couches, adaptateurs, événements d'entrée      |
| [0005](0005-shared-and-contracts.md) | `packages/shared` et les contrats d'API (classes Nest)                                |
| [0006](0006-mobile-remote-shell.md)  | L'app Android est une coque qui charge l'instance                                     |

## Anciens numéros

Les quatorze ADR d'origine ont été regroupés le 30/11/2026. Un ancien numéro
cité dans un commit, une PR ou une migration se lit ainsi :

| Ancien                 | Sujet                                        | Aujourd'hui |
| ---------------------- | -------------------------------------------- | ----------- |
| 0003, 0004, 0006       | Cache, tables par domaine, triggers          | 0003        |
| 0005, 0014             | Cibles polymorphes, `WorkTarget`             | 0003        |
| 0008, 0010, 0011, 0012 | Repository, couches, adaptateurs, événements | 0004        |
| 0007, 0013             | shared, classes Nest                         | 0005        |
| 0009                   | Coque Capacitor                              | 0006        |
