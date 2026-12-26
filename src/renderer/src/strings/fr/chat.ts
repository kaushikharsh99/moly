import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const chat: Pick<Translation<'fr'>, KeysOf<'chat'>> = {
  resumeNotice: {
    continued: {
      one: '{count} session a repris {reason}',
      many: '{count} sessions ont repris {reason}'
    },
    restart: 'après un redémarrage',
    connection: 'au retour de la connexion',
    sleep: 'après la mise en veille',
    process: 'après une interruption de l’agent',
    view: 'Voir',
    hide: 'Masquer',
    close: 'Fermer l’avis de reprise'
  },
  preview: {
    desktop: 'Ordinateur',
    tablet: 'Tablette',
    phone: 'Téléphone',
    devices: 'Taille de l’appareil',
    openInBrowser: 'Ouvrir dans le navigateur',
    moreActions: 'Autres actions de l’aperçu',
    scheme: 'Thème de couleur de la page',
    schemeHint:
      'Remplace les media queries CSS. Non couverts : feuilles de style d’autres origines, iframes et écouteurs de media queries créés avant le changement.',
    schemeSystem: 'Système',
    schemeLight: 'Clair',
    schemeDark: 'Sombre',
    schemeFailed: 'Impossible d’appliquer le thème de couleur à cette page',
    schemeUnreadable: 'La page a réagi de façon inattendue au changement de thème de couleur',
    browserUrlRefused: 'Seules les pages http et https s’ouvrent dans le navigateur',
    deviceClamped:
      '{device} demande {width} px ; élargissez le panneau ou passez en « Toute la fenêtre »',
    empty: 'Aucune page ouverte',
    emptyHint:
      'Quand un agent lance un serveur de développement, son adresse s’affiche dans la barre ci-dessus.',
    suggestHint: 'Le serveur de développement tourne sur {url}.',
    title: 'Aperçu',
    url: 'URL de l’aperçu',
    back: 'Précédent',
    forward: 'Suivant',
    reload: 'Recharger',
    close: 'Fermer l’aperçu',
    full: 'Toute la fenêtre',
    restore: 'Revenir au panneau',
    separate: 'Fenêtre séparée',
    detached: 'Ouvert dans une fenêtre séparée',
    dock: 'Ramener',
    driven: 'Piloté par {label}',
    openUrl: 'Ouvrir {url}',
    resize: 'Redimensionner l’aperçu',
    invalidUrl: 'Seules les pages http, https et about: s’ouvrent dans l’aperçu',
    captureFailed: 'Échec de la capture de l’aperçu : la page n’a produit aucune image',
    loadFailed: 'Impossible de charger la page de l’aperçu',
    downloadBlocked: '{filename} est un téléchargement, et l’aperçu n’enregistre pas de fichiers',
    hostUnavailable: 'La fenêtre d’aperçu n’est pas disponible',
    pageTimeout: 'La page n’a pas répondu à temps'
  },
  directEdit: {
    notFound: 'Élément introuvable dans le code source',
    ambiguous: 'Plusieurs éléments du code source correspondent à celui-ci',
    ambiguousClass: 'Impossible de savoir quelle classe définit cette propriété',
    unparsable: 'Impossible d’analyser le fichier source',
    dynamic: 'L’élément a des attributs ou un contenu dynamiques',
    shared: 'Composant partagé {component}, {places} emplacements',
    sharedUnknown: 'Impossible de savoir si le composant {component} est partagé',
    notInTheme: 'La valeur choisie sort du thème du projet',
    inlineOverride: 'Un style en ligne remplace cette propriété',
    conflict: 'Une classe propre à un côté entre en conflit avec cette modification',
    summary: {
      one: 'Modifie {count} élément produit par cette ligne',
      many: 'Modifie {count} éléments produits par cette ligne'
    },
    unavailable:
      'Choisissez un seul élément avec une ligne de code vérifiée pour le modifier directement',
    pickAgain: 'La page a changé depuis que vous avez choisi l’élément. Choisissez-le de nouveau.',
    pinGone: 'Le repère a été retiré. Repérez de nouveau l’élément pour le modifier.',
    stale: '{file} a changé depuis que vous avez choisi l’élément. Choisissez-le de nouveau.',
    undoChanged: '{file} a changé après la modification : « Annuler » l’écraserait.',
    notText: '{file} n’est pas du texte UTF-8 : impossible de le modifier directement',
    noHotReload:
      'Aucun rechargement à chaud détecté pour l’instant. Rechargez l’aperçu pour vérifier la modification.',
    nothingToApply: 'Choisissez d’abord une valeur du thème à appliquer',
    nothingToSend: 'Seule une modification impossible à écrire est envoyée à l’agent',
    nothingToUndo: 'Aucune modification à annuler'
  },
  compact: {
    alreadyCompacting: 'Cette session est déjà en cours de compactage.',
    missingFile: 'Fichier de passation introuvable',
    freshContext: 'Contexte neuf · même worktree, même compte',
    recoveredFresh:
      'Impossible de charger l’historique de la session. Le travail a repris dans une nouvelle session.',
    historyUnavailable: 'Impossible de charger l’historique de cette session : {message}',
    compacting: 'Compactage…',
    more: 'Autres façons de compacter',
    menuLabel: 'Libérer du contexte · {agent} à',
    fresh: 'Passation à une nouvelle session',
    savedStopped: 'Compactage arrêté. La passation est enregistrée dans {file}.',
    nativeInterrupted: 'Le compactage n’a pas abouti. Reprise avec la passation enregistrée.',
    nativeFailed: 'Échec du compactage : {message}. Reprise avec la passation enregistrée.',
    smartHint: '{agent} écrit une passation, compacte, puis continue dans la même session.',
    freshHint:
      '{agent} écrit un fichier de passation, puis continue dans une nouvelle session de ce worktree, avec le même compte',
    recommended: 'Recommandé',
    nativeHint: '{agent} résume dans la même session ; des détails peuvent se perdre.',
    contents:
      'Objectif, décisions, état actuel, fichiers modifiés, fait et reste à faire, prochaines étapes, questions ouvertes, comment vérifier',
    file: 'Fichier de passation',
    fileHelp: 'Écrit par l’agent avant un compactage ou une nouvelle session.',
    kept: 'Conservé avec la session.',
    openNext: 'Ouvrir la session plus récente',
    openHistory: 'Ouvrir la session {agent} archivée',
    fallback: 'Impossible d’écrire une passation ; le /compact propre à {agent} a été utilisé.',
    recovered:
      'Impossible de charger l’historique de la session. Le travail a repris dans une nouvelle session à partir de la passation enregistrée.',
    invalidFile: 'Ce n’est pas un fichier de passation',
    readOnly: 'Cette session est un historique en lecture seule.',
    native: '/compact propre à l’agent',
    handover: 'Passation du worktree',
    view: 'Voir',
    save: 'Enregistrer'
  },
  history: {
    mergePending:
      '{count} fichiers d’historique sont entrés en conflit avec l’historique partagé ; les copies de ce compte sont gardées dans les dossiers .moly-merge-pending sous {path}',
    differentDisks:
      'Le dossier des comptes et l’historique partagé se trouvent sur des disques différents',
    wrongLink: '{dir} pointe vers {target}, et non vers {sharedDir}',
    failed:
      'Échec du partage de l’historique : {message}. Le changement vers ce compte sera annulé.',
    unshared: 'Historique non partagé : {label}',
    notShareable: 'Windows ne peut pas lier des dossiers sur un lecteur réseau ({path})'
  },
  permissionModes: {
    ask: {
      name: 'Demander l’approbation',
      description: 'Demande d’abord, sauf pour lire et ce qui est déjà autorisé',
      claude:
        'Demande avant chaque modification et chaque commande que ses règles d’autorisation ne permettent pas. Les commandes connues pour seulement lire, comme ls, s’exécutent sans demander.',
      codex:
        'Exécute les commandes dans un bac à sable en lecture seule : lire ne demande rien, partout sur le disque. Demande avant chaque modification, chaque commande qui écrit, les commits git et l’accès au réseau.',
      grok: 'Demande avant chaque modification de fichier et chaque commande. Les lectures s’exécutent sans demander : Grok n’a aucun réglage pour les soumettre à approbation.'
    },
    'accept-edits': {
      name: 'Accepter les modifications',
      description: 'Accepte les modifications sans demander ; le reste suit ses règles',
      claude:
        'Accepte sans demander les modifications de fichiers, et les commandes de fichiers comme mkdir, mv et rm, dans le worktree. Les autres commandes suivent ses règles d’autorisation.',
      codex:
        'Exécute modifications et commandes sans demander tant qu’elles n’écrivent que dans le worktree ou des dossiers temporaires. Demande avant d’écrire ailleurs, commits git compris, et avant d’accéder au réseau.',
      grok: 'Accepte sans demander les modifications de fichiers dans le dossier du worktree. Demande avant chaque commande. Les lectures s’exécutent sans demander.'
    },
    'approve-for-me': {
      name: 'Approuver pour moi',
      description:
        'Le relecteur de l’agent tranche la plupart des demandes ; Codex peut renoncer aux commandes réseau bloquées',
      claude:
        'Le relecteur de Claude approuve ou bloque chaque action qui demanderait une autorisation, et vous consulte quand il ne peut pas trancher. Là où Claude ne peut pas relire, la session passe en « Accepter les modifications » et explique pourquoi.',
      codex:
        'Exécute modifications et commandes dans le worktree et les dossiers temporaires sans relecture. La revue automatique de Codex tranche les demandes qui vont plus loin, comme un commit ; quelques-unes peuvent encore vous parvenir. Codex peut renoncer aux commandes que le bac à sable bloque, y compris les commandes réseau, au lieu de les soumettre à la revue. « Accès complet » autorise les commandes réseau, dans le même bac à sable.',
      grok: 'Grok n’a pas de relecteur, la session passe donc en « Accepter les modifications ».'
    },
    full: {
      name: 'Accès complet',
      description: 'Ne demande jamais avant une modification ou une commande',
      claude:
        'Exécute chaque modification et chaque commande sans demander. Moly approuve aussi les quelques demandes que Claude soulève encore.',
      codex:
        'Ne demande jamais. Modifications et commandes s’exécutent dans un bac à sable qui n’écrit que dans le worktree et les dossiers temporaires, avec accès au réseau.',
      grok: 'Moly approuve chaque demande de Grok : commandes, et modifications partout sur le disque.'
    }
  },
  chatText: {
    notice: 'Texte du chat {size} %',
    invalid: 'La taille du texte du chat va de {min} % à {max} %, par paliers de {step} %.'
  },
  status: {
    agentWorking: 'Agent au travail',
    backgroundTasks: {
      one: '{count} tâche en arrière-plan en cours',
      many: '{count} tâches en arrière-plan en cours'
    },
    waiting: 'À vous',
    error: 'Erreur',
    paused: 'En pause',
    done: 'Terminé',
    running: 'En cours',
    queued: 'En file',
    idle: 'Inactif',
    info: 'Information',
    warning: 'Avertissement',
    disconnected: 'Contact perdu'
  },
  newSession: {
    title: 'Nouvelle session dans « {task} »',
    separator: '·'
  },
  queue: {
    title: 'En file',
    label: 'Prompts en file d’attente',
    edit: 'Modifier le prompt en file',
    delete: 'Supprimer le prompt en file',
    up: 'Monter le prompt',
    down: 'Descendre le prompt',
    drag: 'Faire glisser pour réordonner le prompt',
    sendNow: 'Envoyer maintenant',
    messageHint: 'Attend votre prochain message',
    steer: 'Orienter',
    steerHint:
      'Envoyer dans le tour en cours. Claude en tient compte aussitôt : il arrête son étape actuelle et passe l’outil en cours en arrière-plan, sauf si une demande d’autorisation est ouverte.',
    save: 'Enregistrer',
    continue: 'Reprendre après l’interruption',
    spawn: 'Worktree auxiliaire',
    handoff: 'Passation'
  },
  chat: {
    toolRawName: 'Outil',
    toolCommands: 'Commandes : {commands}',
    toolInput: 'Entrée',
    toolResult: 'Résultat',
    toolError: 'Erreur',
    toolSession: 'Session',
    toolCalls: 'Appels',
    toolLastCall: 'Dernier appel sur {count}',
    toolNoResult: 'Aucun résultat',
    toolTitles: {
      list_sessions: 'A listé les sessions',
      read_session: 'A lu la session',
      send_message: 'A envoyé un message à',
      create_task: 'A créé la copie de travail',
      create_session: 'A créé la session',
      wait_for_session: 'En attente de',
      list_skills: 'A listé les compétences',
      skill_status: 'A lu l’état de la compétence',
      request_skill: 'A demandé la compétence',
      request_secret: 'A demandé des secrets',
      start_work: 'A commencé le travail',
      work_built: 'A terminé la réalisation',
      report_check: 'A transmis la vérification',
      report_fixes: 'A transmis les corrections',
      work_status: 'A lu l’état du travail',
      orchestrator_status: 'A lu l’état de l’orchestrateur',
      add_goal: 'A ajouté l’objectif',
      reprioritise: 'A changé la priorité de l’objectif',
      hold_goals: 'A mis des objectifs en pause',
      resume_goals: 'A repris des objectifs',
      put_aside_task: 'A mis la tâche de côté',
      cancel_goal: 'A annulé l’objectif',
      delete_goal: 'A supprimé l’objectif',
      resume_task: 'A repris la tâche',
      retry_task: 'A relancé la tâche',
      stop_full_run: 'A arrêté tous les tests',
      run_full_run: 'A lancé tous les tests',
      accept_task: 'A accepté la tâche',
      explain_goal: 'A expliqué l’objectif',
      explain_task: 'A expliqué la tâche',
      change_plan: 'A changé le plan',
      propose_pull_requests: 'A proposé des demandes de fusion',
      open_pull_requests: 'A ouvert des demandes de fusion',
      merge_pull_request: 'A fusionné la demande',
      fix_pull_request: 'A commencé à corriger la demande de fusion',
      change_setting: 'A changé le réglage',
      update_moly: 'A mis à jour Moly',
      submit_plan: 'A soumis le plan',
      give_to_orchestrator: 'A confié à l’orchestrateur',
      linear_read_issue: 'a lu',
      linear_image: 'a lu l’image',
      linear_team: 'a lu l’équipe',
      linear_find_issues: 'a cherché des tickets',
      linear_create_issue: 'a créé',
      linear_update_issue: 'a mis à jour',
      linear_comment: 'a commenté',
      linear_edit_comment: 'a modifié le commentaire',
      linear_delete_comment: 'a supprimé le commentaire',
      linear_relate: 'a lié des tickets',
      linear_unrelate: 'a supprimé le lien entre les tickets',
      linear_attach_link: 'a joint un lien à',
      moly_search: 'A cherché des commandes Moly',
      moly_read: 'A lu avec un script',
      moly_run: 'A lancé un script',
      failed: 'échec'
    },
    find: {
      label: 'Rechercher dans le chat',
      count: '{current} sur {total}',
      none: 'Aucun résultat',
      previous: 'Résultat précédent',
      next: 'Résultat suivant',
      close: 'Fermer la recherche'
    },
    fold: {
      earlier: { one: 'Plus tôt · {count} message', many: 'Plus tôt · {count} messages' },
      fold: 'Replier',
      clickToFold: 'Cliquer pour replier',
      range: '{from} – {to}',
      yesterday: 'Hier',
      events: { one: '{count} événement', many: '{count} événements' },
      messages: { one: '{count} message', many: '{count} messages' },
      stuck: {
        one: '{count} bloquée en vérification',
        many: '{count} bloquées en vérification'
      },
      days: { one: '{count} jour', many: '{count} jours' },
      busiest: 'Jour le plus chargé {day} : {count} fusionnées'
    },
    archivedBar: 'Cette session est archivée.',
    failed: {
      title: 'Impossible d’afficher ce chat',
      body: 'Le reste de Moly continue de fonctionner. Moly ne rouvrira pas ce chat d’elle-même après un redémarrage.',
      close: 'Fermer ce chat'
    },
    waitingForConnection: 'En attente de connexion',
    connectionRestored: 'Connexion rétablie. Le travail a repris automatiquement.',
    liveThinking: '{agent} réfléchit…',
    liveWriting: 'Rédaction d’une réponse…',
    liveCompacting: 'Compactage…',
    liveSwitching: 'Passage au compte {account}…',
    liveTool: 'Exécution : {title}',
    retryRateLimited: 'Limite atteinte · nouvelle tentative',
    retryBusy: 'Serveur occupé · nouvelle tentative',
    retryReconnecting: 'Connexion à {agent} perdue · nouvelle tentative',
    retryCount: '({attempt}/{max})',
    retryTitle: '{label} {count}',
    retryWaited: 'attente : {time}',
    reconnecting: 'Reconnexion…',
    starting: '{agent} démarre…',
    openImage: 'Ouvrir l’image',
    image: 'Image',
    openVideo: 'Agrandir la vidéo',
    video: 'Vidéo',
    audio: 'Audio',
    media: {
      kind: { image: 'l’image', video: 'la vidéo', audio: 'l’extrait audio' },
      loading: 'Chargement de {kind}…',
      failed: 'Impossible de télécharger {kind}.',
      tooLarge: 'Moly ne peut pas garder {kind} : le fichier est trop volumineux.',
      refused: 'Moly ne télécharge que depuis Higgsfield, elle n’a donc pas chargé {kind}.',
      unplayable: 'Impossible d’afficher {kind} ici.'
    },
    copyCode: 'Copier le code',
    copyCodeFailed: 'Impossible de copier le code',
    highlightFailed: 'Impossible de colorer le code',
    fileLinkMissing: 'Le fichier lié n’existe pas',
    openLinkFailed: 'Impossible d’ouvrir le lien dans votre navigateur',
    openedUncheckedInBuiltInBrowser:
      'Moly n’a pas pu vérifier {app}, le lien s’est donc ouvert dans {browser}',
    openedInBuiltInBrowser:
      'Moly n’ouvre pas les liens dans {app}, celui-ci s’est donc ouvert dans {browser}',
    permissionsFallback:
      '{agent} ne peut pas utiliser « {wanted} » : {reason}. Cette session fonctionne en « {mode} ». {modeLine}',
    permissionsReasonModel: 'ce modèle ne le prend pas en charge',
    permissionsReasonUnlisted: 'ce mode n’est pas proposé dans cette session',
    permissionsReasonGrok: 'il n’a pas son propre relecteur',
    permissionsNextTurn: '{agent} passe en « {mode} » à la fin du tour en cours.',
    compactStopped: 'Compactage intelligent arrêté',
    compactFailed: 'Échec du compactage intelligent',
    compactFallback: 'Compactage intelligent · exécution du /compact propre à {agent}…',
    handoverWriting: 'Compactage intelligent · rédaction de la passation…',
    handoverWritten: 'Passation rédigée',
    openNewSession: 'Ouvrir la nouvelle session',
    continuedHereLine: 'Travail repris dans le worktree',
    addedContextLine: 'Moly a ajouté une note à votre message',
    continuedLine: 'Suite de la session précédente',
    restartedLine: 'Moly a redémarré et demandé de continuer',
    reopenedLine: 'Moly a été rouverte et a demandé de continuer',
    switchedLine: 'Moly a changé de compte et demandé de continuer',
    updatedLine: 'Moly a arrêté l’agent pour une mise à jour et demandé de continuer',
    limitResetLine: 'La limite s’est réinitialisée et Moly a demandé de continuer',
    askedToContinueLine: 'Moly a demandé de continuer',
    waitMovedOnLine: 'Un élément vous attend, Moly a donc demandé de passer à la suite',
    handoffRequestedLine: 'Moly a demandé une passation',
    transferRequestedLine: 'Moly a confié le travail à cet agent',
    adapterNotice: '{title} : {description}',
    tasksStopped: {
      one: 'Vous avez arrêté {count} tâche en arrière-plan',
      many: 'Vous avez arrêté {count} tâches en arrière-plan'
    },
    tasksStoppedByAccountSwitch: {
      one: 'Moly a arrêté {count} tâche en arrière-plan pour changer de compte',
      many: 'Moly a arrêté {count} tâches en arrière-plan pour changer de compte'
    },
    tasksStoppedByRestart: {
      one: 'Moly a redémarré et arrêté {count} tâche en arrière-plan',
      many: 'Moly a redémarré et arrêté {count} tâches en arrière-plan'
    },
    tasksStoppedByUpdate: {
      one: 'Moly a arrêté {count} tâche en arrière-plan pour une mise à jour',
      many: 'Moly a arrêté {count} tâches en arrière-plan pour une mise à jour'
    },
    movedToUpdate: 'Cette session utilise maintenant {agent} {version}',
    backgroundStopped: 'Travail arrêté : {work}',
    stoppedFromSession: 'Arrêt demandé depuis la session « {name} »',
    viewHandover: 'Voir la passation',
    compactingLine: '{agent} compacte son contexte.',
    compactLine: 'Passation demandée à {agent} pour que le travail continue.',
    appPrompt: 'a envoyé ceci pour poursuivre le travail dans le worktree',
    handoffAppPrompt: 'a envoyé ceci pour demander une passation',
    transferAppPrompt: 'a envoyé ceci pour confier le travail à cet agent',
    transcript: 'Conversation',
    copyReply: 'Copier',
    giveToOrchestrator: 'Confier à l’orchestrateur',
    givenToOrchestrator: 'Confié à l’orchestrateur',
    turnDuration: 'en {duration}',
    messageDate: '{day} {month} à {time}',
    you: 'Vous',
    askedAbout: 'Vous avez posé une question sur « {name} »',
    thinking: 'Réflexion',
    fromSession: 'Envoyé par',
    queuedMessage: '{label} · {text}',
    sessionPreview: '· {text}',
    railSender: 'Envoyé par {sender}',
    railPlace: '{index} sur {count}',
    toolInterrupted: 'Interrompu',
    steps: { one: '{count} étape', many: '{count} étapes' },
    stepsSummary: '{steps} · {duration}',
    composerLabel: 'Message',
    hiddenRemoved: {
      one: '{count} caractère caché supprimé',
      many: '{count} caractères cachés supprimés'
    },
    hiddenKinds: {
      tag: 'balises Unicode',
      direction: 'contrôles de direction du texte',
      'zero-width': 'caractères de largeur nulle',
      'variation-selector': 'sélecteurs de variante isolés',
      control: 'caractères de contrôle',
      other: 'remplissages invisibles'
    },
    hiddenDismiss: 'Ignorer',
    skillMenu: 'Compétences',
    skillMenuNone: 'Aucune compétence n’est activée ici.',
    skillMenuOpen: 'Ouvrir cet emplacement dans Compétences',
    placeholder: 'Répondre à {agent}',
    denyPlaceholder: 'Écrivez à {agent} pourquoi vous refusez',
    send: 'Envoyer',
    stop: 'Arrêter',
    anotherAgent:
      '{name} travaille aussi dans le dossier de ce worktree et peut modifier les mêmes fichiers.',
    errorTitle: 'Session arrêtée',
    notStartedTitle: '{agent} n’a pas démarré',
    failedTurn: {
      resend: { title: 'Non remis à {agent}', action: 'Renvoyer', busy: 'Renvoi…' },
      continue: {
        title: '{agent} s’est arrêté en cours de route',
        action: 'Continuer',
        busy: 'Reprise…'
      }
    },
    copyPath: 'Copier le chemin',
    mcpSkipped: '{name} : {reason} — serveur non démarré',
    secretMissing: 'Démarré sans le secret du projet {name} : {reason}',
    secretNoValue: 'aucune valeur enregistrée',
    isolationRefused:
      'Refusé : « {title} » touche aux fichiers de connexion ou au Trousseau, tenus à l’écart de cette session',
    outputTruncated: '… sortie antérieure tronquée',
    imagesHidden: 'Non affichées : {count} (type non pris en charge ou trop volumineuses)'
  },
  session: {
    defaultName: 'Nouvelle session',
    rename: 'Renommer la session',
    nameField: 'Nom de la session',
    clearName: 'Effacer le nom',
    nameTooLong: 'Le nom d’une session compte au plus {max} caractères',
    nameUnreadable:
      'Le nom d’une session ne peut pas contenir de caractères de contrôle ou de direction du texte'
  },
  header: {
    copied: 'Copié',
    copyFailed: 'Impossible de copier. Réessayez.',
    context: 'Contexte',
    noContext: '—',
    percent: '{percent} %',
    compact: 'Compactage intelligent',
    acpSession: 'Session ACP {id}',
    restart: 'Redémarrer la session',
    restartTitle: 'Les réglages ont changé depuis le début de cette session',
    signInWait: 'En attente de connexion'
  },
  permission: {
    label: 'Demande d’autorisation',
    title: '{agent} demande une autorisation',
    runTitle: '{agent} veut exécuter une commande',
    sessionAgent: '{session} ({agent})',
    helperTitle: 'Le sous-agent {helper} demande une autorisation',
    helperRunTitle: 'Le sous-agent {helper} veut exécuter une commande',
    prompt: '$',
    allow: 'Autoriser',
    allowKey: 'A',
    alwaysAllow: {
      claude: 'Toujours autoriser {title} dans ce projet',
      codex: 'Toujours autoriser {title} dans toutes les sessions Codex',
      grok: 'Toujours autoriser {title} dans toutes les sessions Grok'
    },
    alwaysAllowPlain: {
      claude: 'Toujours autoriser dans ce projet',
      codex: 'Toujours autoriser dans toutes les sessions Codex',
      grok: 'Toujours autoriser dans toutes les sessions Grok'
    },
    deny: 'Refuser',
    denyKey: 'D',
    hint: 'ou écrivez à {agent} pourquoi',
    spaceMode: '{space} est en « {mode} »',
    spaceModeRunning: 'cette session fonctionne en « {running} »',
    change: 'Changer',
    thisSpace: 'Cet espace'
  },
  model: {
    label: 'Modèle et effort',
    search: 'Rechercher un modèle',
    noMatch: 'Aucun modèle ne correspond',
    effort: 'Effort',
    fast: 'Mode rapide',
    fastUnavailable: 'Indisponible pour {model}'
  },
  quickReplies: {
    secretRestart: 'L’agent a posé une question secrète qui doit être reposée.',
    elsewhere: 'Autre chose ? Écrivez-le ci-dessous',
    hint: '↑↓ pour naviguer · Échap pour replier',
    collapse: 'Replier la question',
    summary: {
      one: '{agent} demande · {count} option',
      many: '{agent} demande · {count} options'
    },
    preparing: 'Préparation des réponses',
    recommended: 'Recommandée',
    secretAnswer:
      'Votre prochain message répond à cette question et n’est pas conservé dans l’historique.',
    stale: 'Cette question n’attend plus de réponse.',
    submit: 'Envoyer {count}',
    submitNone: 'Envoyer'
  },
  images: {
    attach: 'Joindre des images',
    remove: 'Retirer l’image',
    thumbnail: 'Image jointe',
    chip: 'Image #{number}',
    number: '#{number}',
    preparing: 'Préparation de l’image',
    count: { one: '{count} image', many: '{count} images' },
    answerSent: { one: '{count} image envoyée', many: '{count} images envoyées' },
    answerSentWhy: 'avec votre réponse',
    answerWaiting: { one: '{count} image en attente', many: '{count} images en attente' },
    answerWaitingWhy: 'jusqu’à la fin de ce tour',
    converting: 'Attendez que les images soient prêtes, puis envoyez.',
    unsupportedType: 'Seules les images PNG, JPEG, GIF et WebP peuvent être jointes.',
    unreadable: 'Impossible de lire cette image.',
    sourceTooLarge:
      'Cette image est trop volumineuse pour être jointe (plus de 32 Mo ou 32 mégapixels).',
    tooLarge:
      'Cette image reste trop volumineuse après réduction. Recadrez-la et joignez-la de nouveau.',
    gifTooLarge:
      'Les GIF sont envoyés tels quels : ils doivent faire au plus 2 000 px de côté et 3,75 Mo.',
    tooMany: 'Un message peut contenir au plus 20 images.',
    messageTooLarge: 'Ces images dépassent 20 Mo au total. Retirez-en quelques-unes, puis envoyez.',
    offer: {
      title: 'Capture d’écran dans le presse-papiers',
      size: '{width} × {height} px',
      attach: 'Joindre',
      dismiss: 'Ne pas proposer cette capture'
    }
  },
  frontend: {
    toggle: 'Frontend',
    title: 'Repères Frontend',
    select: 'Sélectionner',
    selectHint:
      'Un clic repère un élément. Maj+clic ajoute au dernier repère, Maj+glisser repère une zone, ↑↓ choisissent le parent ou l’enfant, Entrée repère, Échap quitte.',
    empty:
      'Aucun repère pour l’instant. Activez « Sélectionner » pour cliquer sur un élément ou Maj+glisser sur une zone, ou repérez toute la page.',
    pin: 'Repère {n}',
    removePin: 'Retirer le repère {n}',
    clear: 'Effacer les repères',
    notOnPage: 'Absent de cette page',
    unreadable: 'La page a envoyé une sélection que Moly n’a pas pu lire',
    unreadableReply: 'La page a envoyé une réponse que Moly n’a pas pu lire',
    pageChanged: 'La page a changé avant de répondre. Réessayez.',
    pageStalled:
      'La page ne répond plus. « Sélectionner » refonctionnera après le rechargement de la page.',
    tooManyPins: 'Au plus {max} repères par worktree',
    tooManyElements: 'Un repère contient au plus {max} éléments',
    noPreview: 'Ouvrez d’abord une page dans l’aperçu',
    findingSource: 'Recherche du code source…',
    unverified: '(non vérifié)',
    noSource: 'Code source introuvable. L’agent reçoit le sélecteur.',
    servedElsewhere: 'Cette page est servie depuis {dir}, pas depuis ce worktree.',
    ambiguousSource: 'Plusieurs fichiers correspondent à {path}. L’agent reçoit le sélecteur.',
    noSourceMap: 'Aucune source map à l’adresse {url}',
    unreadableSourceMap: 'Impossible de lire la source map à l’adresse {url}',
    sourceStale:
      'La page s’est rechargée avant que son code source soit trouvé. Choisissez de nouveau l’élément.',
    sharedComponent: 'Composant partagé {component}, {places} emplacements',
    sharedUnknown: 'Peut-être un composant partagé ; impossible de compter ses emplacements',
    producers: {
      one: '{count} élément produit par cette ligne',
      many: '{count} éléments produits par cette ligne'
    },
    sourceOtherOrigin: 'Moly ne lit les sources que depuis l’origine même de l’aperçu',
    sourceTooLarge: '{url} dépasse {max} Mio',
    sourceStatus: '{url} a répondu {status}',
    sourceTimeout: '{url} n’a pas répondu en {seconds} s',
    sourceUnreachable: 'Impossible de joindre {url}',
    wholePage: 'Page entière',
    areaRow: '{element} · {summary}',
    pageRow: 'Page entière · {route} · {title}',
    pageComponent: 'Composant {component}',
    cropChip: 'Recadrage',
    snapshotChip: 'Instantané',
    cropFailed: 'Impossible de mesurer la zone, elle n’a donc pas de recadrage',
    cropResized:
      'L’aperçu n’a cessé de se redimensionner, la zone n’a donc pas de recadrage. Repérez-la de nouveau.',
    cropStale: 'La page s’est rechargée avant le recadrage. Repérez la zone de nouveau.',
    captureMissing:
      'Le repère {n} n’a pas d’image, car sa capture a échoué. Refaites-le ou retirez-le.',
    freeze: 'Figer',
    freezeHint:
      'Fige les animations et les états de survol. F l’active ou le désactive quand « Sélectionner » ou un outil de dessin est actif.',
    notHeld: 'Impossible de figer : {items}',
    skip: {
      crossOriginStylesheet: {
        one: '{count} feuille de style d’une autre origine',
        many: '{count} feuilles de style d’autres origines'
      },
      iframe: { one: '{count} iframe', many: '{count} iframes' },
      hoverRule: { one: '{count} règle de survol', many: '{count} règles de survol' },
      timerDrivenAnimation: 'animation pilotée par minuteur'
    },
    drawArrow: 'Flèche',
    drawOutline: 'Contour',
    drawHint: 'Faites glisser pour dessiner sur le repère actif. Échap quitte.',
    drawOnPin: 'Dessiner sur le repère {n}',
    drawingsChip: 'Dessins ×{count}',
    send: 'Envoyer',
    sending: 'Envoi…',
    note: 'Note pour le repère {n}',
    notePlaceholder: 'Que faut-il changer ? Collez ou déposez des images.',
    tooManyBatchPins: 'Un lot contient au plus {max} repères',
    tooManyBatchImages: 'Un lot contient au plus {max} images ({count} actuellement)',
    pinGone: 'Un repère a été retiré avant son envoi. Renvoyez.',
    pinChanged: 'Un repère a été modifié pendant son envoi. Renvoyez.',
    editWhileSending: 'Les repères ne peuvent pas être modifiés pendant leur envoi.',
    nothingToSend: 'Repérez quelque chose à envoyer',
    pinSending: 'Ces repères sont déjà en cours d’envoi',
    batchTooLarge:
      'Ces repères décrivent une trop grande partie de la page pour un seul lot. Envoyez-en moins à la fois.',
    queuedCount: '{count} en file',
    replies: 'Réponses',
    files: { one: '{count} fichier', many: '{count} fichiers' },
    revert: 'Annuler',
    revertWith: 'Annuler (avec les modifications faites par {labels})',
    reverted: 'Annulé',
    tooManyFiles: 'Trop de fichiers à annuler ({count})',
    notCovered: 'Non couverts : {paths}',
    noReply: 'Aucune réponse',
    checkpointFailed: 'Impossible d’enregistrer un point de contrôle avant le lot : {message}',
    revertConflict: 'Ces fichiers ont changé après le lot, rien n’a donc été annulé : {files}',
    interrupted: 'L’app s’est fermée pendant ce lot',
    turnGone: 'Ce lot ne figure plus dans la liste',
    turnNotRevertable: 'Ce lot ne peut pas être annulé',
    restoreConflict:
      'Ces fichiers ont changé après la dernière réponse, rien n’a donc été restauré : {files}',
    nothingToRestore: 'Les fichiers correspondent déjà à ce point',
    notARestore: 'Ce n’est pas une restauration',
    undoRestoreConflict:
      'Ces fichiers ont changé après la restauration, elle n’a donc pas été annulée : {files}',
    consoleErrors: 'Erreurs de console',
    consoleEditErrors: 'Erreurs de console après la modification',
    noConsoleErrors: 'Aucune erreur de console à envoyer',
    sendConsoleErrors: 'Envoyer à l’agent',
    dismissConsoleErrors: 'Ignorer'
  },
  rewind: {
    restore: 'Restaurer les fichiers',
    fork: 'Bifurquer d’ici',
    files: { one: '{count} fichier', many: '{count} fichiers' },
    running: 'En cours. Disponible quand cette réponse sera finie',
    busy: 'La restauration attend que {chats} ait fini',
    noPointFailed: 'Pas de point de restauration : {reason}',
    noPointDropped:
      'Pas de point de restauration : seules les {count} dernières réponses sont gardées',
    noPointNone: 'Aucun point de restauration n’a été enregistré pour cette réponse',
    undone: 'Annulée',
    restoreTitle: 'Remettre les fichiers comme avant cette réponse ?',
    undoes: 'Annule cette réponse et toutes les suivantes',
    edited: 'Revient en arrière',
    created: 'Supprimé',
    deleted: 'Revient',
    more: { one: 'et {count} autre fichier', many: 'et {count} autres fichiers' },
    otherChats: 'Annule aussi le travail de {chats}',
    safe: 'Votre historique git, vos modifications indexées et vos branches ne sont pas touchés. Moly garde une copie de secours pour que vous puissiez annuler.',
    restoreCount: { one: 'Restaurer {count} fichier', many: 'Restaurer {count} fichiers' },
    restoring: 'Restauration…',
    nothing: 'Les fichiers sont déjà comme avant cette réponse.',
    loading: 'Vérification des fichiers…',
    blockedTitle: {
      one: 'Restauration impossible : vous avez modifié {count} fichier',
      many: 'Restauration impossible : vous avez modifié {count} fichiers'
    },
    blockedBody:
      'Vous avez modifié ces fichiers après la réponse ; revenir en arrière perdrait vos changements. Rien n’a été touché.',
    blockedRow: 'Vous avez modifié ce fichier',
    blockedHint: 'Annulez votre changement ou mettez le fichier de côté, puis réessayez.',
    blocks: { one: '{count} fichier bloque', many: '{count} fichiers bloquent' },
    changingFiles: 'Fichiers qui changent',
    blockingFiles: 'Fichiers qui bloquent la restauration',
    forkBodyQuote:
      'Ouvre un nouveau chat à côté de celui-ci, qui se souvient de la conversation jusqu’à « {quote} ». Ce chat reste tel quel.',
    forkName: 'Bifurcation de {name}',
    forkedFrom: 'Bifurqué depuis « {name} ». Ce chat est resté tel quel.',
    newChat: 'Nouveau chat : « {name} »',
    forkTitle: 'Revenir à cette réponse',
    forkBody:
      'Ouvre un nouveau chat à côté de celui-ci, qui se souvient de la conversation jusqu’à cette réponse. Ce chat reste tel quel.',
    withFiles: 'Restaurer aussi les fichiers',
    withFilesOn: 'Activé : les fichiers reviennent comme avant cette réponse.',
    withFilesOff: 'Désactivé : les fichiers restent tels quels.',
    on: 'Oui',
    off: 'Non',
    forkCta: 'Bifurquer',
    forkRestoreCta: {
      one: 'Bifurquer et restaurer {count} fichier',
      many: 'Bifurquer et restaurer {count} fichiers'
    },
    openFork: 'Ouvrir le nouveau chat',
    forking: 'Bifurcation…',
    forkedNotRestored:
      'Le nouveau chat a été créé, mais les fichiers n’ont pas été restaurés : {message}',
    restored: 'Les fichiers sont revenus comme avant cette réponse',
    thisReply: 'cette réponse',
    laterToo: {
      one: 'cette réponse et {count} suivante',
      many: 'cette réponse et {count} suivantes'
    },
    undo: 'Annuler',
    undoing: 'Annulation…'
  },
  folderAccess: {
    refused: 'macOS a bloqué l’accès à votre dossier {folder}',
    refusedAllFiles: 'macOS a bloqué l’accès complet au disque',
    askedAgain:
      'macOS redemandera la prochaine fois que l’agent ouvrira votre dossier {folder}. Cliquez sur Autoriser.',
    stillRefused:
      'macOS bloque toujours l’accès à votre dossier {folder}. Autorisez-le dans Réglages Système › Confidentialité et sécurité › Fichiers et dossiers.',
    openSettings: 'Ouvrir les réglages',
    askAgain: 'Redemander',
    openSettingsFailed:
      'Impossible d’ouvrir les Réglages Système. Ouvrez-les depuis le menu Apple, puis allez dans Confidentialité et sécurité.',
    askAgainFailed:
      'macOS n’a pas réinitialisé l’accès à votre dossier {folder}, il ne redemandera donc pas. Autorisez-le dans les Réglages Système.',
    askAgainNotOffered:
      'Redemander ne fonctionne que pour les dossiers Bureau, Documents et Téléchargements.',
    noticeGone: 'Cet avis n’est plus dans la conversation.',
    folders: {
      Desktop: 'Bureau',
      Documents: 'Documents',
      Downloads: 'Téléchargements'
    }
  }
}
