import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const accountsAndSettings: Pick<Translation<'fr'>, KeysOf<'accounts-and-settings'>> = {
  apps: {
    title: 'Apps sur ce Mac',
    enable: 'Autoriser les apps de ce Mac à utiliser Moly',
    description:
      'Les apps connectées peuvent lire et modifier le travail dans l’espace choisi tant que Moly est en cours d’exécution.',
    on: 'Activé',
    off: 'Désactivé',
    claude: 'App Claude',
    chatgpt: 'ChatGPT',
    connectClaude: 'Connecter l’app Claude',
    connectChatgpt: 'Connecter ChatGPT',
    space: 'Espace',
    noSpaces: 'Créez un espace avant de connecter une app.',
    connections: 'Apps connectées',
    empty: 'Aucune app connectée pour le moment.',
    never: 'Aucun appel pour le moment',
    lastCalled: 'Dernier appel : {time}',
    disconnectedSpace: 'Cet espace n’existe plus',
    disconnect: 'Déconnecter',
    ready: 'Prêt à coller',
    claudeInstructions:
      'Dans l’app Claude, ouvrez Réglages → Développeur → Modifier la configuration. Ajoutez l’entrée moly à mcpServers dans claude_desktop_config.json, puis redémarrez l’app Claude.',
    chatgptInstructions:
      'Dans ChatGPT, ouvrez Réglages → Serveurs MCP → Ajouter un serveur → STDIO. Utilisez les champs command, args et env ci-dessous.',
    once: 'Ce bloc contient votre jeton et ne s’affiche qu’une seule fois. Enregistrez-le maintenant. Si vous le perdez, déconnectez l’app et reconnectez-la.',
    copy: 'Copier le bloc de configuration',
    copied: 'Copié',
    dismiss: 'Terminé',
    saveFailed: 'Impossible d’enregistrer l’accès des apps. Réessayez.',
    connectFailed: 'Impossible de connecter l’app. Réessayez.',
    disconnectFailed: 'Impossible d’enregistrer la déconnexion. Réessayez.',
    copyFailed:
      'Impossible de copier le bloc de configuration. Sélectionnez-le et copiez-le manuellement.',
    disabledError: 'Activez l’accès des apps sur ce Mac avant de connecter une app.',
    spaceMissing: 'Cet espace n’existe plus. Choisissez-en un autre.',
    working: 'Enregistrement…'
  },

  outsideApps: {
    bridgeOpenMoly:
      'Ouvrez Moly sur ce Mac et activez les applications connectées dans les réglages, puis réessayez.',
    bridgeReconnect:
      'Reconnectez cette application dans les réglages de Moly et copiez son nouveau jeton.',
    bridgeTimeout: 'Moly a mis trop de temps à répondre. Essayez un script plus court.',
    bridgeConfiguration:
      'Copiez la configuration de connexion complète depuis les réglages de Moly, puis réessayez.',
    bridgeParseError: 'L’application a envoyé du JSON non valide.',
    bridgeInvalidRequest: 'L’application a envoyé une requête MCP non valide.',
    addressFailed:
      'Les apps connectées ne trouvent pas Moly : l’enregistrement de son adresse a échoué ({error}). Désactivez puis réactivez Apps dans les réglages.'
  },
  limits: {
    startWindow: 'Démarrer automatiquement la limite de 5 heures',
    autoStartSummary:
      'Quand la limite de 5 heures se réinitialise, Moly envoie un tout petit message avec le modèle le moins cher pour que les 5 heures suivantes commencent à compter pendant que personne ne travaille. Désactivez-le compte par compte ci-dessous.',
    cadence:
      'L’utilisation est lue toutes les {read} min ; après un échec, de nouveau dans {retries} min, puis toutes les {read} min. La connexion est vérifiée toutes les {check} min.',
    andJoin: '{list} et {last}',
    startWindowForNewAccounts: 'Activé pour les nouveaux comptes',
    nextStart: 'Prochain démarrage à {time}',
    nextStartNow: 'Prochain démarrage maintenant',
    nextStartUnreadable: 'Prochain démarrage dès que l’utilisation pourra être lue',
    percentOnly: '{percent} %',
    staleRow: '{text} · {asOf}',
    failureNextTry: '{why} {nextTry}.',
    autoStartStatus: '· {text}',
    usedResets: '{percent} % · réinitialisation : {time}',
    notStarted: '{percent} % · non démarrée',
    readAgo: 'lu il y a {age}',
    readNow: 'lu à l’instant',
    nextTry: 'Prochain essai dans {time}',
    tryingNow: 'Essai en cours',
    minutes: '{count} min',
    windowStarted: 'Démarrée à {started} · réinitialisation : {reset}',
    windowStartFailed:
      'Impossible de démarrer la limite de 5 heures. Désactivez puis réactivez l’interrupteur pour réessayer.',
    button: 'Limites',
    hint: {
      allRoom: 'tous les comptes ont de la marge',
      rests: '{account} se repose jusqu’à {time}, Moly utilise {inUse}',
      restsUndated: '{account} se repose, Moly utilise {inUse}',
      lastRoom: 'dernier compte avec de la marge',
      allPastLow: 'tous les comptes avec de la marge sont à {percent} % ou plus',
      lowPercent: '{agent} manque de marge : {why} ({account}, {percent} %)',
      low: '{agent} manque de marge : {why} ({account})',
      blocked: '{agent} bloqué jusqu’à {time} — plus aucun compte',
      blockedUndated: '{agent} bloqué — plus aucun compte'
    },
    popoverTitle: 'Limites dans {space}',
    openSettings: 'Réglages →',
    noAccounts: 'Aucun compte dans cet espace.',
    rowMenu: 'Actions : {account}',
    moveSessions: 'Déplacer les sessions',
    noSessionsToMove: 'Aucune session en cours à déplacer',
    openClaudeUsage: "Ouvrir l'utilisation de Claude",
    grokSpend: '{cost} cette semaine',
    shortWindow: {
      fiveHour: '5 heures',
      weekly: 'Semaine'
    },
    noPercent: '—',
    reachedReset: 'Limite atteinte · réinitialisation : {time}',
    resetAt: 'Réinitialisation : {time} · non démarrée',
    windowLine: '{window} : {state}',
    unavailable: 'Utilisation indisponible',
    noFiveHour: 'Codex n’a pas de fenêtre de 5 heures',
    cost: '${amount}',
    fiveHour: '5 h : {percent} % utilisés',
    weekly: 'semaine : {percent} % utilisés',
    resets: 'réinitialisation : {time}',
    asOf: 'relevé à {time}',
    switch: 'Changer de compte',
    switchTo: 'Passer à',
    summary: '(reprend à partir d’un résumé)',
    noAlternate: 'Aucun autre compte {vendor} vers lequel changer',
    addToProject: 'Ajoutez un compte {vendor} à ce projet pour pouvoir changer',
    addToSpace: 'Ajoutez un compte {vendor} à cet espace pour pouvoir changer',
    reached: 'Limite atteinte',
    hit: '{agent} a atteint sa {window}. Réinitialisation : {time}.',
    estimated: ' (estimation)',
    window: {
      fiveHour: 'limite de 5 heures',
      weekly: 'limite hebdomadaire',
      usage: 'limite d’utilisation'
    },
    modelWeeklyLimit: 'limite hebdomadaire {model}',
    continue: 'Continuer maintenant',
    handoff: 'Passer la main à un autre agent',
    handoffTo: 'Passer la main à {agent}',
    autoContinue: 'Continuer automatiquement quand les limites se réinitialisent',
    pausedContinue: 'En pause — reprend à {time}',
    pausedReset: 'En pause — réinitialisation de la limite : {time}',
    table: {
      label: 'Limites de tous les comptes',
      account: 'Compte',
      reset: 'Réinitialisation',
      spaces: 'Espaces',
      meter: '{account} · {window}',
      resetsIn: 'réinitialisation dans {time}',
      empty: '—',
      none: 'Aucun compte d’agent pour l’instant.'
    },
    cell: {
      countdown: 'dans {time}',
      back: '⏸ retour à {time}'
    },
    model: { fable: 'Fable', opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku' },
    modelWeekly: '{model} · semaine',
    tone: { room: 'Marge', near: 'Presque', full: 'Épuisé' },
    frozenTag: {
      until: '❄ jusqu’à {time}',
      plain: '❄ gelé'
    },
    freeze: {
      action: 'Geler',
      unfreeze: 'Dégeler',
      periodLabel: 'Geler jusqu’à',
      scopeLabel: 'Geler dans',
      untilReset: 'Jusqu’à la réinitialisation hebdomadaire · {time}',
      untilUnfrozen: 'Jusqu’à ce que je le dégèle',
      thisSpace: 'Cet espace',
      allSpaces: 'Tous les espaces',
      confirm: 'Geler le compte',
      frozen: 'Gelé',
      accountFrozen: 'Compte gelé : {label}',
      allFrozen: 'Tous les comptes {agent} de cet espace sont gelés',
      moveTitle: 'Déplacer les sessions en cours',
      moveQuestion: {
        one: 'Déplacer {count} session vers {label} ({percent} % restants) ?',
        many: 'Déplacer {count} sessions vers {label} ({percent} % restants) ?'
      },
      moveUnknownLeft: {
        one: 'Déplacer {count} session vers {label} ?',
        many: 'Déplacer {count} sessions vers {label} ?'
      },
      move: 'Déplacer',
      chooseAnother: 'Choisir un autre',
      keep: 'Les garder',
      moveTo: 'Déplacer vers {label}',
      noOther:
        'Aucun autre compte {vendor} vers lequel déplacer les sessions. Elles restent sur celui-ci.',
      moveFailed: 'Impossible de déplacer toutes les sessions : {message}'
    },
    historyReadFailed:
      'Impossible de lire l’historique des limites enregistré ({code}). Les nouvelles mesures ne sont conservées que jusqu’au redémarrage de Moly ; le fichier enregistré reste inchangé.',
    historyWriteFailed:
      'Impossible d’enregistrer l’historique des limites ({code}). Nouvel essai à venir.',
    history: {
      summary: {
        one: '{account} : utilisation des limites sur le dernier {count} jour. {lines}',
        many: '{account} : utilisation des limites sur les {count} derniers jours. {lines}'
      },
      empty: {
        one: 'Aucune lecture sur le dernier {count} jour pour l’instant.',
        many: 'Aucune lecture sur les {count} derniers jours pour l’instant.'
      },
      daysAgo: { one: 'il y a {count} jour', many: 'il y a {count} jours' },
      line: '{label} {value}',
      modelWeek: 'Semaine · {model}',
      end: 'maintenant',
      noValue: '–',
      readFailed: 'Impossible de lire l’historique des limites : {message}'
    },
    short: {
      fiveHour: '5 h',
      weekly: 'Semaine'
    },
    account: '{vendor} ({label})',
    pace: 'Fenêtre écoulée : {percent} %',
    used: '{percent} % utilisés'
  },
  isolation: {
    launcherPathUnsupported:
      'Moly ne peut pas écrire ses protections de commandes : les fichiers de commandes Windows ne peuvent pas contenir le chemin {path}. Installez Moly sur le même lecteur que votre dossier utilisateur, dans un dossier dont le chemin ne contient que des lettres latines sans accents, des chiffres, des espaces et une ponctuation courante, et aucun guillemet.',
    installFailed: 'Impossible d’installer les protections de la session : {message}'
  },
  strict: {
    linkInvalid: 'Saisissez un chemin dans votre dossier personnel, comme .nvm ou .config/mise',
    folderUnreadable:
      'Moly ne peut pas lire {path} et ne peut donc pas y chercher de liens vers des dossiers privés',
    linkMolylab: 'Le dossier de Moly n’est jamais partagé en mode strict',
    linkLibrary: 'Partagez un dossier dans Library, comme Library/Keychains, pas Library entier',
    linkStartupFile: 'Les fichiers de démarrage du shell ne sont jamais partagés en mode strict',
    homeImport:
      '{file} importe {path}, que les sessions strictes ne voient pas ; utilisez un chemin absolu',
    probeFailed: 'Impossible de vérifier les outils dans {shell} : {message}'
  },
  config: {
    title: 'Compétences',
    vendors: 'Agent',
    scopes: 'Portées de configuration',
    loading: 'Chargement de la configuration…',
    loadFailed: 'Impossible de charger la configuration de l’agent. Réessayez.',
    enabled: 'Activé',
    disabled: 'Désactivé',
    empty: 'Rien à afficher dans cette portée.',
    pluginNote:
      'Les plugins ne sont pas copiés dans la v1. Leurs données sont partagées, sauf si l’espace a sa propre configuration.',
    groups: {
      skill: 'Compétences',
      agent: 'Agents',
      command: 'Commandes',
      plugin: 'Plugins',
      hook: 'Hooks',
      mcp: 'Serveurs MCP',
      setting: 'Réglages',
      claudemd: 'CLAUDE.md',
      agentsmd: 'AGENTS.md'
    },
    baseLabel: 'Tous les espaces',
    unknownScope: 'Cette portée de configuration n’existe plus',
    notFile: '{path} n’est pas un fichier ordinaire',
    tooLarge: '{path} dépasse {limit}',
    unreadable: 'Impossible de lire {path} ({code})',
    notObject: '{path} n’est pas un objet JSON',
    malformed: 'Impossible d’analyser {path}',
    badFrontmatter: 'Le front matter de {path} n’est pas du YAML valide',
    badServer: 'Le serveur MCP {name} dans {path} n’est pas un objet',
    badHooks: 'Les hooks pour {name} dans {path} n’ont pas la forme attendue'
  },
  isolatedSpace: {
    accountShared:
      'Le compte {label} est aussi utilisé par l’espace {space}. Les espaces stricts ou avec leur propre configuration ont besoin de comptes qu’aucun autre espace n’utilise — ajoutez de nouveau l’abonnement comme nouveau compte.',
    foreignHistory:
      'Le compte {label} contient déjà l’historique d’autres espaces. Ajoutez un nouveau compte pour cet espace.',
    noAccount:
      'Les espaces stricts ou avec leur propre configuration ont besoin de leur propre compte {vendor}. Ajoutez-en un dans les réglages de l’espace.',
    accountBusy:
      'Le compte {label} a des sessions en cours avec l’ancienne configuration ; redémarrez-les d’abord.',
    noOwnSet:
      'Le dossier de configuration propre à cet espace n’est pas prêt. Choisissez de nouveau « Ensemble personnel » dans les réglages de l’espace.'
  },
  spaceIsolation: {
    title: 'Isolation',
    lead: 'Dossier personnel dédié et, si vous le souhaitez, compétences, plugins et hooks dédiés. Ce n’est pas un bac à sable.',
    strictToggle: 'Mode strict',
    strictHelp:
      'Dossier personnel dédié aux agents ; les fichiers de démarrage du shell, les clés SSH et les connexions aux registres ne sont pas partagés. Nécessite des comptes créés pour cet espace.',
    probing: 'Vérification des outils dans le dossier personnel strict…',
    probeClean: 'Tous les outils vérifiés sont disponibles dans le dossier personnel strict.',
    missingTool: '{bin} n’est pas disponible dans le dossier personnel strict',
    share: 'Partager {hint}',
    noHint: 'Son dossier est hors de votre dossier personnel et ne peut pas être partagé.',
    skippedLink: 'Non partagé : {rel} ({reason})',
    skipped: {
      missing: 'introuvable',
      'never-shared': 'jamais partagé',
      invalid: 'non autorisé',
      loop: 'mène au dossier de Moly'
    },
    failed: 'Impossible de modifier l’isolation de cet espace. Réessayez.',
    configTitle: 'Compétences, plugins et hooks',
    configShared: 'Partagés',
    configOwn: 'Ensemble personnel',
    configSharedNote: 'Partagés : ils viennent de ~/.claude et ~/.codex.',
    configOwnNote: 'Personnel : cet espace garde son propre ensemble.',
    startFrom: 'Partir de',
    fromBase: 'Copie de la base',
    fromEmpty: 'Vide',
    linksTitle: 'Dossiers d’outils partagés en mode strict',
    linksHelp:
      'Dossiers de votre dossier personnel vers lesquels pointent les dossiers personnels stricts, comme .nvm ou .config/mise. S’applique aux sessions démarrées après la modification.',
    linkAdd: 'Ajouter un dossier',
    linkLabel: 'Dossier dans votre dossier personnel',
    remove: 'Retirer',
    linkRemove: 'Retirer {path}',
    strictNotOnWindows:
      'Le mode strict (un dossier personnel propre aux agents) n’est pas encore disponible sous Windows : il est construit à partir de fichiers de démarrage du shell macOS et de liens. Les comptes et les connexions restent séparés par espace.',
    strictTurnOff: 'Désactiver'
  },
  spaceAccounts: {
    title: 'Comptes',
    lead: 'Les sessions de cet espace n’utilisent que ces comptes et démarrent sur celui qui a le plus de marge. Moly refuse les commandes habituelles qui en changent, mais les agents tournent avec votre utilisateur Mac : rien n’empêche donc l’un d’eux de lire les connexions de vos autres espaces.',
    left: '{percent} % restants',
    notRead: 'pas encore lu',
    remove: 'Retirer {name} de cet espace',
    add: 'Ajouter',
    addTo: 'Ajouter un compte {agent}',
    signIn: 'Connecter un nouveau compte…',
    unknown: 'Compte inconnu',
    grok: 'Grok',
    github: 'GitHub',
    linear: 'Linear',
    jira: 'Jira',
    higgsfield: 'Higgsfield'
  },
  spaceCommits: {
    title: 'Commits',
    fromMac: 'Depuis votre Mac',
    sshKey: 'Clé SSH',
    choose: 'Choisir…'
  },
  spaceTools: {
    title: 'Actif dans cet espace',
    pluginsLine: 'Claude uniquement · {on} sur {total} actifs',
    pluginsNone: 'Claude uniquement · aucun installé',
    pluginsFailed: 'Impossible de lire les plugins : {error}',
    manage: 'Gérer',
    connected: 'Connecté · {account}',
    notConnected: 'Non connecté',
    prompts: 'Prompts',
    setUp: 'Configurer'
  },
  limitPause: {
    exhausted: 'Limite d’utilisation atteinte.',
    signIn: '{label} doit se reconnecter (Comptes).',
    signInSwitched: '{from} doit se reconnecter · reprise sur {to}',
    signInWaiting:
      '{label} doit se reconnecter. Le prompt sera renvoyé une fois la connexion faite.',
    hitContinue: '{agent} a atteint sa {window}. Reprise à {time}.',
    hitReset: '{agent} a atteint sa {window}. Réinitialisation à {time}.',
    resetNotice: 'Limite réinitialisée ; le travail reprend.',
    resumed: '{agent} reprend après la réinitialisation de la limite'
  },
  switching: {
    otherSessions: {
      one: '{count} autre session de cet espace est sur {account}.',
      many: '{count} autres sessions de cet espace sont sur {account}.'
    },
    switchThemToo: 'Les changer aussi',
    onlyThisOne: 'Celle-ci seulement',
    peersFailed: 'Impossible de changer toutes les sessions : {message}',
    codexFallback:
      'Codex n’a pas pu poursuivre ce chat sur le nouveau compte. Reprise dans une nouvelle session avec une passation ; les prompts en file d’attente ont été conservés.',
    codexHistoryUnavailable:
      'L’historique du fil Codex n’a pas pu être préparé sans risque pour une nouvelle tentative.',
    thresholdError: 'Saisissez une valeur de 0 à 100.',
    offer: '{from} a utilisé {percent}. Continuer sur {to} ?',
    switch: 'Changer',
    notNow: 'Pas maintenant',
    thresholdLabel: 'Seuil restant pour passer une session sur un autre compte',
    remaining: '% restants',
    automatic: 'Changer de compte automatiquement (même fournisseur)',
    threshold: 'Passé sur {to} ({from} à {percent} % d’utilisation).',
    exhausted: 'Passé sur {to} ({from} épuisé).',
    defaultLogin: '{vendor} (connexion par défaut)',
    alreadyOn: 'Déjà sur {label}.',
    notAssigned: 'Le compte {label} n’est pas attribué à cet espace',
    switched: 'Maintenant sur {label}.',
    continuing: 'Maintenant sur {label} · reprise',
    notification: 'Passé sur {label}',
    cancelled: 'Changement annulé : {message}',
    handedOff: 'Reprise dans une nouvelle session sur {label}.',
    noTarget:
      '{agent} ne peut pas s’exécuter dans cet espace. Ajoutez d’abord un compte {agent} dans les réglages de l’espace.',
    summaryUnfinished: 'Le tour de résumé pour la passation n’a pas abouti',
    stoppedAgent: 'L’agent ne s’est pas arrêté, Moly a donc arrêté son processus.',
    stopFailed:
      'Impossible d’arrêter le travail en cours : {message}. Le changement attend qu’il se termine.',
    workingTitle: 'Cette session travaille',
    workingQuestion: 'Arrêter le travail en cours et continuer sur {label} ?',
    notSwitched: {
      autoOff: 'Pas de changement : le changement automatique est désactivé (Réglages).',
      noOther: 'Pas de changement : aucun autre compte {agent} dans cet espace.',
      allExhausted: 'Pas de changement : les autres comptes {agent} sont aussi à leur limite.',
      frozen: 'Pas de changement : un compte {agent} avec de la marge est gelé.',
      needSignIn:
        'Pas de changement : un compte {agent} avec de la marge doit se reconnecter (Comptes).',
      failedRecently: 'Pas de changement : le passage sur un autre compte {agent} a échoué.',
      compareLimit:
        'Pas de changement : la comparaison utilise déjà autant de comptes que vous l’autorisez (Réglages › Comparer des agents).'
    }
  },
  identity: {
    title: 'Identité',
    source: 'Source : {field}',
    claudeAccountIds: 'Comptes Claude',
    codexAccountIds: 'Comptes Codex',
    grokAccountId: 'Compte Grok',
    grokNone: 'Aucun',
    githubAccountId: 'Compte GitHub',
    commitName: 'Nom des commits',
    commitEmail: 'E-mail des commits',
    sshKeyPath: 'Clé privée SSH',
    pickKey: 'Choisir une clé privée',
    inherit: 'Hériter ({value})',
    override: 'Utiliser une valeur',
    default: 'Connexion par défaut',
    unset: 'Non défini',
    addAccount: 'Ajouter un compte',
    up: 'Monter {name}',
    remove: 'Retirer {name}',
    save: 'Enregistrer l’identité',
    primary: 'Principal',
    alternate: 'Secondaire',
    sshPlaceholder: 'Facultatif, pour les dépôts distants git@'
  },
  space: {
    noLiveSessions: 'Aucune session active dans cet espace',
    icon: 'Icône',
    color: 'Couleur',
    preview: 'Aperçu du cadre',
    icons: {
      briefcase: 'Mallette',
      paw: 'Patte',
      rocket: 'Fusée',
      flask: 'Fiole',
      leaf: 'Feuille',
      star: 'Étoile',
      heart: 'Cœur',
      home: 'Maison',
      code: 'Code',
      book: 'Livre',
      music: 'Musique',
      camera: 'Appareil photo',
      globe: 'Globe',
      bolt: 'Éclair',
      coffee: 'Café',
      game: 'Jeu',
      palette: 'Palette',
      shield: 'Bouclier',
      cloud: 'Nuage',
      moon: 'Lune',
      sun: 'Soleil',
      diamond: 'Diamant',
      anchor: 'Ancre',
      flag: 'Drapeau'
    },
    colors: {
      '0': 'Bleu',
      '1': 'Indigo',
      '2': 'Violet',
      '3': 'Rose',
      '4': 'Rouge',
      '5': 'Orange',
      '6': 'Sable',
      '7': 'Vert',
      '8': 'Bleu canard',
      '9': 'Ardoise'
    },
    defaultName: 'Par défaut',
    name: 'Nom de l’espace',
    rename: 'Modifier le nom, l’icône et la couleur…',
    edit: 'Modifier l’espace',
    new: 'Nouvel espace',
    create: 'Créer l’espace',
    save: 'Enregistrer',
    picker: 'Espace',
    menu: 'Menu : {name}',
    move: 'Déplacer vers un espace',
    invalidName: 'Le nom d’un espace doit compter de 1 à 40 caractères',
    unreadableName:
      'Le nom d’un espace doit contenir un caractère visible et aucun contrôle de direction du texte',
    duplicateName: 'Un espace porte déjà ce nom',
    moveRefused: 'Seul un projet sans worktree peut passer dans un autre espace'
  },
  switcher: {
    title: 'Sessions récentes',
    next: 'suivante',
    back: 'précédente',
    open: 'relâchez pour ouvrir',
    cancel: 'annuler'
  },
  notifications: {
    waitingTitle: '{session} vous attend',
    waitingBody: '{task} · {request}',
    finishedTitle: '{session} a terminé',
    stoppedTitle: 'Arrêt sur erreur : {session}',
    ellipsis: '…',
    errorBody: '{task} · {error}'
  },
  schedules: {
    startedTitle: 'Exécution planifiée lancée dans {task}',
    pausedTitle: 'Planification en pause dans {task}',
    pausedBody:
      '{count} exécutions de suite ont échoué ou n’ont pas été ouvertes. Reprenez-la depuis le menu du worktree.',
    invalid: 'Une planification demande un prompt, au moins un jour et une heure',
    orchestratorWorktree: 'Le worktree de l’orchestrateur ne peut pas s’exécuter sur planification',
    notFound: 'Ce worktree n’a pas de planification',
    menu: 'Exécuter selon un planning…',
    title: 'Exécuter selon un planning · {task}',
    prompt: 'Prompt',
    promptPlaceholder: 'Vérifie les pull requests ouvertes et résume ce qui demande mon attention',
    agent: 'Agent',
    noAgent: 'Cet espace ne propose aucun agent à lancer.',
    days: 'Jours',
    time: 'Heure',
    awake:
      'Les exécutions n’ont lieu que si le Mac est éveillé et Moly ouverte. Une exécution manquée entre-temps est sautée.',
    next: 'Prochaine exécution {when}',
    pausedWord: 'En pause',
    pausedHint:
      'Planification en pause : {count} exécutions consécutives ont échoué ou n’ont pas été ouvertes. Ouvrez Exécuter selon un planning pour la reprendre.',
    paused:
      'En pause depuis {when} : {count} exécutions de suite ont échoué ou n’ont pas été ouvertes.',
    resume: 'Reprendre',
    save: 'Enregistrer',
    remove: 'Supprimer la planification',
    runNow: 'Exécuter maintenant',
    runNowUnsaved: 'Enregistrez vos modifications avant d’exécuter',
    runStarted: 'Exécution lancée.',
    runRefused: {
      working: 'Non lancée : la dernière exécution travaille encore.',
      cap: 'Non lancée : cette planification a déjà tourné {count} fois aujourd’hui, sa limite quotidienne.',
      'no-account': 'Non lancée : aucun compte {agent} n’est libre pour le moment.',
      failed: 'L’exécution n’a pas pu démarrer. Réessayez ou vérifiez l’agent de ce worktree.'
    },
    recent: 'Exécutions récentes',
    noRuns: 'Aucune exécution pour l’instant.',
    outcome: {
      started: 'Lancée',
      unopened: 'Non ouverte',
      failed: 'Échec',
      missed: 'Sautée : le Mac était en veille ou Moly fermée',
      working: 'Sautée : la dernière exécution travaillait encore',
      cap: 'Sautée : limite quotidienne atteinte',
      'no-account': 'Sautée : aucun compte libre'
    }
  },
  shortcuts: {
    chatTextIncrease: 'Agrandir le texte du chat',
    chatTextDecrease: 'Réduire le texte du chat',
    chatTextReset: 'Réinitialiser la taille du texte du chat',
    keys: {
      arrowleft: '←',
      arrowright: '→',
      arrowup: '↑',
      arrowdown: '↓',
      space: 'Espace',
      escape: 'Échap',
      enter: 'Entrée',
      tab: 'Tab',
      backspace: 'Retour arrière',
      delete: 'Suppr',
      home: 'Début',
      end: 'Fin',
      pageup: 'Page préc.',
      pagedown: 'Page suiv.'
    },
    modifiers: { control: 'Ctrl', alt: 'Alt', shift: 'Maj' },
    title: 'Raccourcis',
    help: 'Sélectionnez un raccourci, puis appuyez sur une nouvelle combinaison avec Commande, Contrôle ou Option.',
    reset: 'Rétablir les valeurs par défaut',
    recording: 'Appuyez sur une combinaison…',
    invalid:
      'Utilisez une combinaison unique avec Commande, Contrôle ou Option et une touche de caractère, de navigation ou de fonction.',
    typesText:
      'Ctrl+Alt saisit des caractères sur de nombreux claviers. Choisissez une combinaison sans ces touches.',
    conflict: 'Cette combinaison est déjà utilisée par {owner}.',
    nativeMenu: 'le menu de l’application',
    nameKey: '{name} · {key}',
    space: 'Espace {number}',
    board: 'Ouvrir le tableau',
    palette: 'Rechercher des sessions',
    find: 'Rechercher dans le chat',
    sidebar: 'Afficher ou masquer la barre latérale',
    background: 'Afficher ou masquer le travail en arrière-plan',
    back: 'Retour dans les réglages',
    sessionSwitch: 'Passer à la dernière session vue',
    sessionSwitchShift:
      'Le changement de session utilise Maj pour revenir en arrière ; choisissez une combinaison sans Maj.'
  },
  settings: {
    idleReaperMinutes: 'Arrêter un agent inactif après',
    minutesUnit: 'min',
    idleReaperHelp:
      'Arrête les agents après une période d’inactivité pour libérer de la mémoire. Leurs chats restent disponibles et les agents se reconnectent à l’ouverture.',
    idleReaperInvalid: 'Saisissez un nombre entier de minutes supérieur à zéro.',
    keepAgentsUpdated: 'Garder Claude Code et Codex à jour',
    keepAgentsUpdatedHelp:
      'Moly vérifie une fois par jour. Si l’option est activée, elle met aussi à jour une CLI d’elle-même tant qu’aucune de ses sessions ne travaille. Sinon, une carte en bas à droite propose la mise à jour : les sessions qui travaillent redémarrent sur la nouvelle version et continuent.',
    cliUpdates: {
      versions: 'Installée : {installed} · Dernière : {latest}',
      notFound: 'introuvable',
      unreadable: 'version illisible',
      notChecked: 'pas encore vérifiée',
      notReported: 'non indiquée par son installateur',
      checking: 'Vérification…',
      updated: 'Mise à jour : {time}',
      neverUpdated: 'Pas encore mise à jour par Moly',
      failed: 'Échec de la mise à jour : {reason}',
      checkNow: 'Vérifier maintenant'
    },
    tasksOnThisMac: 'Tâches simultanées sur ce Mac',
    machineStatus: {
      one: 'Ce Mac : {cores} cœur, {memoryGB} Go · occupé à {busyPct} % en ce moment',
      many: 'Ce Mac : {cores} cœurs, {memoryGB} Go · occupé à {busyPct} % en ce moment'
    },
    machineAutoChoice: {
      one: ' · Auto : {count} tâche · une par cœur, jusqu’à 90 % des cœurs de cet ordinateur',
      many: ' · Auto : {count} tâches · une par cœur, jusqu’à 90 % des cœurs de cet ordinateur'
    },
    tasksOnThisMacHelp:
      'Chaque orchestrateur construit jusqu’à son propre nombre de tâches à la fois ; ensemble, ils n’en construisent jamais plus que cela.',
    mergePolicyHelp: 'Chaque projet suit ce mode, sauf si sa propre page en choisit un autre.',
    back: 'Retour',
    title: 'Réglages',
    scopeTitle: '{name} · Réglages',
    permissions: 'Autorisations',
    permissionsHelp:
      'S’applique à toutes les sessions de cet espace en même temps. Un tour Codex déjà en cours se termine avec l’ancien mode.',
    permissionsAgentLine: '{agent} : {line}',
    appearance: 'Apparence',
    light: 'Clair',
    aurora: 'Aurora',
    mono: 'Mono',
    languages: 'Langues',
    behavior: 'Comportement',
    dark: 'Sombre',
    system: 'Système',
    notifications: 'Notifications',
    waiting: 'Vous attend',
    limits: 'Limites',
    spawned: 'Sessions lancées',
    scheduled: 'Exécutions planifiées',
    finished: 'Terminées',
    offerClipboardScreenshots: 'Proposer les captures d’écran du presse-papiers',
    keepAwake: 'Garder l’ordinateur éveillé',
    on: 'Activé',
    agent: 'Quand des agents travaillent',
    off: 'Désactivé',
    awakeHelp:
      'Empêche la mise en veille par inactivité. Ce que fait la fermeture du capot se règle ci-dessous.',
    macSleepPermissionPrompt:
      'Moly veut modifier son autorisation d’activer et de désactiver la veille du Mac pendant que les agents travaillent.',
    lid: {
      title: 'Capot fermé',
      menuNote:
        'Tant que Moly empêche l’ordinateur de se mettre en veille. Quand le travail se termine, Moly réactive la veille du Mac.',
      sleep: 'Mettre en veille',
      adapter: 'Continuer à travailler sur secteur',
      battery: 'Continuer à travailler, sur batterie aussi',
      sleepLine: 'Fermer le capot met le Mac en veille.',
      sleepRow:
        'Fermer le capot met le Mac en veille. Choisissez une autre option pour continuer à travailler capot fermé.',
      adapterLine:
        'La veille du Mac est désactivée pendant le travail. Sur batterie, le Mac se met quand même en veille.',
      batteryLine: 'Dans un sac fermé, le Mac peut chauffer et vider sa batterie.',
      adapterRow: 'Sur batterie, le Mac se met quand même en veille.',
      off: 'Ne fonctionne que tant que Moly empêche l’ordinateur de se mettre en veille. Activez d’abord cette option.',
      holding:
        'Fermer le capot ne fait plus rien {where}, jusqu’à la fin du travail. Votre réglage : {setting}.',
      putBack: 'Remettre maintenant',
      restored: 'L’action de fermeture du capot est revenue à {setting}.',
      restoredAgain:
        'L’action de fermeture du capot est revenue à {setting}. Moly la change de nouveau avec le prochain travail.',
      refused:
        'Windows a refusé la modification {where} : votre organisation gère peut-être ce réglage. Fermer le capot fait toujours ce que Windows prévoit.',
      summary: 'Capot fermé : le travail continue {where}',
      notice:
        'Moly a remis l’action de fermeture du capot de Windows à {setting}. Elle était restée modifiée quand Moly s’est fermée de façon inattendue.',
      dismissNotice: 'Fermer l’avis sur le capot',
      where: { ac: 'sur secteur', dc: 'sur batterie', both: 'sur secteur et sur batterie' },
      split: '{ac} sur secteur, {dc} sur batterie',
      action: {
        nothing: 'Ne rien faire',
        sleep: 'Veille',
        hibernate: 'Veille prolongée',
        shutDown: 'Arrêter',
        other: 'option Windows {index}'
      },
      mac: {
        holding:
          'La veille du Mac est désactivée jusqu’à la fin du travail ; fermer l’écran ne l’arrête pas.',
        restored: 'La veille du Mac est réactivée.',
        restoredAgain:
          'La veille du Mac est réactivée. Moly la désactive de nouveau au prochain travail.',
        needsPermission:
          'Moly a besoin de votre autorisation, une seule fois, pour désactiver la veille du Mac ; fermer l’écran met donc encore le Mac en veille.',
        refused:
          'sudo n’a pas laissé Moly désactiver la veille du Mac ; fermer l’écran met donc encore le Mac en veille.',
        usersOwn: 'Vous avez désactivé la veille du Mac vous-même ; Moly n’y touche pas.',
        notice:
          'Moly a réactivé la veille du Mac. Elle était restée désactivée quand Moly s’est fermée de façon inattendue.',
        allowOnce:
          'Pour continuer à travailler capot fermé, macOS vous demandera votre mot de passe une seule fois. Ensuite, Moly pourra désactiver la veille du Mac pendant que les agents travaillent et la réactiver après, et rien d’autre.',
        allow: 'Autoriser…',
        allowAgain: 'Autoriser de nouveau',
        permission: 'Moly peut désactiver et réactiver la veille du Mac',
        permissionLine:
          'Autorisé une fois avec votre mot de passe. Supprimer retire cette autorisation.',
        remove: 'Supprimer…'
      }
    },
    languageSystem: 'Système — {language}',
    languageSystemMissing:
      'Moly n’existe pas encore dans la langue de votre Mac, l’affichage reste donc en anglais.',
    summaryLanguage: 'Langue des résumés et de l’orchestrateur',
    summarySameAsMoly: 'Comme Moly — {language}',
    summaryLanguageHelp:
      'Les résumés d’objectifs, les notes « terminé » et les réponses de l’orchestrateur sont rédigés dans cette langue.',
    about: 'À propos',
    build: 'Moly {version} · compilé le {builtAt}',
    updatesFromReleases: 'Les mises à jour viennent des versions de Moly publiées sur GitHub.',
    releaseUpdate: {
      checkNow: 'Vérifier maintenant',
      checking: 'Recherche de mises à jour…',
      upToDate: 'Moly est à jour.',
      downloading: 'Téléchargement de Moly {version}…',
      downloaded: 'Moly {version} est téléchargé.',
      checkFailed: 'Impossible de rechercher les mises à jour : {reason}',
      downloadFailed: 'Impossible de télécharger Moly {version} : {reason}',
      installFailed: 'Impossible d’installer Moly {version} : {reason}',
      log: 'Moly n’a pas pu rechercher, télécharger ou installer une version : {detail}',
      reason: {
        badAnswer: 'le serveur de mises à jour a donné une réponse inattendue.',
        unexpected: 'une erreur inattendue ({code}).',
        unreachable: 'le serveur de mises à jour est injoignable ({code}).',
        noFile: 'la dernière version n’a pas de fichier de mise à jour pour ce système.',
        damaged: 'le fichier téléchargé est endommagé.',
        foreignSignature: 'le fichier téléchargé n’est pas signé par l’éditeur de Moly.',
        signatureUnread: 'la signature du fichier téléchargé n’a pas pu être vérifiée.',
        systemRefused: 'macOS ne l’a pas acceptée. {detail}',
        systemSilent: 'macOS n’a pas répondu à temps.',
        notFinished: 'l’installation ne s’est pas terminée.',
        installerNotStarted: 'l’installateur n’a pas pu démarrer ({code}).',
        notThisComputer:
          'MOLY_UPDATE_FEED doit être une adresse http avec un port sur cet ordinateur.'
      }
    },
    changelog: 'Nouveautés',
    help: 'Aide',
    accounts: 'Comptes',
    sidebar: 'Pages des réglages',
    close: 'Fermer les réglages',
    app: 'Application',
    spaces: 'Espaces',
    projects: 'Projets',
    general: 'Général',
    language: 'Langue',
    agents: 'Agents',
    switchingRules: 'Quand un compte est épuisé',
    accountsToSignIn: {
      one: '{count} compte doit se reconnecter',
      many: '{count} comptes doivent se reconnecter'
    },
    mcpSecretsMissing: {
      one: '{count} serveur MCP sans secret',
      many: '{count} serveurs MCP sans secret'
    },
    version: 'v{version}',
    aboutVersion: 'À propos de Moly {version}',
    cliMissing: 'non installé',
    openChangelog: 'Ouvrir',
    changeGroups: { new: 'Nouveautés', improved: 'Améliorations', fixed: 'Corrections' }
  },
  accounts: {
    lead: 'Ajouter un compte ouvre la connexion officielle dans votre navigateur.',
    github: 'GitHub',
    none: 'Aucun compte pour l’instant.',
    add: 'Ajouter un compte',
    labelPlaceholder: 'Libellé (facultatif)',
    defaultLabel: '{vendor} {n}',
    rename: 'Renommer le compte',
    nameField: 'Nom du compte',
    signedIn: 'Connecté',
    signedOut: 'Déconnecté',
    folderMissing: 'Dossier manquant',
    unknown: 'État inconnu',
    checking: 'Vérification…',
    signInAgain: 'Se reconnecter',
    usageNotRead: 'L’utilisation n’est pas lue tant que ce compte est déconnecté',
    signedOutSince: 'constaté à {time}',
    signingIn: 'Connexion…',
    starting: 'Ouverture de la connexion…',
    waiting: 'Terminez la connexion dans votre navigateur.',
    sameEmail: 'Même e-mail que {label} — ajouté comme profil distinct',
    remove: 'Retirer',
    removeConfirm: 'Retire le compte de Moly et supprime son dossier.',
    ghConnect: 'Connecter {login}',
    ghConnectHint: 'Déjà connecté dans gh sur cet ordinateur. Pas besoin du navigateur.',
    disconnect: 'Déconnecter',
    disconnectConfirm:
      'Déconnecte le compte de tous les espaces et supprime son dossier dans Moly. gh reste connecté dans votre terminal.',
    codeCopied: 'Code copié. Collez-le sur la page GitHub qui s’est ouverte.',
    copyCode: 'Copier le code',
    openGithub: 'Ouvrir GitHub',
    browserDidNotOpen: 'Le navigateur ne s’est pas ouvert ? Ouvrez la page de connexion',
    pastedCode: 'Code de la page de connexion',
    continue: 'Continuer',
    unownedFolder: 'Le dossier du compte n’a pas de propriétaire : {path}',
    folderLeftBehind: 'Connexion annulée, mais son dossier n’a pas pu être retiré',
    defaultLogin: 'Connexion par défaut',
    defaultLoginUse: 'Utilisée par les espaces sans compte {vendor}',
    defaultLoginDetail:
      'C’est la connexion {vendor} déjà présente sur cet ordinateur, celle de votre terminal. Un espace sans compte {vendor} l’utilise. Un compte ajouté ici se connecte séparément : seuls les espaces auxquels vous l’attribuez peuvent l’utiliser.',
    defaultSignedOut: 'Connectez-vous à {vendor} dans votre terminal pour l’utiliser ici.'
  },
  vendor: {
    claude: 'Claude',
    codex: 'Codex',
    grok: 'Grok'
  },
  accountsPage: {
    lead: 'La part utilisée de chaque forfait et le moment où elle se réinitialise.',
    account: 'Compte',
    fiveHour: '5 heures · réinitialisation',
    week: 'Semaine · réinitialisation',
    noSpaces: 'Utilisé par aucun espace',
    grokTurns: {
      one: '{count} tour cette semaine · ce forfait n’indique aucune limite',
      many: '{count} tours cette semaine · ce forfait n’indique aucune limite'
    },
    vendor: {
      claude: 'Claude Code',
      codex: 'Codex',
      grok: 'Grok'
    },
    settings: 'Renommer, retirer, choisir les espaces et les comptes GitHub ou Linear :',
    openSettings: 'Réglages'
  },
  projectSecrets: {
    badName:
      'Un nom de secret utilise des lettres, des chiffres et des tirets bas, jusqu’à 128, et ne commence pas par un chiffre.',
    reservedName:
      'Moly définit ou protège {name} pour chaque session, ce ne peut donc pas être un nom de secret. Choisissez un autre nom.',
    nameTaken: 'Ce projet a déjà un secret nommé {name}. Utilisez ce nom pour changer sa valeur.',
    emptyValue: 'Saisissez une valeur pour le secret.',
    multilineValue:
      'La valeur d’un secret doit tenir sur une ligne, sans saut de ligne ni caractère nul.',
    longValue: 'Cette valeur est plus longue que ce qu’une variable d’environnement peut contenir.',
    unknown: 'Ce projet n’a aucun secret nommé {name}.',
    saveFailed: 'Impossible d’enregistrer le secret {name} : {reason}',
    removeFailed: 'Impossible de supprimer le secret {name} : {reason}. Il reste dans le projet.',
    requestMissing: 'Cette demande de secret n’attend plus de réponse.',
    notAsked: 'Cette demande ne portait pas sur {name}.',
    valueRefused: '{name} : {reason}',
    card: {
      wants: { one: '{agent} demande {count} secret', many: '{agent} demande {count} secrets' },
      waiting: { one: 'En attente de la valeur', many: 'En attente des valeurs' },
      show: 'Afficher {name}',
      decline: 'Refuser',
      keep: 'Une ligne par valeur, {max} caractères au plus. L’agent apprend le nom et si la valeur a été enregistrée, jamais la valeur.',
      saved: {
        one: '{names} enregistré. Les nouvelles sessions de ce projet le reçoivent ; redémarrez cette session pour le transmettre.',
        many: '{names} enregistrés. Les nouvelles sessions de ce projet les reçoivent ; redémarrez cette session pour les transmettre.'
      },
      declined: 'Refusé. L’agent a reçu un non pour {names} et continue.',
      failed: 'Impossible de répondre à cette demande de secret.'
    },
    title: 'Secrets',
    lead: 'Les valeurs restent dans votre Trousseau. Chaque nouvelle session de ce projet reçoit chacune d’elles comme variable d’environnement portant ce nom. Moly n’affiche jamais une valeur, et les agents n’en reçoivent jamais dans un résultat d’outil.',
    empty:
      'Aucun secret pour l’instant. Ajoutez-en un pour que chaque nouvelle session de ce projet le reçoive.',
    add: 'Ajouter un secret',
    test: 'Tester',
    testing: 'Test…',
    notTested: 'Non testé',
    tested: 'Testé à l’instant. Les valeurs sont vérifiées, jamais affichées.',
    name: 'Nom',
    value: 'Valeur',
    valueHint:
      'Une seule ligne, jusqu’à {max} caractères. Enregistrée une fois, jamais réaffichée.',
    newValueFor: 'Nouvelle valeur pour {name}',
    replace: 'Remplacer',
    replaceName: 'Remplacer {name}',
    setValue: 'Définir la valeur',
    setValueFor: 'Définir la valeur de {name}',
    removeName: 'Retirer {name}',
    removeAsk: 'Retirer {name} ? Les nouvelles sessions ne le recevront pas.',
    restart: 'Les sessions en cours gardent l’ancien jeu jusqu’à leur redémarrage.',
    save: 'Enregistrer',
    testFailed: 'Impossible de vérifier les secrets : {reason}'
  }
}
