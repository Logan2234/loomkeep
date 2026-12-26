import type { MailCopy } from "./types";

export const IT_COPY: MailCopy = {
  preheaders: {
    welcome: "Il tuo account è pronto. Apri la tua biblioteca su Loomkeep.",
    verifyEmail: "Conferma il tuo indirizzo email per attivare l’account.",
    invitation: "Sei invitato a unirti a Loomkeep.",
    passwordResetLink:
      "Scegli una nuova password usando il tuo link personale.",
    passwordChanged:
      "La tua password è cambiata. Verifica di aver richiesto questa azione.",
    emailChangedOld: "L’indirizzo email di accesso del tuo account è cambiato.",
    emailChangedNew: "Questo indirizzo è ora associato al tuo account.",
    emailChangeCode:
      "Usa il tuo codice personale per confermare il nuovo indirizzo email.",
    mfaEmailCode: "Usa il tuo codice personale per completare l’accesso.",
    newsletter: "Scopri le ultime novità di Loomkeep.",
    episodeDigest:
      "Scopri le nuove uscite di ciò che segui: episodi, film e giochi.",
    quotaAlert:
      "Un fornitore si sta avvicinando al limite giornaliero di richieste.",
    jobAlert:
      "Controlla lo stato di un’attività pianificata della tua istanza.",
    reportsDigest:
      "Alcune segnalazioni attendono una decisione di moderazione.",
    newDeviceLogin:
      "Un nuovo dispositivo ha effettuato l’accesso. Verifica questa attività.",
    apiKeyExpiring: "Rinnova la tua chiave API prima della scadenza.",
    sagaSequel: "È appena stato annunciato un seguito di una saga che segui.",
    apiKeyCreated: "È stata creata una nuova chiave API sul tuo account.",
    apiKeyLeaked: "Una chiave API esposta pubblicamente è stata revocata.",
    securityAlert:
      "Una modifica di sicurezza o un tentativo di accesso riguarda il tuo account.",
    accountDeletionScheduled:
      "La tua richiesta è registrata. Puoi ancora annullarla con un clic.",
    accountDeletionReminder:
      "Mancano due giorni per annullare l’eliminazione del tuo account.",
    accountDeletionCancelled:
      "L’eliminazione del tuo account è stata annullata.",
    updateAvailable: "È disponibile una nuova versione di Loomkeep.",
    pausedReminder: "Serie, libri o giochi ti aspettano dove li hai lasciati.",
    accountDeleted: "L’eliminazione del tuo account Loomkeep è confermata.",
    importAlert: "Un'importazione non è riuscita sulla tua istanza.",
    adminNewUser: "È stato creato un nuovo account sulla tua istanza.",
    accessibilityReport: "Qualcuno segnala un ostacolo di accessibilità.",
    inactivityWarning:
      "Controlla la data di eliminazione prevista e accedi per conservare l’account.",
    moderationDecision: "Leggi la decisione, i motivi e come contestarla.",
  },
  layout: {
    tagline: "Tutto ciò che segui, in un solo posto",
    contact: "Contattaci",
    shortContact: "Contatti",
    fallback: "Se il pulsante non funziona, copia questo link nel browser:",
    codeSafety:
      "Non condividere mai questo codice. Loomkeep non te lo chiederà mai via email o telefono.",
    unexpectedVerification:
      "Se non hai creato un account Loomkeep, ignora questa email.",
    seriesReason: "Segui questi titoli o le loro uscite su Loomkeep.",
    newsletterReason: "Sei iscritto alle novità.",
    preferences: "Preferenze",
    unsubscribe: "Annulla l’iscrizione",
    adminReason: (host) => `Amministrazione di ${host}`,
    adminLink: "Apri l’amministrazione",
    eventAt: (date) => `Data dell’evento: ${date}`,
    appealReason: "Puoi contestare questa decisione.",
    appealLink: "Contatta la moderazione",
  },
  reportsDigest: {
    subject: (count) =>
      `${count} ${count === 1 ? "segnalazione" : "segnalazioni"} in attesa di moderazione`,
    heading: "Segnalazioni in attesa di moderazione",
    sentence: (count) =>
      `${count} ${count === 1 ? "segnalazione è" : "segnalazioni sono"} in attesa di moderazione su Loomkeep.`,
    button: "Apri la coda di moderazione",
  },
  quotaAlert: {
    subject: (provider, percent) => `Quota ${provider}: ${percent}% usato oggi`,
    heading: "Quota del fornitore",
    sentence: (provider, percent, count, limit) =>
      `${provider} ha raggiunto il ${percent}% della sua quota giornaliera: ${count} chiamate su ${limit}.`,
    exhausted:
      "Le prossime chiamate potrebbero essere rifiutate fino al cambio di giorno (mezzanotte UTC).",
    button: "Apri i servizi",
  },
  jobAlert: {
    failedSubject: (job) => `Il job ${job} non è riuscito`,
    recoveredSubject: (job) => `Il job ${job} funziona di nuovo`,
    heading: "Job pianificati",
    failed: (job) => `Il job ${job} è appena fallito:`,
    recovered: (job) => `Il job ${job} funziona di nuovo.`,
    onlyOnce:
      "Non riceverai altre email per i suoi prossimi errori, solo quando tornerà a funzionare.",
    button: "Apri i job",
  },
  moderation: {
    comment: {
      measure: "la rimozione di uno dei tuoi commenti",
      subject: "Uno dei tuoi commenti è stato rimosso",
    },
    message: {
      measure: "la rimozione di uno dei tuoi messaggi",
      subject: "Uno dei tuoi messaggi è stato rimosso",
    },
    review: {
      measure: "la rimozione di una delle tue recensioni",
      subject: "Una delle tue recensioni è stata rimossa",
    },
    listRemoved: {
      measure: "l'eliminazione di una delle tue liste",
      subject: "Una delle tue liste è stata eliminata",
    },
    listEdited: {
      measure: "la modifica di una delle tue liste",
      subject: "Una delle tue liste è stata modificata",
    },
    avatar: {
      measure: "la rimozione della tua foto profilo",
      subject: "La tua foto profilo è stata rimossa",
    },
    bio: {
      measure: "la cancellazione della tua bio",
      subject: "La tua bio è stata cancellata",
    },
    displayName: {
      measure: "la modifica del tuo nome visualizzato",
      subject: "Il tuo nome visualizzato è stato modificato",
    },
    suspended: {
      measure: (until) => `la disattivazione del tuo account fino al ${until}`,
      subject: "Il tuo account Loomkeep è disattivato",
    },
    severalSubject: "Sono state prese delle misure sul tuo account Loomkeep",
    and: "e",
    account: {
      measure: "l'eliminazione del tuo account Loomkeep",
      subject: "Il tuo account Loomkeep è stato eliminato",
    },
    illegalBasis: "riteniamo questo contenuto manifestamente illecito",
    tosBasis: (clause) =>
      `questo contenuto o comportamento viola i nostri Termini di servizio (${clause})`,
    intro: (measure) =>
      `Abbiamo preso una misura di moderazione riguardante il tuo account: ${measure}.`,
    factsLabel: "Fatti considerati",
    basisLabel: "Motivazione",
    humanDecision:
      "Questa decisione è stata presa da un moderatore, non da un sistema automatico.",
    appeal:
      "Puoi contestarla rispondendo direttamente a questa email o scrivendo a contact@loomkeep.app.",
    reference: (id) => `Riferimento della decisione: ${id}`,
    decidedAt: (date) => `Decisione presa il ${date}`,
  },
  inactivity: {
    subject: "Il tuo account Loomkeep verrà eliminato per inattività",
    heading: "Eliminazione programmata del tuo account",
    intro: "Il tuo account Loomkeep è inattivo da 24 mesi.",
    policy: (date) =>
      `In base alla nostra politica di conservazione dei dati, verrà eliminato definitivamente il ${date}, a meno che tu non acceda prima di allora.`,
    text: (date) =>
      `Il tuo account Loomkeep è inattivo da 24 mesi. In base alla nostra politica di conservazione dei dati, verrà eliminato definitivamente il ${date}, a meno che tu non acceda prima di allora.\n\nPer conservarlo, basta accedere una volta:`,
    button: "Accedi",
    hint: "Basta accedere una volta per annullare l'eliminazione.",
  },
  passwordReset: {
    subject: "Reimposta la tua password Loomkeep",
    heading: "Reimposta la password",
    intro:
      "È stato richiesto un link per reimpostare la password del tuo account Loomkeep.",
    button: "Reimposta la mia password",
    expiry:
      "Questo link scade tra 1 ora. Se non l'hai richiesto tu, ignora questa email.",
  },
  passwordChanged: {
    subject: "La tua password Loomkeep è stata cambiata",
    heading: "Password cambiata",
    intro: "La password del tuo account Loomkeep è appena stata cambiata.",
    warning:
      "Se non sei stato tu, il tuo account potrebbe essere compromesso: reimposta subito la password.",
    button: "Reimposta la mia password",
    apiKeys: (count) =>
      count === 1
        ? "Il tuo account ha una chiave API attiva: resta valida dopo questo cambio. Se non hai cambiato tu la password, revocala da Impostazioni > Integrazioni."
        : `Il tuo account ha ${count} chiavi API attive: restano valide dopo questo cambio. Se non hai cambiato tu la password, revocale da Impostazioni > Integrazioni.`,
  },
  newDevice: {
    subject: "Nuovo accesso al tuo account Loomkeep",
    heading: "Nuovo accesso rilevato",
    unknownDevice: "Dispositivo sconosciuto",
    on: "su",
    intro: (device, ip) =>
      `È appena avvenuto un accesso al tuo account Loomkeep da un dispositivo non riconosciuto: ${device}${ip}.`,
    warning:
      "Se non sei stato tu, cambia subito la password e disconnetti gli altri dispositivi da Impostazioni > Sicurezza.",
    button: "Apri le impostazioni di sicurezza",
  },
  apiKeyCreated: {
    subject: "Nuova chiave API sul tuo account Loomkeep",
    heading: "Chiave API creata",
    intro: (name) =>
      `Sul tuo account Loomkeep è appena stata creata una chiave API chiamata «${name}». Permette a uno strumento di leggere il tuo account senza la tua password.`,
    warning:
      "Se non l'hai creata tu, revocala subito da Impostazioni > Integrazioni, poi cambia la password.",
    button: "Vedi le mie chiavi API",
  },
  apiKeyExpiring: {
    subject: (name) => `La tua chiave API «${name}» scade presto`,
    heading: "Chiave API in scadenza",
    intro: (name, date) =>
      `La tua chiave API «${name}» scade il ${date}. Dopo quella data, gli strumenti che la usano non avranno più accesso al tuo account.`,
    hint: "Se la usi ancora, crea una nuova chiave e sostituiscila nei tuoi strumenti. Altrimenti non devi fare nulla.",
    button: "Gestisci le mie chiavi API",
  },
  sagaSequel: {
    subject: (title) => `Nuovo seguito annunciato: ${title}`,
    heading: "È stato annunciato un seguito",
    intro: (title, saga) =>
      `«${title}» si è appena aggiunto alla saga ${saga}, di cui hai già visto una parte.`,
    hint: "Aggiungilo alla tua libreria per ritrovarlo al momento giusto.",
    button: "Apri la scheda",
  },
  apiKeyLeaked: {
    subject: (name) => `La tua chiave API «${name}» è stata revocata`,
    heading: "Chiave API trovata in pubblico",
    intro: (name) =>
      `La tua chiave API «${name}» è stata trovata in pubblico su GitHub. L'abbiamo revocata: non dà più accesso al tuo account.`,
    foundAt: "Dove è stata trovata:",
    hint: "Rimuovila da dove è stata pubblicata, compresa la cronologia del repository, poi crea una nuova chiave per i tuoi strumenti. Se non riconosci questa chiave, cambia la password.",
    button: "Gestisci le mie chiavi API",
  },
  securityAlert: {
    subject: "Attività di sicurezza sul tuo account Loomkeep",
    heading: "La sicurezza del tuo account",
    events: {
      MFA_TOTP_ENABLED:
        "L'autenticazione a due fattori tramite app è stata attivata sul tuo account.",
      MFA_TOTP_DISABLED:
        "L'autenticazione a due fattori tramite app è stata disattivata sul tuo account.",
      MFA_EMAIL_ENABLED:
        "L'autenticazione a due fattori via email è stata attivata sul tuo account.",
      MFA_EMAIL_DISABLED:
        "L'autenticazione a due fattori via email è stata disattivata sul tuo account.",
      MFA_WEBAUTHN_ADDED:
        "Una chiave di sicurezza è stata aggiunta al tuo account.",
      MFA_WEBAUTHN_REMOVED:
        "Una chiave di sicurezza è stata rimossa dal tuo account.",
      MFA_PASSWORDLESS_ENABLED:
        "L'accesso senza password è stato attivato sul tuo account.",
      MFA_PASSWORDLESS_DISABLED:
        "L'accesso senza password è stato disattivato sul tuo account.",
      MFA_RECOVERY_CODES_REGENERATED:
        "Sono stati creati nuovi codici di recupero per il tuo account: quelli vecchi non funzionano più.",
      MFA_RECOVERY_CODE_USED:
        "Un codice di recupero è appena servito per accedere al tuo account.",
      MFA_CHALLENGE_LOCKED:
        "Qualcuno ha inserito correttamente la tua password, poi ha fallito più volte il secondo fattore. L'accesso è stato bloccato.",
      REAUTH_LOCKED:
        "Su un dispositivo connesso al tuo account, qualcuno non è riuscito più volte a confermare la tua identità prima di un'azione sensibile. Quel dispositivo è stato disconnesso.",
    },
    hint: "Se sei stato tu, non devi fare nulla. Altrimenti cambia subito la password e controlla le impostazioni di sicurezza.",
    lockedHint:
      "Probabilmente qualcun altro conosce la tua password: cambiala subito.",
    button: "Apri le impostazioni di sicurezza",
  },
  accountDeletionScheduled: {
    subject: (date) => `Il tuo account Loomkeep sarà eliminato il ${date}`,
    heading: "Eliminazione programmata",
    intro: (date) =>
      `Hai chiesto di eliminare il tuo account Loomkeep. Avverrà il ${date}. Fino ad allora, il tuo account continua a funzionare.`,
    cancelIntro:
      "Non sei stato tu, o hai cambiato idea? Basta un clic, senza accedere:",
    button: "Annulla l'eliminazione",
    exportBefore:
      "Prima di andare, puoi esportare tutti i tuoi dati: libreria, cronologia, recensioni e liste.",
    exportLink: "Esporta i miei dati",
    notYou:
      "Se qualcun altro ha fatto questa richiesta, annullala e poi cambia la password.",
  },
  accountDeletionReminder: {
    subject: "Mancano 2 giorni all'eliminazione del tuo account",
    heading: "Ultimo promemoria",
    intro: (date) =>
      `Il tuo account Loomkeep sarà eliminato il ${date}. Dopo quella data, non si potrà recuperare nulla.`,
    button: "Annulla l'eliminazione",
    exportLink: "Esporta i miei dati",
    hint: "Accedi per annullare, oppure usa il link della prima email.",
  },
  accountDeletionCancelled: {
    subject: "L'eliminazione del tuo account Loomkeep è annullata",
    heading: "Eliminazione annullata",
    intro:
      "Come hai chiesto, un amministratore ha annullato l'eliminazione del tuo account. Viene conservato, con tutto ciò che contiene.",
    hint: "Se non hai chiesto nulla, rispondi a questa email.",
    button: "Apri Loomkeep",
  },
  updateAvailable: {
    subject: (version) => `Loomkeep ${version} è disponibile`,
    heading: "Aggiornamento disponibile",
    intro: (current, latest) =>
      `La tua istanza usa la ${current}, ed è uscito Loomkeep ${latest}.`,
    steps: "Fai un backup, poi aggiorna: il comando è in Admin › Servizi.",
    button: "Vedi l'aggiornamento",
    changelog: "Vedi le novità",
  },
  pausedReminder: {
    subject: (count) =>
      count === 1 ? "Un'opera ti aspetta" : `${count} opere ti aspettano`,
    heading: "Le avevi lasciate a metà",
    intro: "Ciò che hai iniziato e messo da parte da più di un mese:",
    episodesLeft: (count) =>
      count === 1 ? "Manca un episodio" : `Mancano ${count} episodi`,
    pagesLeft: (count) =>
      count === 1 ? "Manca una pagina" : `Mancano ${count} pagine`,
    pausedFor: (weeks, months) =>
      months >= 2
        ? `in pausa da ${months} mesi`
        : `in pausa da ${weeks} settimane`,
    releasedSince: (count) =>
      count === 1
        ? "Nel frattempo è uscito 1 episodio"
        : `Nel frattempo sono usciti ${count} episodi`,
    button: "Vedi le mie opere in pausa",
    reason: "Ricevi questo promemoria mensile perché l'hai attivato.",
  },
  accountDeleted: {
    subject: "Il tuo account Loomkeep è stato eliminato",
    heading: "Account eliminato",
    self: "Come hai chiesto, il tuo account Loomkeep e la tua libreria sono stati eliminati.",
    inactive:
      "Il tuo account Loomkeep non veniva usato da tre anni: come annunciato, è stato eliminato insieme alla tua libreria.",
    outro:
      "Grazie per aver usato Loomkeep. Puoi creare un nuovo account quando vuoi.",
  },
  importAlert: {
    subject: (source) => `Importazione ${source} non riuscita`,
    heading: "Importazione non riuscita",
    intro: (source) =>
      `Un'importazione ${source} non è riuscita sulla tua istanza.`,
    button: "Vedi le importazioni",
  },
  accessibilityReport: {
    subject: "Ostacolo di accessibilità segnalato",
    heading: "Ostacolo di accessibilità",
    intro:
      "Qualcuno ha segnalato un ostacolo dalla dichiarazione di accessibilità.",
    page: (where) => `Pagina: ${where}`,
    replyTo: "Rispondi a questa email per scrivergli.",
    anonymous: "Nessun indirizzo lasciato: non puoi rispondere.",
  },
  adminNewUser: {
    subject: (name) => `Nuova iscrizione: ${name}`,
    heading: "Nuova iscrizione",
    intro: (name) => `${name} ha appena creato un account sulla tua istanza.`,
    button: "Vedi gli account",
  },
  emailChangedOld: {
    subject: "L'email del tuo account Loomkeep è cambiata",
    heading: "Indirizzo email cambiato",
    intro: (email) =>
      `L'indirizzo email del tuo account Loomkeep è stato cambiato in ${email}.`,
    warning:
      "Se non sei stato tu, il tuo account potrebbe essere compromesso: contattaci subito.",
    button: "Contattaci",
  },
  emailChangedNew: {
    subject: "Questo indirizzo è ora collegato al tuo account Loomkeep",
    heading: "Indirizzo email confermato",
    intro: (email) =>
      `Questo indirizzo è ora l'email di accesso del tuo account Loomkeep (prima era ${email}).`,
    warning:
      "Se non hai richiesto questa modifica o non riconosci questo account, contattaci subito.",
  },
  emailChangeCode: {
    subject: "Conferma il tuo nuovo indirizzo email Loomkeep",
    heading: "Conferma il tuo indirizzo email",
    intro: "Ecco il tuo codice di conferma:",
    expiry:
      "Questo codice scade tra 15 minuti. Se non l'hai richiesto tu, ignora questa email.",
  },
  mfaCode: {
    subject: "Il tuo codice di accesso Loomkeep",
    heading: "Il tuo codice di accesso",
    intro: "Ecco il tuo codice di accesso:",
    expiry:
      "Questo codice scade tra 10 minuti. Se non hai provato ad accedere, ignora questa email e controlla la tua password.",
  },
  welcome: {
    subject: "Benvenuto su Loomkeep",
    intro: (name) =>
      `Benvenuto ${name}! Il tuo account è pronto: aggiungi ciò che segui, o importa la tua cronologia da TV Time, Trakt, Letterboxd o Goodreads.`,
    button: "Apri Loomkeep",
  },
  verifyEmail: {
    subject: "Conferma il tuo indirizzo email Loomkeep",
    heading: "Conferma il tuo indirizzo email",
    intro: "Conferma il tuo indirizzo email cliccando sul pulsante qui sotto.",
    button: "Conferma la mia email",
    expiry: "Questo link scade tra 24 ore.",
  },
  invitation: {
    subject: (inviter) =>
      inviter
        ? `${inviter} ti ha invitato su Loomkeep`
        : "Sei invitato su Loomkeep",
    heading: "Un posto ti aspetta su Loomkeep",
    intro: (inviter) =>
      `${inviter ? `${inviter} ti ha invitato` : "Sei invitato"} a unirti a Loomkeep per seguire le tue serie, film, anime, giochi, libri e album. Crea il tuo account con il pulsante qui sotto.`,
    button: "Crea il mio account",
    expiry: (date) =>
      `Questo invito è valido fino al ${date}. Se non te lo aspettavi, ignora semplicemente questa email.`,
  },
  episodeDigest: {
    today: "oggi",
    thisWeek: "negli ultimi 7 giorni",
    oneSubject: (title) => `Nuova uscita: ${title}`,
    oneIntro: (period) => `Una nuova uscita ti aspetta ${period}.`,
    severalSubject: (count, period) => `${count} nuove uscite ${period}`,
    severalIntro: (period) => `Ecco cosa è uscito ${period}.`,
    manySubject: (count, period) => `${count} uscite ${period}`,
    manyIntro: (count, period) =>
      `Un programma fitto: ${count} nuove uscite ${period}.`,
    seasonFinale: "Finale di stagione",
    preferences: "Gestisci le mie notifiche",
  },
  newsletter: {
    reason: "Ricevi questa email perché ti sei iscritto agli aggiornamenti.",
    preferences: "Gestisci le mie preferenze",
    unsubscribe: "Disiscriviti",
    button: "Vedi le novità",
    eyebrow: "Nuova versione",
  },
  v2: {
    newDevice: {
      heading: "Nuovo accesso",
      intro:
        "Un dispositivo sconosciuto ha appena effettuato l'accesso al tuo account.",
      ip: (ip) => `Indirizzo IP ${ip}`,
      warning:
        "Se non sei stato tu, cambia la password e disconnetti gli altri dispositivi.",
      button: "Controlla la sicurezza",
    },
    passwordWarning: "Se non sei stato tu, reimposta subito la password.",
    emailWarning: "Se non sei stato tu, contattaci subito.",
    mfaCode: {
      validity: "È valido per 10 minuti.",
      unexpected: "Non sei tu? Ignora questa e-mail e cambia la password.",
    },
    emailChangeCode: {
      validity: "Inserisci questo codice in Loomkeep. È valido per 15 minuti.",
      unexpected: "Non sei tu? Ignora questa e-mail.",
    },
    codeSafety:
      "Non condividere questo codice con nessuno: Loomkeep non te lo chiederà mai.",
    digest: {
      weekly: (count) => `${count} uscite della settimana`,
      daily: (count) => `${count} uscite oggi`,
      range: (from, to) => `Da ${from} a ${to}.`,
      episode: ({ season, number, title }) =>
        `${season === 0 ? `Episodio speciale ${number}` : `Stagione ${season}, episodio ${number}`}${title ? `: ${title}` : ""}`,
      seasonFinale: "Finale di stagione",
      calendar: "Vedi il mio calendario",
      podcasts: "Vedi i miei podcast",
    },
  },
};
