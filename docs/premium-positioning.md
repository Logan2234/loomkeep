# Positionnement du premium

Ce qui découle de l'AGPL pour l'offre payante, et que les CGV (LK-D01) doivent
respecter. La décision technique (le dossier `ee/`, la clé de licence) est
l'[ADR 0001](adr/0001-open-core-agpl.md).

## Ce qui se vend

Un **service géré** (hébergement, confort, seuils desserrés, support, accès
anticipé) et, pour l'auto-hébergement, une **licence d'usage** des
fonctionnalités `ee/`. Jamais une exclusivité logicielle : le premium reste
disponible en auto-hébergement, activé par clé.

## Le verrou auto-hébergé est une friction, pas une protection

Un auto-hébergeur qui a le code (`ee/` est dans le dépôt public) peut retirer
un garde ou patcher la vérification de licence : rien ne l'empêche
techniquement pour du code qui tourne chez lui. Ce qui retient :

- **la friction** : maintenir un patch à chaque version, ce que la grande
  majorité ne fera pas ;
- **le droit** : utiliser `ee/` en production sans clé est interdit par
  LICENSE-EE, une contrefaçon et pas seulement une violation des CGV.

Le profil capable de maintenir ce patch n'aurait probablement pas payé. La
seule protection solide reste l'instance hébergée, dont personne ne voit les
serveurs : les CGV ne promettent rien de plus côté auto-hébergement.

## Seuil ou fonctionnalité complète

Face à quelqu'un qui lit le code, un quota (« 3 listes collaboratives en
gratuit ») et une fonctionnalité réservée offrent la même protection,
c'est-à-dire aucune. Le choix se fait au cas par cas, selon le produit ; les
deux styles se mélangent. Les quotas du cœur sont AGPL, donc contournables
légalement.

## Non-rétroactivité

Une version publiée reste disponible et modifiable pour toujours :

- une fonctionnalité sortie en gratuit ne disparaît pas des sources ; seule sa
  disponibilité sur l'instance hébergée peut évoluer, pour les nouveaux usages ;
- un compte hébergé qui dépasse un futur seuil gratuit le garde
  (grandfathering) ;
- déplacer une fonctionnalité publiée vers `ee/` a quand même un effet : pour
  la garder gratuite, il faut maintenir un fork à chaque version.

## Hors de cette page

Le calendrier de lancement du premium et la liste définitive de ses
fonctionnalités. Pistes évoquées : stats avancées, exports, accès anticipé aux
futurs domaines, quotas desserrés.
