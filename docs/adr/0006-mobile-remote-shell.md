# ADR 0006 — L'app Android est une coque qui charge l'instance

- **Statut :** Acceptée
- **Date :** décision antérieure, écrite le 26/11/2026 (ancien ADR 0009)
- **Décideurs :** @Logan2234

## Décision

**Coque distante** : l'APK Capacitor affiche le `/app` de l'instance choisie
(loomkeep.app par défaut, une autre à l'exécution) au lieu d'embarquer le
web. Le détail vit dans `docs/mobile-app-plan.md`.

## Contexte

Capacitor permet d'embarquer le front dans l'APK ou d'afficher une URL
distante.

## Conséquences

- Web et API restent synchrones : une PR web arrive sur les téléphones au
  déploiement, seul un changement dans `apps/mobile` demande un nouvel APK, et
  l'API interne ne se fige pas à la version d'un APK.
- Les cookies d'authentification (`SameSite=Strict`) restent ceux du site :
  pas de second transport d'authentification, qu'un web servi depuis
  `https://localhost` aurait imposé.
- Un APK installé peut avoir des versions de retard : le web n'appelle un
  plugin natif qu'après `Capacitor.isPluginAvailable()`, et ne l'importe que
  depuis `apps/web/src/lib/native/` (ESLint). Un plugin s'ajoute à la même
  version dans `apps/web` et `apps/mobile`.
- Sans réseau, l'app montre une page hors ligne.
