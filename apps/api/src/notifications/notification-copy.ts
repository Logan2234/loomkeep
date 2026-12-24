import { type CopyLocale, resolveCopyLocale } from "../common/copy-locale.util";

/**
 * User-facing copy the API has to render itself, in the recipient's language.
 *
 * Notification titles and bodies are **persisted** at creation time, so they
 * cannot be translated on read the way an `ErrorCode` is: the language is
 * decided once, from the recipient's stored locale. Accepted consequence — a
 * notification written before someone switches language stays in the old one.
 *
 * Only copy with a recipient belongs here. Operator surfaces (cron run
 * summaries, security-event details) have no one to resolve a locale from.
 */
const COPY = {
  fr: {
    adminTestPush:
      "Ceci est une notification de test envoyée depuis le panel admin.",
    adminBroadcastPush:
      "Message envoyé à tous les comptes depuis le panel admin.",
    reportResolution: {
      title: "Ton signalement a été traité",
      resolved: "Une mesure a été prise suite à ton signalement.",
      dismissed: "Nous n'avons pas donné suite à ton signalement.",
    },
    follow: {
      followed: "te suit",
      requested: "souhaite te suivre",
      accepted: "a accepté ta demande",
    },
    /** The push for a new message: its content stays off the lock screen. */
    chatMessage: "t'a envoyé un message",
    pushActions: {
      reply: "Répondre",
      replyHint: "Ta réponse",
      markRead: "Marquer comme lu",
      accept: "Accepter",
      reject: "Refuser",
      followBack: "Suivre en retour",
      planMedia: "Ajouter à « À voir »",
      planGame: "Ajouter à « À jouer »",
    },
    commentReactions: {
      title: "Ton commentaire fait réagir",
      body: (count: number) => `${count} réactions`,
    },
    listEditorAdded: (listTitle: string) =>
      `t'a ajouté comme éditeur sur « ${listTitle} »`,
    listItemAdded: (itemTitle: string | null, listTitle: string) =>
      itemTitle
        ? `a ajouté « ${itemTitle} » à « ${listTitle} »`
        : `a ajouté un élément à « ${listTitle} »`,
    moderation: {
      commentRemoved: "Un de tes commentaires a été retiré",
      messageRemoved: "Un de tes messages a été retiré",
      reviewRemoved: "Une de tes critiques a été retirée",
      listRemoved: "Une de tes listes a été supprimée",
      listEdited: "Une de tes listes a été modifiée",
      profileEdited: "Ton profil a été modifié par la modération",
      suspended: "Ton compte a été désactivé",
      other: "Une mesure a été prise sur ton compte",
    },
    /** Default name for a security key enrolled without one. */
    securityKey: "Clé de sécurité",
    releaseDigestPush: (period: DigestPeriod, titles: string[]) =>
      `${titles.length === 1 ? "Nouvelle sortie" : `${titles.length} nouvelles sorties`} ${period === "daily" ? "aujourd'hui" : "ces 7 derniers jours"} : ${[...new Set(titles)].slice(0, 3).join(", ")}.`,
    movieRelease: (type: "cinema" | "digital", region: string) =>
      `${type === "cinema" ? "Sortie au cinéma" : "Sortie numérique"} · ${region}`,
    gameRelease: (thisMonth: boolean) =>
      thisMonth ? "Sortie prévue ce mois-ci" : "Sortie du jeu",
    albumRelease: (artist: string, thisMonth: boolean) =>
      thisMonth
        ? `${artist} · sortie prévue ce mois-ci`
        : `Nouvelle sortie de ${artist}`,
    podcastEpisodes: (count: number) => `${count} nouveaux épisodes`,
    seasonFinaleDigestPush: (
      period: DigestPeriod,
      show: string,
      episodeCount: number,
    ) => {
      const when = period === "daily" ? "aujourd'hui" : "ces 7 derniers jours";
      return episodeCount === 1
        ? `Le final de saison de ${show} est sorti ${when}.`
        : `${episodeCount} épisodes sortis ${when}, dont le final de saison de ${show}.`;
    },
    episodeDigestPush: (period: DigestPeriod, titles: string[]) => {
      const when = period === "daily" ? "aujourd'hui" : "ces 7 derniers jours";
      const shows = [...new Set(titles)];
      const [a, b] = shows;
      if (shows.length === 1)
        return titles.length === 1
          ? [
              `Nouvel épisode de ${a}, sorti ${when}.`,
              `${a} est de retour : un épisode est sorti ${when}.`,
            ]
          : [`${titles.length} nouveaux épisodes de ${a}, sortis ${when}.`];
      if (shows.length === 2)
        return [
          `Nouveaux épisodes ${when} : ${a} et ${b}.`,
          `Double sortie ${when} : ${a} et ${b}.`,
        ];
      const others = shows.length - 2;
      return [
        `${titles.length} épisodes sont sortis ${when}.`,
        `Nouveaux épisodes ${when} : ${a}, ${b} et ${others === 1 ? "une autre série" : `${others} autres séries`}.`,
      ];
    },
    pushTitle: {
      commentReply: (actor: string) => `${actor} t'a répondu`,
      commentMention: (actor: string) => `${actor} t'a mentionné`,
    },
    commentSpoiler: "Contient un spoiler",
    listItemsAdded: (count: number, listTitle: string) =>
      `a ajouté ${count} titres à « ${listTitle} »`,
    activityReaction: {
      body: (emote: string, title: string) =>
        `a réagi ${emote} à ton activité sur « ${title} »`,
      grouped: (total: number, title: string) =>
        `${total} réactions à ton activité sur « ${title} »`,
    },
    invitationAccepted: "a rejoint Loomkeep grâce à ton invitation",
    reviewVotes: {
      title: "Ta critique est appréciée",
      body: (count: number) => `${count} votes positifs`,
    },
    importFinished: {
      title: (source: string) => `Import ${source} terminé`,
      failedTitle: (source: string) => `Import ${source} interrompu`,
      body: "Le résultat t'attend dans tes réglages.",
      failedBody:
        "Il n'a pas pu aller au bout. Les détails sont dans tes réglages.",
    },
    sagaSequel: (saga: string) => `Nouvelle suite annoncée · ${saga}`,
    pausedReminderPush: (
      title: string,
      releasedSince: number,
      others: number,
    ) =>
      `« ${title} » t'attend${
        releasedSince === 0
          ? ""
          : releasedSince === 1
            ? ", et un épisode est sorti depuis"
            : `, et ${releasedSince} épisodes sont sortis depuis`
      }.${
        others === 0
          ? ""
          : others === 1
            ? " Une autre œuvre est en pause."
            : ` ${others} autres œuvres sont en pause.`
      }`,
    adminAlerts: {
      reportsPending: (count: number) => ({
        title: "Signalements en attente",
        body:
          count === 1
            ? "1 signalement attend une décision."
            : `${count} signalements attendent une décision.`,
      }),
      jobFailed: (job: string) => ({
        title: "Tâche planifiée en échec",
        body: `« ${job} » a échoué.`,
      }),
      jobRecovered: (job: string) => ({
        title: "Tâche planifiée rétablie",
        body: `« ${job} » fonctionne de nouveau.`,
      }),
      importFailed: (source: string) => ({
        title: "Import en échec",
        body: `Un import ${source} a échoué.`,
      }),
      mailFailed: () => ({
        title: "E-mails en échec",
        body: "Le serveur d'e-mail n'a pas pu envoyer un message malgré les nouvelles tentatives.",
      }),
      quota: (provider: string, percent: number) => ({
        title: "Quota d'un catalogue",
        body: `${provider} a atteint ${percent} % de son quota du jour.`,
      }),
      newUser: (name: string) => ({
        title: "Nouvelle inscription",
        body: `${name} vient de créer un compte.`,
      }),
      updateAvailable: (version: string) => ({
        title: "Mise à jour disponible",
        body: `Loomkeep ${version} est disponible pour ton instance.`,
      }),
    },
    apiKeys: {
      reviewTitle: "Vérifie tes clés API",
      reviewBody: (count: number) =>
        count === 1
          ? "Ton mot de passe a changé, mais ta clé API reste valable."
          : `Ton mot de passe a changé, mais tes ${count} clés API restent valables.`,
      expiringTitle: "Clé API bientôt expirée",
      expiringBody: (name: string) =>
        `Ta clé « ${name} » expire dans moins d'une semaine.`,
      leakedTitle: "Clé API révoquée",
      leakedBody: (name: string) =>
        `Ta clé « ${name} » a été trouvée en public sur GitHub. Elle ne fonctionne plus : crée-en une nouvelle.`,
    },
  },
  en: {
    adminTestPush: "This is a test notification sent from the admin panel.",
    adminBroadcastPush: "Message sent to all accounts from the admin panel.",
    reportResolution: {
      title: "Your report has been reviewed",
      resolved: "Action has been taken following your report.",
      dismissed: "We did not take further action on your report.",
    },
    follow: {
      followed: "follows you",
      requested: "wants to follow you",
      accepted: "accepted your request",
    },
    chatMessage: "sent you a message",
    pushActions: {
      reply: "Reply",
      replyHint: "Your reply",
      markRead: "Mark as read",
      accept: "Accept",
      reject: "Decline",
      followBack: "Follow back",
      planMedia: "Add to “To watch”",
      planGame: "Add to “To play”",
    },
    commentReactions: {
      title: "Your comment is getting reactions",
      body: (count: number) => `${count} reactions`,
    },
    listEditorAdded: (listTitle: string) =>
      `added you as an editor on “${listTitle}”`,
    listItemAdded: (itemTitle: string | null, listTitle: string) =>
      itemTitle
        ? `added “${itemTitle}” to “${listTitle}”`
        : `added an item to “${listTitle}”`,
    moderation: {
      commentRemoved: "One of your comments was removed",
      messageRemoved: "One of your messages was removed",
      reviewRemoved: "One of your reviews was removed",
      listRemoved: "One of your lists was deleted",
      listEdited: "One of your lists was edited",
      profileEdited: "Your profile was edited by moderation",
      suspended: "Your account was suspended",
      other: "Action has been taken on your account",
    },
    securityKey: "Security key",
    releaseDigestPush: (period: DigestPeriod, titles: string[]) =>
      `${titles.length === 1 ? "New release" : `${titles.length} new releases`} ${period === "daily" ? "today" : "in the last 7 days"}: ${[...new Set(titles)].slice(0, 3).join(", ")}.`,
    movieRelease: (type: "cinema" | "digital", region: string) =>
      `${type === "cinema" ? "Cinema release" : "Digital release"} · ${region}`,
    gameRelease: (thisMonth: boolean) =>
      thisMonth ? "Due out this month" : "Game release",
    albumRelease: (artist: string, thisMonth: boolean) =>
      thisMonth ? `${artist} · due out this month` : `New release by ${artist}`,
    podcastEpisodes: (count: number) => `${count} new episodes`,
    seasonFinaleDigestPush: (
      period: DigestPeriod,
      show: string,
      episodeCount: number,
    ) => {
      const when = period === "daily" ? "today" : "in the last 7 days";
      return episodeCount === 1
        ? `The season finale of ${show} came out ${when}.`
        : `${episodeCount} episodes came out ${when}, including the season finale of ${show}.`;
    },
    episodeDigestPush: (period: DigestPeriod, titles: string[]) => {
      const when = period === "daily" ? "today" : "in the last 7 days";
      const shows = [...new Set(titles)];
      const [a, b] = shows;
      if (shows.length === 1)
        return titles.length === 1
          ? [
              `New episode of ${a}, out ${when}.`,
              `${a} is back: a new episode came out ${when}.`,
            ]
          : [`${titles.length} new episodes of ${a}, out ${when}.`];
      if (shows.length === 2)
        return [
          `New episodes ${when}: ${a} and ${b}.`,
          `Double release ${when}: ${a} and ${b}.`,
        ];
      const others = shows.length - 2;
      return [
        `${titles.length} episodes came out ${when}.`,
        `New episodes ${when}: ${a}, ${b} and ${others === 1 ? "one other show" : `${others} other shows`}.`,
      ];
    },
    pushTitle: {
      commentReply: (actor: string) => `${actor} replied to you`,
      commentMention: (actor: string) => `${actor} mentioned you`,
    },
    commentSpoiler: "Contains a spoiler",
    listItemsAdded: (count: number, listTitle: string) =>
      `added ${count} titles to “${listTitle}”`,
    activityReaction: {
      body: (emote: string, title: string) =>
        `reacted ${emote} to your activity on “${title}”`,
      grouped: (total: number, title: string) =>
        `${total} reactions to your activity on “${title}”`,
    },
    invitationAccepted: "joined Loomkeep through your invitation",
    reviewVotes: {
      title: "People like your review",
      body: (count: number) => `${count} upvotes`,
    },
    importFinished: {
      title: (source: string) => `${source} import finished`,
      failedTitle: (source: string) => `${source} import stopped`,
      body: "The result is waiting in your settings.",
      failedBody: "It couldn't finish. The details are in your settings.",
    },
    sagaSequel: (saga: string) => `New sequel announced · ${saga}`,
    pausedReminderPush: (
      title: string,
      releasedSince: number,
      others: number,
    ) =>
      `“${title}” is waiting for you${
        releasedSince === 0
          ? ""
          : releasedSince === 1
            ? ", and an episode came out since"
            : `, and ${releasedSince} episodes came out since`
      }.${
        others === 0
          ? ""
          : others === 1
            ? " One more work is on pause."
            : ` ${others} more works are on pause.`
      }`,
    adminAlerts: {
      reportsPending: (count: number) => ({
        title: "Reports waiting",
        body:
          count === 1
            ? "1 report is waiting for a decision."
            : `${count} reports are waiting for a decision.`,
      }),
      jobFailed: (job: string) => ({
        title: "Scheduled job failing",
        body: `“${job}” failed.`,
      }),
      jobRecovered: (job: string) => ({
        title: "Scheduled job back",
        body: `“${job}” works again.`,
      }),
      importFailed: (source: string) => ({
        title: "Import failed",
        body: `A ${source} import failed.`,
      }),
      mailFailed: () => ({
        title: "Emails failing",
        body: "The mail server couldn't send a message, even after retrying.",
      }),
      quota: (provider: string, percent: number) => ({
        title: "Catalogue quota",
        body: `${provider} reached ${percent}% of today's quota.`,
      }),
      newUser: (name: string) => ({
        title: "New account",
        body: `${name} just signed up.`,
      }),
      updateAvailable: (version: string) => ({
        title: "Update available",
        body: `Loomkeep ${version} is available for your instance.`,
      }),
    },
    apiKeys: {
      reviewTitle: "Check your API keys",
      reviewBody: (count: number) =>
        count === 1
          ? "Your password changed, but your API key stays valid."
          : `Your password changed, but your ${count} API keys stay valid.`,
      expiringTitle: "API key expiring soon",
      expiringBody: (name: string) =>
        `Your key "${name}" expires in less than a week.`,
      leakedTitle: "API key revoked",
      leakedBody: (name: string) =>
        `Your key "${name}" was found in public on GitHub. It no longer works: create a new one.`,
    },
  },
  it: {
    adminTestPush:
      "Questa è una notifica di prova inviata dal pannello di amministrazione.",
    adminBroadcastPush:
      "Messaggio inviato a tutti gli account dal pannello di amministrazione.",
    reportResolution: {
      title: "La tua segnalazione è stata esaminata",
      resolved: "È stata presa una misura in seguito alla tua segnalazione.",
      dismissed: "Non è stato dato seguito alla tua segnalazione.",
    },
    follow: {
      followed: "ti segue",
      requested: "vuole seguirti",
      accepted: "ha accettato la tua richiesta",
    },
    chatMessage: "ti ha inviato un messaggio",
    pushActions: {
      reply: "Rispondi",
      replyHint: "La tua risposta",
      markRead: "Segna come letto",
      accept: "Accetta",
      reject: "Rifiuta",
      followBack: "Segui anche tu",
      planMedia: "Aggiungi a «Da vedere»",
      planGame: "Aggiungi a «Da giocare»",
    },
    commentReactions: {
      title: "Il tuo commento sta ricevendo reazioni",
      body: (count: number) => `${count} reazioni`,
    },
    listEditorAdded: (listTitle: string) =>
      `ti ha aggiunto come editor di “${listTitle}”`,
    listItemAdded: (itemTitle: string | null, listTitle: string) =>
      itemTitle
        ? `ha aggiunto “${itemTitle}” a “${listTitle}”`
        : `ha aggiunto un elemento a “${listTitle}”`,
    moderation: {
      commentRemoved: "Uno dei tuoi commenti è stato rimosso",
      messageRemoved: "Uno dei tuoi messaggi è stato rimosso",
      reviewRemoved: "Una delle tue recensioni è stata rimossa",
      listRemoved: "Una delle tue liste è stata eliminata",
      listEdited: "Una delle tue liste è stata modificata",
      profileEdited: "Il tuo profilo è stato modificato dalla moderazione",
      suspended: "Il tuo account è stato disattivato",
      other: "È stata presa una misura sul tuo account",
    },
    securityKey: "Chiave di sicurezza",
    releaseDigestPush: (period: DigestPeriod, titles: string[]) =>
      `${titles.length === 1 ? "Nuova uscita" : `${titles.length} nuove uscite`} ${period === "daily" ? "oggi" : "negli ultimi 7 giorni"}: ${[...new Set(titles)].slice(0, 3).join(", ")}.`,
    movieRelease: (type: "cinema" | "digital", region: string) =>
      `${type === "cinema" ? "Uscita al cinema" : "Uscita digitale"} · ${region}`,
    gameRelease: (thisMonth: boolean) =>
      thisMonth ? "In uscita questo mese" : "Uscita del gioco",
    albumRelease: (artist: string, thisMonth: boolean) =>
      thisMonth
        ? `${artist} · in uscita questo mese`
        : `Nuova uscita di ${artist}`,
    podcastEpisodes: (count: number) => `${count} nuovi episodi`,
    seasonFinaleDigestPush: (
      period: DigestPeriod,
      show: string,
      episodeCount: number,
    ) => {
      const when = period === "daily" ? "oggi" : "negli ultimi 7 giorni";
      return episodeCount === 1
        ? `Il finale di stagione di ${show} è uscito ${when}.`
        : `${episodeCount} episodi usciti ${when}, tra cui il finale di stagione di ${show}.`;
    },
    episodeDigestPush: (period: DigestPeriod, titles: string[]) => {
      const when = period === "daily" ? "oggi" : "negli ultimi 7 giorni";
      const shows = [...new Set(titles)];
      const [a, b] = shows;
      if (shows.length === 1)
        return titles.length === 1
          ? [
              `Nuovo episodio di ${a}, uscito ${when}.`,
              `Torna ${a}: un nuovo episodio è uscito ${when}.`,
            ]
          : [`${titles.length} nuovi episodi di ${a}, usciti ${when}.`];
      if (shows.length === 2)
        return [
          `Nuovi episodi ${when}: ${a} e ${b}.`,
          `Doppia uscita ${when}: ${a} e ${b}.`,
        ];
      const others = shows.length - 2;
      return [
        `${titles.length} episodi sono usciti ${when}.`,
        `Nuovi episodi ${when}: ${a}, ${b} e ${others === 1 ? "un'altra serie" : `altre ${others} serie`}.`,
      ];
    },
    pushTitle: {
      commentReply: (actor: string) => `${actor} ti ha risposto`,
      commentMention: (actor: string) => `${actor} ti ha menzionato`,
    },
    commentSpoiler: "Contiene uno spoiler",
    listItemsAdded: (count: number, listTitle: string) =>
      `ha aggiunto ${count} titoli a “${listTitle}”`,
    activityReaction: {
      body: (emote: string, title: string) =>
        `ha reagito ${emote} alla tua attività su “${title}”`,
      grouped: (total: number, title: string) =>
        `${total} reazioni alla tua attività su “${title}”`,
    },
    invitationAccepted: "si è unito a Loomkeep grazie al tuo invito",
    reviewVotes: {
      title: "La tua recensione piace",
      body: (count: number) => `${count} voti positivi`,
    },
    importFinished: {
      title: (source: string) => `Importazione ${source} completata`,
      failedTitle: (source: string) => `Importazione ${source} interrotta`,
      body: "Il risultato ti aspetta nelle impostazioni.",
      failedBody:
        "Non è riuscita ad arrivare in fondo. I dettagli sono nelle impostazioni.",
    },
    sagaSequel: (saga: string) => `Nuovo seguito annunciato · ${saga}`,
    pausedReminderPush: (
      title: string,
      releasedSince: number,
      others: number,
    ) =>
      `“${title}” ti aspetta${
        releasedSince === 0
          ? ""
          : releasedSince === 1
            ? ", e nel frattempo è uscito un episodio"
            : `, e nel frattempo sono usciti ${releasedSince} episodi`
      }.${
        others === 0
          ? ""
          : others === 1
            ? " Un'altra opera è in pausa."
            : ` Altre ${others} opere sono in pausa.`
      }`,
    adminAlerts: {
      reportsPending: (count: number) => ({
        title: "Segnalazioni in attesa",
        body:
          count === 1
            ? "1 segnalazione attende una decisione."
            : `${count} segnalazioni attendono una decisione.`,
      }),
      jobFailed: (job: string) => ({
        title: "Attività pianificata non riuscita",
        body: `“${job}” non è riuscita.`,
      }),
      jobRecovered: (job: string) => ({
        title: "Attività pianificata ripristinata",
        body: `“${job}” funziona di nuovo.`,
      }),
      importFailed: (source: string) => ({
        title: "Importazione non riuscita",
        body: `Un'importazione ${source} non è riuscita.`,
      }),
      mailFailed: () => ({
        title: "E-mail non inviate",
        body: "Il server di posta non è riuscito a inviare un messaggio, nemmeno riprovando.",
      }),
      quota: (provider: string, percent: number) => ({
        title: "Quota di un catalogo",
        body: `${provider} ha raggiunto il ${percent}% della quota giornaliera.`,
      }),
      newUser: (name: string) => ({
        title: "Nuova iscrizione",
        body: `${name} ha appena creato un account.`,
      }),
      updateAvailable: (version: string) => ({
        title: "Aggiornamento disponibile",
        body: `Loomkeep ${version} è disponibile per la tua istanza.`,
      }),
    },
    apiKeys: {
      reviewTitle: "Controlla le tue chiavi API",
      reviewBody: (count: number) =>
        count === 1
          ? "La tua password è cambiata, ma la tua chiave API resta valida."
          : `La tua password è cambiata, ma le tue ${count} chiavi API restano valide.`,
      expiringTitle: "Chiave API in scadenza",
      expiringBody: (name: string) =>
        `La tua chiave «${name}» scade tra meno di una settimana.`,
      leakedTitle: "Chiave API revocata",
      leakedBody: (name: string) =>
        `La tua chiave «${name}» è stata trovata in pubblico su GitHub. Non funziona più: creane una nuova.`,
    },
  },
} satisfies Record<CopyLocale, NotificationCopy>;

export type DigestPeriod = "daily" | "weekly";

interface PushText {
  title: string;
  body: string;
}

export interface NotificationCopy {
  adminTestPush: string;
  adminBroadcastPush: string;
  reportResolution: { title: string; resolved: string; dismissed: string };
  follow: { followed: string; requested: string; accepted: string };
  chatMessage: string;
  /** Buttons on the Android app's notifications (MOB-17). */
  pushActions: {
    reply: string;
    /** Shown in the direct reply's field. */
    replyHint: string;
    markRead: string;
    accept: string;
    reject: string;
    followBack: string;
    planMedia: string;
    planGame: string;
  };
  commentReactions: { title: string; body: (count: number) => string };
  listEditorAdded: (listTitle: string) => string;
  listItemAdded: (itemTitle: string | null, listTitle: string) => string;
  moderation: {
    commentRemoved: string;
    messageRemoved: string;
    reviewRemoved: string;
    listRemoved: string;
    listEdited: string;
    profileEdited: string;
    suspended: string;
    other: string;
  };
  securityKey: string;
  /**
   * The digest push's possible bodies, one picked at random. `titles` holds
   * one entry per episode, so a show with several appears several times.
   */
  episodeDigestPush: (period: DigestPeriod, titles: string[]) => string[];
  /** The digest push when one of its episodes ends a season. */
  seasonFinaleDigestPush: (
    period: DigestPeriod,
    show: string,
    episodeCount: number,
  ) => string;
  releaseDigestPush: (period: DigestPeriod, titles: string[]) => string;
  movieRelease: (type: "cinema" | "digital", region: string) => string;
  /** A game dated to a month alerts on its 1st, before the day is known. */
  gameRelease: (thisMonth: boolean) => string;
  /** An album's release, by its credited artists. */
  albumRelease: (artist: string, thisMonth: boolean) => string;
  /** A podcast's line in the digest, when several of its episodes came out. */
  podcastEpisodes: (count: number) => string;
  pushTitle: {
    commentReply: (actor: string) => string;
    commentMention: (actor: string) => string;
  };
  /** Stands for the text of a comment tagged as a spoiler. */
  commentSpoiler: string;
  listItemsAdded: (count: number, listTitle: string) => string;
  activityReaction: {
    body: (emote: string, title: string) => string;
    grouped: (total: number, title: string) => string;
  };
  invitationAccepted: string;
  reviewVotes: { title: string; body: (count: number) => string };
  importFinished: {
    title: (source: string) => string;
    failedTitle: (source: string) => string;
    body: string;
    failedBody: string;
  };
  /** Body under the new work's title: which saga it joins. */
  sagaSequel: (saga: string) => string;
  /**
   * The monthly paused-works push: the first work by name, how many of its
   * episodes came out during the pause, and how many other works wait.
   */
  pausedReminderPush: (
    title: string,
    releasedSince: number,
    others: number,
  ) => string;
  adminAlerts: {
    reportsPending: (count: number) => PushText;
    jobFailed: (job: string) => PushText;
    jobRecovered: (job: string) => PushText;
    importFailed: (source: string) => PushText;
    mailFailed: () => PushText;
    quota: (provider: string, percent: number) => PushText;
    newUser: (name: string) => PushText;
    updateAvailable: (version: string) => PushText;
  };
  apiKeys: {
    reviewTitle: string;
    reviewBody: (count: number) => string;
    expiringTitle: string;
    expiringBody: (name: string) => string;
    leakedTitle: string;
    leakedBody: (name: string) => string;
  };
}

export function notificationCopy(locale: string | undefined): NotificationCopy {
  return COPY[resolveCopyLocale(locale)];
}
