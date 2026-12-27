---
name: create-ticket
description: Use this skill whenever Logan asks to add/create a ticket on a specific Quackback board, with or without its roadmap — e.g. "ajoute ce ticket à ce dashboard et n'oublie pas de l'ajouter à la roadmap associée", "create this on the Bugs board", or any phrasing about creating a ticket on a board. Resolves the board name to its ID, creates the post, and says what is left to do by hand for the roadmap.
---

# Quackback: créer un ticket sur un board

Pour un ticket qui existe déjà dans Quackback (lien, titre ou ID), ce skill ne s'applique pas : dis-le et arrête-toi là.

## Étapes

1. Résous le `boardId` du board demandé avec la resource `quackback://boards`. Ne devine jamais un ID.
2. Appelle `create_post({ boardId, title, content })` avec le titre et le contenu du ticket.
3. Confirme à Logan en une phrase : board utilisé et lien du post.
4. S'il a demandé la roadmap : le MCP Quackback liste les roadmaps (`quackback://roadmaps`) mais n'a aucun outil pour y attacher un post. Donne-lui le lien du post et le nom de la roadmap, pour qu'il l'ajoute depuis l'interface. Ne dis jamais que c'est fait.

## Erreurs à éviter

- Si plusieurs boards ou roadmaps ont un nom proche de celui donné, demander clarification plutôt que choisir au hasard. Une roadmap n'est pas forcément 1-pour-1 avec un board.
