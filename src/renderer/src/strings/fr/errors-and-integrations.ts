import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const errorsAndIntegrations: Pick<Translation<'fr'>, KeysOf<'errors-and-integrations'>> = {
  higgsfield: {
    title: 'Higgsfield',
    unknown: 'Cette connexion Higgsfield n’existe plus.',
    empty: 'Aucune connexion pour l’instant.',
    connected: 'Connecté',
    signedOut: 'Déconnecté',
    unreachable: 'Higgsfield injoignable',
    add: 'Ajouter une connexion',
    none: 'Aucune',
    removeConfirm:
      'Retirer cette connexion et la déconnecter de tous les espaces qui l’utilisent ?',
    waiting: 'En attente de la connexion dans votre navigateur…',
    cancelled: 'La connexion à Higgsfield a été annulée.',
    timedOut: 'La connexion à Higgsfield a expiré. Réessayez.',
    callbackFailed: 'La connexion à Higgsfield a échoué. Revenez dans Moly et réessayez.',
    returnToApp: 'Vous pouvez revenir dans Moly.',
    signInFailed: 'La connexion à Higgsfield a échoué. Réessayez.',
    storageFailed:
      'La connexion à Higgsfield n’a pas pu être enregistrée dans le Trousseau. Reconnectez-vous.',
    disconnectFailed: 'Impossible de déconnecter Higgsfield. Réessayez.',
    notConnected: 'Higgsfield n’est pas connecté dans cet espace.',
    signedOutError: 'La connexion à Higgsfield a expiré. Reconnectez-vous dans les Réglages.',
    unreachableError: 'Higgsfield est injoignable. Réessayez.'
  },
  tickets: {
    jira: 'Jira',
    jiraRejected:
      'Jira a refusé l’e-mail ou le jeton d’API de {site}. Reconnectez le site dans Comptes.',
    jiraRefused: 'Jira n’a pas accepté le filtre : {message}',
    jiraFailed: 'Impossible de charger les tickets Jira. Vérifiez le site Jira et la connexion.',
    fromTicket: 'Depuis un ticket',
    filter: 'Rechercher par ID ou titre',
    all: 'Tous les tickets ouverts',
    loading: 'Chargement des tickets…',
    empty: 'Aucun ticket trouvé',
    linear: 'Linear',
    github: 'GitHub',
    open: 'Ouvert',
    noLinear: 'Linear n’est pas connecté',
    rejected:
      'Linear a refusé la clé du serveur {server}. Collez une clé d’API personnelle Linear.',
    linearFailed:
      'Impossible de charger les tickets Linear. Vérifiez la clé du serveur et la connexion.',
    githubFailed:
      'Impossible de charger les tickets GitHub. Vérifiez le compte GitHub de l’espace et la connexion.',
    noGithub: 'Ce projet n’a pas de dépôt GitHub',
    noGithubLogin:
      'Cet espace n’a pas de compte GitHub. Ajoutez-en un dans les réglages de l’espace.'
  },
  loginShell: {
    tooMuchOutput: '{shell} a affiché plus de {limit} caractères',
    exitedEarly: '{shell} s’est arrêté avant d’afficher sa sortie',
    timedOut: '{shell} n’a pas terminé en {seconds} secondes'
  },
  mcp: {
    empty: 'Aucun serveur MCP pour l’instant.',
    title: 'Serveurs MCP',
    add: 'Ajouter un serveur MCP',
    edit: 'Modifier {name}',
    remove: 'Retirer {name}',
    name: 'Nom du serveur',
    transport: 'Transport',
    http: 'HTTP',
    stdio: 'Entrée/sortie standard',
    stdioDetail: 'stdio',
    env: 'Secrets d’environnement',
    lead: 'Configurez un serveur une fois, puis activez-le dans les espaces et projets qui l’utilisent. Les secrets restent dans le Trousseau et parviennent aux sessions à leur démarrage.',
    inUse: 'Serveurs MCP utilisés',
    projectLead: 'Les serveurs suivent l’espace, sauf si vous les changez ici.',
    noServers: 'Aucun serveur MCP pour l’instant. Ajoutez-en dans les Réglages.',
    manage: 'Gérer les serveurs MCP',
    projectChoice: 'Modifié pour ce projet',
    notForAgents: 'Configuré dans Comptes',
    url: 'URL',
    command: 'Commande',
    args: 'Arguments (un par ligne)',
    headerName: 'Nom de l’en-tête',
    header: 'Valeur de l’en-tête',
    envName: 'Variable d’environnement',
    envValue: 'Valeur secrète',
    addEnv: 'Ajouter un secret d’environnement',
    stored: 'Enregistré dans le Trousseau',
    checking: 'Vérification du Trousseau',
    unread: 'Impossible de lire le Trousseau',
    keepSecret: 'Laissez vide pour garder la valeur enregistrée.',
    save: 'Enregistrer le serveur',
    connection: 'Connexion',
    address: 'Adresse',
    arguments: 'Arguments',
    secrets: 'Secrets',
    noSecrets: 'Aucun',
    inKeychain: 'dans le Trousseau',
    secretMissing: 'manquant',
    addSecret: 'Ajouter',
    addSecretLabel: 'Ajouter {name} pour {server}',
    usedIn: 'Utilisé dans',
    inSpace: '{server} dans {space}',
    onInProject: '{project} · activé dans ce projet',
    offInProject: '{project} · désactivé dans ce projet',
    spaceCount: { one: '{count} espace', many: '{count} espaces' },
    secretsMissing: { one: '{count} secret manquant', many: '{count} secrets manquants' },
    authorizationHint:
      'Pour Authorization, saisissez la valeur complète de l’en-tête : Bearer, une espace, puis le jeton.',
    import: {
      open: 'Importer depuis Claude Code et Codex',
      title: 'Importer des serveurs MCP',
      subtitle: 'Serveurs trouvés dans vos fichiers Claude Code et Codex',
      target: 'Activer dans',
      targetHint: 'Les serveurs importés sont enregistrés une fois et activés seulement ici.',
      keychain: 'Les valeurs sont copiées dans le Trousseau. Rien n’est gardé en clair.',
      untouched: 'Vos fichiers Claude Code et Codex restent intacts. Moly se contente de les lire.',
      scanning: 'Lecture de vos fichiers Claude Code et Codex…',
      summary:
        '{found} trouvés · {fresh} nouveaux · {added} déjà ajoutés · {refused} impossibles à importer',
      selectAll: 'Sélectionner tous les nouveaux',
      clearAll: 'Tout désélectionner',
      serverCount: { one: '{count} serveur', many: '{count} serveurs' },
      user: 'utilisateur',
      project: 'projet',
      inProject: 'projet {name}',
      new: 'Nouveau',
      added: 'Déjà ajouté',
      refused: 'Import impossible',
      pick: 'Importer {name}',
      needsValue: 'Valeur requise',
      copied: '{names} : la valeur est copiée dans le Trousseau.',
      missing: 'Le fichier n’a pas de valeur pour {names}. Vous l’ajoutez après l’import.',
      after:
        'Encore sans valeur : {names}. Moly les ajoute quand même et signale le secret manquant jusqu’à ce que vous le saisissiez dans le champ masqué qui s’ouvre après l’import.',
      confirm: { one: 'Importer {count} serveur', many: 'Importer {count} serveurs' },
      importing: 'Import en cours…',
      empty: 'Aucun serveur trouvé',
      emptyHint:
        'Moly a cherché dans vos fichiers Claude Code et Codex et dans le .mcp.json de vos projets.',
      rescan: 'Chercher à nouveau',
      unreadable: 'Impossible de lire {file} : {reason}',
      done: {
        one: '{count} serveur importé dans {space}.',
        many: '{count} serveurs importés dans {space}.'
      },
      skipped: '{name} ignoré : {reason}',
      claudeUser: 'Claude Code · entrées utilisateur et projets',
      mcpJson: 'Claude Code · fichier du projet',
      codexFile: 'Codex',
      nothingSelected: 'Rien de sélectionné · Moly relit les fichiers au moment de l’import',
      selected: '{count} sélectionnés · Moly relit les fichiers au moment de l’import',
      variable:
        'Le fichier nomme la variable {names}, pas sa valeur. Vous ajoutez la valeur après l’import.',
      sameName: 'Une autre entrée s’appelle aussi {name}. Moly n’en importe qu’une seule.',
      needsSecret: '{name} a besoin d’un secret avant que les agents puissent l’utiliser.',
      addSecret: 'Ajouter le secret',
      addSecretFor: 'Ajouter le secret pour {name}',
      ready: 'Tout ce qui a été importé est prêt.',
      tag: 'Importé',
      nothing: 'Rien n’a été importé.'
    }
  },
  comms: {
    statsLoadFailed:
      'Impossible de lire les compteurs de commandes ({code}). Les nouveaux compteurs seront conservés uniquement jusqu’au redémarrage de Moly. Le fichier enregistré restera inchangé.',
    finishWakeLimit:
      'Limite de réveils à la fin des sessions auxiliaires atteinte ({limit}) depuis votre dernier message ; les résultats suivants attendent dans la file.',
    finishWakeFailed:
      'Impossible de réveiller cette session pour recevoir les résultats des sessions auxiliaires : {message}',
    spawnedTitle: 'Terminé : {label}',
    wakeLimit:
      'Limite de réveils atteinte ({limit}) depuis votre dernier message ; les messages suivants vous attendent.',
    accountRemoved: 'Le compte ne fait plus partie de cet espace',
    forbidden: 'Hôte non autorisé',
    notFound: 'Introuvable',
    sessionNotFound: 'Session introuvable',
    notStarted: 'Le serveur local ne tourne pas',
    startFailed: 'Impossible de démarrer le serveur local',
    stopFailed: 'Impossible d’arrêter le serveur local'
  },
  pullRequests: {
    label: 'Pull request {number}',
    number: '#{number}',
    checksRunning: 'contrôles automatiques en cours',
    checksPassed: 'tous les contrôles automatiques réussis',
    checksFailed: {
      one: '{count} contrôle automatique en échec',
      many: '{count} contrôles automatiques en échec'
    },
    clashes: 'en conflit avec des changements plus récents dans {base}',
    cantMerge:
      'Fusion impossible : elle entre en conflit avec des changements plus récents dans {base}',
    changesRequested: 'modifications demandées',
    changesAsked: 'Un relecteur a demandé des modifications',
    approved: 'approuvée',
    reviewRequired: 'en attente de revue',
    comments: {
      one: '{count} commentaire sans réponse',
      many: '{count} commentaires sans réponse'
    },
    ghMissing: 'Impossible d’afficher les pull requests : l’outil GitHub gh n’est pas installé',
    signedOut:
      'Impossible d’afficher les pull requests : connectez-vous à GitHub dans les réglages de cet espace',
    notGithub: 'Impossible d’afficher les pull requests : ce projet n’est pas sur GitHub',
    failed: 'Impossible d’afficher les pull requests pour le moment',
    unreadable: 'GitHub a envoyé une réponse que Moly n’a pas pu lire',
    waitingForReview: 'Attend votre revue',
    reviewOnGithub: 'Relire sur GitHub',
    fix: 'Faire corriger par {agent}',
    fixAnyAgent: 'Faire corriger par un agent',
    asked: 'Demandé à {agent}',
    noAgent: 'Aucun agent ne travaille dans ce worktree',
    allPaused: 'Tous les agents ici sont en pause à cause d’une limite',
    hideHint: 'Masquée jusqu’à ce que cette pull request change.'
  },
  storage: {
    lead: 'Ce que Moly et ses agents gardent sur ce Mac.',
    keptByMoly: 'gardés par Moly sur ce Mac',
    byKind: 'Stockage par type',
    measuring: 'Mesure en cours…',
    measureFailed:
      'Impossible de mesurer tous les dossiers. Les tailles ne sont peut-être pas à jour.',
    empty: 'Vide',
    nothing: 'Rien',
    unmeasured: '—',
    appData: 'Données de l’app',
    show: 'Afficher',
    showTitle: 'Afficher {kind} dans le Finder',
    showFailed: 'Impossible d’ouvrir {place}.',
    otherTitle: 'Autres dossiers d’agents',
    otherNote: 'Les conversations lancées hors de Moly. Moly ne les supprime jamais.',
    canBeFreed: '{size} libérables',
    freeTitle: 'Libérable',
    nothingToFree: 'Rien à libérer pour le moment.',
    checking: 'Vérification…',
    freeUp: 'Libérer',
    freeUpAll: 'Tout libérer',
    freeAllConfirm:
      'Libérer {size} ? Les conversations et les points de retour vont à la Corbeille, le reste est supprimé.',
    move: 'Déplacer',
    delete: 'Supprimer',
    cancel: 'Annuler',
    inTrash: 'Dans la Corbeille',
    freed: 'Libéré',
    trashNote: 'Déplacé dans la Corbeille. Videz la Corbeille pour récupérer l’espace.',
    recycleFailed: '{path} n’a pas pu être déplacé dans la Corbeille.',
    stuckDeletes:
      'Windows n’a pas pris ces éléments supprimés dans la Corbeille. Moly les garde et réessaie en quittant :',
    changed: 'Cet élément a changé depuis l’analyse de Moly, il a donc été conservé.',
    freeFailed: {
      one: 'Impossible de libérer {count} élément : {reason}',
      many: 'Impossible de libérer {count} éléments. Le premier : {reason}'
    },
    adviceFailed: 'Impossible de vérifier ce qui peut être libéré.',
    cleanupFailed: 'Le nettoyage automatique n’a pas pu se terminer.',
    advice: {
      worktrees: { one: '{count} worktree fusionné', many: '{count} worktrees fusionnés' },
      packages: {
        one: 'Paquets téléchargés dans {count} worktree inactif',
        many: 'Paquets téléchargés dans {count} worktrees inactifs'
      },
      chats: 'Journaux de conversation de plus de {days} jours',
      checkpoints: 'Points de retour des conversations supprimées'
    },
    why: {
      worktrees:
        'Leur travail est fusionné, rien n’est resté non enregistré et personne ne les a ouverts depuis {days} jours',
      packages: 'Un agent les retélécharge la prochaine fois que ce worktree sert',
      chats: 'Seulement les conversations de sessions que Moly n’affiche plus',
      checkpoints: 'Plus rien ne peut y revenir'
    },
    confirm: {
      worktrees: 'Supprimer définitivement {size} de worktrees fusionnés ?',
      packages: 'Supprimer définitivement {size} de paquets téléchargés ?',
      chats: 'Mettre {size} d’anciennes conversations à la Corbeille ?',
      checkpoints: 'Mettre {size} de points de retour à la Corbeille ?'
    },
    went: {
      worktrees: 'Worktree · {title}',
      packages: 'Paquets téléchargés · {title}'
    },
    auto: {
      title: 'Nettoyage automatique',
      label: 'Libérer de l’espace automatiquement',
      off: 'Désactivé. Rien n’est supprimé tant que vous n’appuyez pas sur Libérer.',
      on: 'Une fois par jour, lorsque le Mac est inactif depuis au moins 10 minutes, Moly libère les types cochés ci-dessous dès qu’ils dépassent l’âge choisi. Les sessions actives ne sont jamais touchées.',
      age: 'Plus anciens que',
      days: '{days} jours',
      kind: {
        worktrees: 'Worktrees fusionnés',
        packages: 'Paquets téléchargés',
        chats: 'Anciens journaux de conversation',
        checkpoints: 'Points de retour des conversations supprimées'
      },
      nothingFreed: 'Aucun espace libéré',
      freed: '{size} libérés',
      removed: {
        one: '{count} élément supprimé',
        many: '{count} éléments supprimés'
      },
      kept: {
        one: '{count} élément conservé',
        many: '{count} éléments conservés'
      },
      keptGroup: 'Éléments conservés : {items} — {reason}',
      items: {
        worktrees: {
          one: '{count} worktree',
          many: '{count} worktrees'
        },
        packages: {
          one: '{count} dossier de paquets',
          many: '{count} dossiers de paquets'
        },
        chats: {
          one: '{count} journal de chat',
          many: '{count} journaux de chat'
        },
        checkpoints: {
          one: '{count} point de retour',
          many: '{count} points de retour'
        }
      },
      reason: {
        openSession: 'une session ouverte',
        comparing: 'encore en cours de comparaison',
        recent: 'moins de {days} jours',
        noPrPolicy: 'aucune politique de pull requests',
        noGithub: 'GitHub indisponible',
        notMerged: 'non fusionné',
        unpushed: 'commits non envoyés',
        uncommitted: 'fichiers non commités',
        onBoard: 'encore sur le tableau',
        refused: 'nettoyage refusé'
      },
      more: { one: 'et {count} autre', many: 'et {count} autres' }
    },
    kind: {
      worktrees: 'Worktrees',
      chats: 'Journaux de conversation de Moly',
      checkpoints: 'Points de contrôle et images',
      claudeProjects: 'Conversations Claude Code',
      codexSessions: 'Conversations Codex'
    }
  },
  updateCard: {
    title: 'Mises à jour',
    available: '{name} {version} est disponible',
    sessionsLine: 'Ses sessions actives se mettent en pause, puis reprennent.',
    maybeAvailable: 'Une version plus récente de {name} existe peut-être',
    maybeAvailableLine:
      'Son installateur ne le sait qu’en mettant à jour. Les sessions actives se mettent en pause, puis reprennent.',
    update: 'Mettre à jour maintenant',
    later: 'Plus tard',
    updating: 'Mise à jour de {name}',
    updatingLine: 'Ses sessions reprennent une fois la mise à jour terminée.',
    installed: '{name} {version} est installé',
    checkLine: 'Vérifiez qu’il fonctionne toujours avec Moly.',
    check: 'Vérifier',
    checkFailedLine: 'Échec : {names}.',
    moreFailed: '{count} autres',
    checkFailed: 'Voir ce qui a échoué',
    failed: '{name} n’a pas été mis à jour',
    ready: 'Moly {version} est prête',
    restartLine: 'Redémarrez pour mettre à jour. Vos sessions reprennent ensuite.',
    restart: 'Redémarrer maintenant',
    tryAgain: 'Réessayer',
    savingLine: 'Vos sessions sont d’abord enregistrées.',
    molyFailedLine: '{reason} Vous gardez la version précédente et rien n’est perdu.',
    updated: 'Vous êtes sur Moly {version}',
    updatedLine: 'Vos sessions sont là où vous les avez laissées.',
    whatsNew: 'Nouveautés',
    whatsNewIn: 'Nouveautés de Moly {version}',
    allChanges: { one: 'Voir {count} changement', many: 'Voir les {count} changements' }
  },
  cliInstall: {
    network: 'Impossible de joindre le serveur de téléchargement ; vérifiez la connexion internet',
    notFoundAfter: 'L’installateur a terminé, mais {agent} est introuvable',
    exitCode: 'L’installateur s’est arrêté avec le code de sortie {code}',
    timedOut: 'L’installateur n’a pas terminé à temps ; vérifiez la connexion internet',
    stopped: 'L’installateur a été arrêté avant la fin',
    windowsOnly: 'Moly installe les CLI des agents uniquement sous Windows',
    install: 'Installer',
    installing: 'Installation…',
    failed: 'Échec de l’installation : {reason}',
    retry: 'Réessayer',
    startAgain: 'Relancer',
    signIn: 'Se connecter',
    details: 'Détails',
    output: 'Sortie de l’installateur',
    noOutput: 'L’installateur n’a rien affiché.',
    folders: 'Dossiers parcourus par Moly'
  },
  cliUpdate: {
    npmPermission: 'npm n’a pas pu écrire dans {folder} : autorisation refusée',
    exitCode: 'La mise à jour s’est arrêtée avec le code de sortie {code}',
    lookupExitCode: 'La demande de la dernière version s’est arrêtée avec le code de sortie {code}',
    unreadableLatest: 'Le canal d’installation n’a indiqué aucune version lisible par Moly',
    belowMinimum:
      'La mise à jour a laissé la version {version} ; Moly demande {minimum} ou plus récente',
    unchanged: 'La mise à jour est terminée, mais la version {version} est toujours installée',
    toolMissing: '{tool} est introuvable',
    timedOut: 'La mise à jour ne s’est pas terminée à temps',
    stopped: 'La mise à jour a été arrêtée avant la fin',
    lockedOut:
      'Une autre copie de Moly en cours d’exécution met à jour cette CLI. Réessayez quand elle aura terminé',
    unsupported:
      'Moly ne peut pas mettre à jour {agent} tel qu’il est installé. Mettez-le à jour avec l’outil qui l’a installé',
    nothingNewer:
      '{agent} {version} est antérieur à la version {minimum} requise par Moly, et son installateur ne propose encore rien de plus récent'
  },
  cliCheck: {
    grokUnchecked: 'Grok {version} n’a pas été vérifié avec Moly (versions vérifiées : {checked}).'
  },
  selfcheck: {
    title: 'Autovérification du CLI',
    verified: 'CLI vérifié',
    removalNoLog: '{agent} n’a laissé aucun journal de session là où Moly le cherche',
    removalLeft: '{path} est resté après la suppression de la session de vérification',
    removalThread: 'Codex liste encore le fil de la vérification après sa suppression',
    removalPassed: '{agent} : la session de la vérification a été supprimée',
    signInPromptRead: '{bin} : l’invite de connexion a été lue',
    signInPromptUnreadable: '{bin} : {message}',
    notVerified: 'CLI non vérifié',
    run: 'Revérifier',
    checking: 'Vérification…',
    failures: 'Échecs de l’autovérification',
    skipped: 'Non vérifié',
    names: {
      peerRefused: 'blocage des messages d’autres sessions',
      listAgentsDenied: 'masquage des autres sessions',
      configOptions: 'options de modèle et d’effort',
      identityEnv: 'identité de l’espace dans les sessions',
      limitEvent: 'événements de limite en direct',
      sessionRemoval: 'suppression d’une session',
      signInPrompt: 'page de connexion',
      moly: 'commande moly'
    },
    notInstalled: '{bin} non installé',
    noLogin: 'Non vérifié : aucun compte {agent} connecté',
    loginsHeldBack:
      'Non vérifié : tous les comptes {agent} connectés sont gelés ou ont atteint leur limite',
    timeout: 'La vérification n’a pas terminé en {minutes} min',
    peerRefused: 'Le ping a atteint la session de contrôle et non la session Moly',
    peerNoDelivery:
      'Les messages entre sessions n’ont atteint aucune session ; la vérification ne prouve rien',
    peerReachedMoly: 'Un message d’une autre session a atteint la session Moly',
    peerOneSpace: 'un seul espace',
    peerCrossRefused:
      'Le ping venu d’un autre espace a atteint la session de contrôle et non la session Moly',
    peerCrossNoDelivery:
      'Le ping venu d’un autre espace n’a atteint aucune session ; la vérification ne prouve rien',
    peerCrossReachedMoly: 'Un message d’une session d’un autre espace a atteint la session Moly',
    peerDiscoveryMissing: 'ListAgents n’a pas été tenté ; vérifiez le chargement de ToolSearch',
    peerDiscoveryFailed: 'ListAgents n’a pas abouti ; la découverte des autres sessions a échoué',
    peerSendMissing:
      'SendMessage n’a pas été tenté ; vérifiez l’adresse listée et le chargement de ToolSearch',
    peerSendFailed: 'SendMessage n’a pas abouti ; l’envoi à la session de contrôle a échoué',
    peerControlMissing: 'SendMessage a abouti, mais la session de contrôle n’a pas signalé le ping',
    limitEventMissing: '{account} : aucun événement de limite lisible n’est arrivé',
    limitEventPresent: 'Événements de limite en direct reçus ({count} comptes vérifiés)',
    identityNoAccount: 'Aucun espace n’a de compte Claude',
    identityMatched: 'Les sessions ont tourné avec l’identité de leur espace ({count} vérifiées)',
    identityMissing: '{space} : une session n’a pas signalé {value}',
    peerNotAttempted:
      'SendMessage n’a pas été tenté pour la session protégée ; la vérification n’est pas concluante',
    listAgentsControlFailed: 'ListAgents n’a pas abouti dans la session de contrôle',
    listAgentsDenied: 'La session Moly n’a pas pu utiliser ListAgents',
    listAgentsUsed: 'La session Moly a réussi un appel à ListAgents',
    optionsPresent: '{bin} propose une option de modèle et une option d’effort',
    optionsMissing: '{bin} ne propose aucune option {option}',
    limitEventDefaultNotChecked:
      'Connexion par défaut non vérifiée : aucun espace en configuration partagée sans compte Claude ne permet de la lancer',
    molyAnswered: '{bin} : moly overview --json a répondu avec l’espace {space}',
    molyNoSpace: '{bin} : moly overview --json n’a pas répondu avec l’espace {space}',
    molyNoServer: '{bin} : le serveur d’outils de Moly ne tourne pas, moly n’a pas été vérifiée',
    molyNoAccount: '{bin} : aucun espace ne peut le lancer, moly n’a pas été vérifiée'
  },
  jira: {
    title: 'Jira',
    none: 'Aucun',
    scopeTitle: '{name} · Jira',
    lead: 'Permet de prendre des tickets Jira dans de nouvelles copies de travail. Moly lit Jira avec le jeton d’API de l’espace et ne le donne jamais aux agents.',
    key: {
      title: '1. Connexion Jira',
      detail: 'Choisissez un site Jira dans Comptes, dans les réglages de cet espace.',
      none: 'Jira n’est pas connecté',
      missing: '{site} n’a pas de jeton d’API enregistré',
      stored: 'Enregistré pour {site}',
      accepted: 'Jira accepte le jeton d’API de {site}'
    },
    source: {
      title: '2. Tickets dans Nouvelle copie de travail',
      detail:
        'Nouvelle copie de travail › Depuis un ticket liste les 50 premiers tickets trouvés par le filtre.',
      countNone: 'Le filtre ne trouve aucun ticket',
      count: {
        one: 'Le filtre trouve {count} ticket',
        many: 'Le filtre trouve {count} tickets'
      },
      countMax: 'Le filtre trouve 50 tickets ou plus',
      waiting: 'Attend la connexion Jira',
      tooLong: 'Le filtre doit faire moins de {max} caractères.'
    },
    filter: {
      title: 'Filtre',
      lead: 'Une requête JQL pour les tickets de cet espace. Laissez-la vide pour vos tickets ouverts.',
      label: 'Filtre JQL',
      save: 'Enregistrer le filtre'
    },
    accounts: {
      site: 'Adresse du site',
      email: 'E-mail',
      token: 'Jeton d’API',
      tokenEmpty: 'Collez un jeton d’API Jira.',
      tokenMalformed: 'Cela ne ressemble pas à un jeton d’API Jira. Collez-le à nouveau.',
      badEmail: 'Saisissez l’e-mail du compte Atlassian auquel appartient le jeton.',
      rejected: 'Jira a refusé cet e-mail ou ce jeton d’API. Vérifiez-les et réessayez.',
      refused: 'Jira a refusé l’accès à ce site. Vérifiez les autorisations du compte.',
      notJira: 'Aucun Jira trouvé à cette adresse. Vérifiez l’adresse du site.',
      failed: 'Impossible de vérifier le site Jira. Réessayez.',
      saveFailed: 'Impossible d’enregistrer le site Jira. Réessayez.',
      cleanupFailed: 'Impossible de supprimer le jeton d’API Jira. Réessayez.',
      removeConfirm:
        'Supprimer ce site Jira et le déconnecter de tous les espaces qui l’utilisent ?'
    },
    tools: {
      noKey: 'Jira n’est pas connecté pour cet espace. Demandez à l’utilisateur de le connecter.',
      keyUnreadable: 'Moly n’a pas pu lire le jeton d’API Jira de cet espace.'
    },
    api: {
      badSite: 'Indiquez l’adresse d’un site Jira Cloud, par exemple https://team.atlassian.net.',
      badPath: 'Indiquez un chemin de ressource Jira REST v2.',
      keyRejected: 'Jira a rejeté cette adresse e-mail ou ce jeton API. Vérifiez-les et réessayez.',
      forbidden: 'Jira a refusé l’accès. Vérifiez les autorisations du compte.',
      notFound: 'Cette ressource Jira est introuvable ou ce compte ne peut pas la voir.',
      busy: 'Jira limite la fréquence des requêtes. Réessayez plus tard.',
      refused: 'Jira a rejeté la requête. Vérifiez les champs et réessayez.',
      unavailable:
        'Impossible d’obtenir une réponse valide de Jira. Vérifiez Jira avant de réessayer la modification.'
    }
  },
  ticketSource: {
    setup: 'Mise en place',
    setupLead: 'Les deux étapes s’appliquent à cet espace.',
    ready: 'Prêt',
    checking: 'Vérification…',
    identity: 'À choisir sous Comptes dans les réglages de l’espace',
    open: 'Nouveau worktree depuis un ticket',
    noProject: 'Ajoutez d’abord un projet à cet espace'
  },
  linear: {
    none: 'Aucun',
    accounts: {
      migrationFailed:
        'Impossible de terminer la migration des connexions Linear enregistrées. Vérifiez le Trousseau, puis redémarrez Moly.',
      migrationSkipped:
        'Clés Linear enregistrées impossibles à déplacer : {count}. Leurs entrées de serveur ont été conservées. Vérifiez le Trousseau et redémarrez Moly.',
      migrationCleanupFailed:
        'Les connexions Linear ont été migrées, mais certains anciens secrets du Trousseau n’ont pas pu être supprimés.',
      notChecked: 'Pas encore vérifié',
      saveFailed: 'Impossible d’enregistrer le compte Linear. Réessayez.',
      cleanupFailed: 'Impossible de supprimer la clé Linear du Trousseau. Réessayez.',
      rejected: 'Linear a refusé cette clé d’API. Vérifiez la clé et réessayez.',
      refused:
        'Linear a refusé l’accès à cet espace de travail. Vérifiez les autorisations de la clé.',
      failed: 'Impossible de vérifier le compte Linear. Réessayez.',
      removeConfirm: 'Retirer ce compte et le déconnecter de tous les espaces qui l’utilisent ?'
    },
    title: 'Linear',
    scopeTitle: '{name} · Linear',
    lead: 'Permet aux agents de cet espace de travailler sur les tickets Linear via Moly, qui ne leur donne pas la clé.',
    tools: {
      noKey: 'Linear n’est pas connecté pour cet espace. Demandez à l’utilisateur de le connecter.',
      keyUnreadable: 'Moly n’a pas pu lire la clé Linear de cet espace dans le Trousseau.'
    },
    key: {
      title: '1. Connexion Linear',
      detail:
        'Choisissez un compte Linear sous Comptes dans les réglages de cet espace. Les identifiants restent dans le Trousseau macOS ; les agents accèdent à Linear via Moly.',
      label: 'Clé d’API Linear',
      none: 'Linear n’est pas connecté',
      missing: 'Le serveur {server} n’a pas de clé dans le Trousseau',
      stored: 'Enregistrée pour {server}',
      accepted: 'Linear accepte la clé du serveur {server}'
    },
    source: {
      title: '2. Tickets dans Nouveau worktree',
      detail:
        'Nouveau worktree › Depuis un ticket liste les tickets Linear ouverts qui vous sont attribués.',
      countNone: 'Linear ne liste aucun ticket ouvert pour vous',
      count: {
        one: 'Linear liste {count} ticket ouvert pour vous',
        many: 'Linear liste {count} tickets ouverts pour vous'
      },
      countMax: 'Linear liste 50 tickets ouverts ou plus pour vous',
      waiting: 'Attend la clé Linear'
    },
    prompts: {
      title: 'Prompts à copier',
      lead: 'Cliquez sur un prompt pour le copier. Dans un worktree créé depuis un ticket Linear, l’agent connaît le ticket ; ailleurs, il demande lequel.',
      copyFailed: 'Copie impossible',
      read: {
        title: 'Résumer le ticket',
        text: 'Lisez le ticket Linear lié à ce worktree, avec ses commentaires, et résumez ce qu’il demande et ce qui reste ouvert avant de commencer.'
      },
      progress: {
        title: 'Faire le point',
        text: 'Commentez le ticket Linear lié pour dire où en est ce travail : ce qui est fait, ce qui vient ensuite et ce qui le bloque.'
      },
      status: {
        title: 'Avancer le statut',
        text: 'Passez le ticket Linear lié au statut qui correspond à ce travail maintenant, sans aller jusqu’à terminé, et dites-moi lequel vous avez choisi.'
      },
      link: {
        title: 'Lier la pull request',
        text: 'Liez la pull request ouverte de ce worktree à son ticket Linear : joignez son URL si les outils Linear le permettent, sinon publiez l’URL dans un commentaire sur le ticket.'
      }
    }
  },
  errors: {
    retiredSecretCleanupFailed:
      'Impossible de retirer du Trousseau un ancien jeton d’intégration. Moly réessaiera au prochain lancement.',
    transcriptRemoveFailed: 'Impossible de supprimer la conversation enregistrée.',
    transcriptReadFailed: 'Impossible de lire la conversation enregistrée.',
    transcriptSaveFailed: 'Impossible d’enregistrer la conversation.',
    conversationCursorInvalid:
      'Ce curseur appartient à une autre recherche. Relancez la recherche sans lui.',
    conversationSearchUnavailable:
      'La recherche dans les conversations est indisponible. Redémarrez Moly et réessayez.',
    conversationLimitInvalid: 'Le nombre de résultats doit être un nombre entier d’au moins 1.',
    startLogFailed: 'Impossible d’écrire le journal de démarrage.',
    workInterrupted: 'La session a été interrompue.',
    failedTurnGone: 'Ce tour échoué a déjà été traité. Envoyez un nouveau message.',
    grok: {
      noAccount: 'Ajoutez d’abord un compte Grok à cet espace',
      sandboxFileUnreadable:
        'Moly n’a pas pu ajouter la protection des dossiers de cette session dans {file} : {message}. Corrigez ou supprimez ce fichier, puis relancez la session.',
      sandboxProfilesNotTable: 'son entrée profiles n’est pas une table',
      refusedToStart: 'Grok a refusé de démarrer (code {code}). Message : {output}'
    },
    linear: {
      keyEmpty: 'Collez une clé d’API Linear.',
      keyMalformed:
        'Collez une clé d’API Linear sans espaces, caractères de contrôle ni préfixe Bearer répété.'
    },
    fork: {
      unsupported: '{agent} ne peut pas dupliquer un chat.',
      turnRunning:
        'Cette réponse est encore en cours d’écriture. Dupliquez le chat une fois son tour terminé.',
      replyGone: 'Cette réponse n’est plus dans le chat.',
      noReply: 'Ce tour n’a pas de réponse de l’agent à partir de laquelle dupliquer le chat.',
      noMessageId:
        'Cette réponse a été enregistrée par une version plus ancienne de Moly, le chat ne peut donc pas être dupliqué à partir d’elle.',
      notStarted: 'L’agent de ce chat n’a pas encore démarré, il n’y a rien à dupliquer.',
      failed: 'Impossible de dupliquer le chat : {message}'
    },
    archive: {
      busy: 'Attendez la fin du tour, du travail en arrière-plan, du compactage ou du changement de compte avant d’archiver cette session.',
      restoreFirst: 'Restaurez cette session avant de continuer.'
    },
    link: {
      journalDamaged:
        '{path} est endommagé, Moly ne peut donc pas savoir quels fichiers il y a liés. Supprimez-le et relancez la session.',
      otherVolume:
        '{path} et {target} sont sur des lecteurs différents, ils ne peuvent donc pas être liés. Rien n’est partagé entre eux.',
      network:
        '{path} est sur un lecteur réseau, où Windows ne peut pas créer de liens. Rien n’est partagé.'
    },
    remove: {
      busy: '{agent} travaille dans cette session. Arrêtez-le d’abord.',
      inProgress: 'Cette session est en cours de suppression.',
      unfinished:
        'La suppression de cette session n’est pas allée au bout. Supprimez-la de nouveau.',
      stopFailed: 'Impossible d’arrêter l’agent, rien n’a donc été supprimé : {message}',
      deleteFailed:
        'La suppression s’est arrêtée sur {path} ({code}). Supprimez de nouveau la session pour terminer.',
      rewritten:
        '{path} a été réécrit pendant sa suppression. Fermez toute autre fenêtre qui utilise cette session, puis supprimez-la de nouveau.',
      foreignLink:
        '{path} est un lien que Moly n’a pas créé, rien n’a donc été supprimé à travers lui.',
      folderChanged:
        '{path} a changé pendant la suppression de la session, rien de plus n’y a donc été supprimé. Supprimez de nouveau la session.',
      grokUnknown:
        'Conservé : {paths}. Le nom commence par l’ID de cette session Grok, mais ce n’est pas un nom de fichier de session connu de Moly. Supprimez-le vous-même s’il appartient à cette session, puis supprimez de nouveau la session.',
      taskBusy:
        'Une session de ce worktree est en cours de suppression. Réessayez quand ce sera fini.',
      taskUnfinished:
        'La suppression d’une session de ce worktree n’est pas allée au bout. Supprimez d’abord cette session.',
      codex: {
        missing:
          'La commande codex est introuvable, le journal de session n’a donc pas été supprimé.',
        closed: 'Codex s’est fermé avant de supprimer le journal de session.',
        timeout: 'Codex n’a pas répondu à temps pendant la suppression du journal de session.',
        busy: 'Cette session Codex est ouverte dans une autre app Codex ou un terminal. Fermez-la là-bas, puis supprimez-la de nouveau.',
        failed: 'Codex n’a pas pu supprimer le journal de cette session : {message}',
        badList: 'Codex a envoyé une liste de fils que Moly ne peut pas lire.',
        stillThere: 'Codex liste encore cette session après l’avoir supprimée.'
      }
    },
    delete: {
      inProgress: 'Ce worktree est en cours de suppression.',
      refused: '{task} : {reason}',
      sessionsFailed:
        'Impossible de supprimer les sessions du worktree {task}, son dossier et sa branche restent : {message}',
      checkFailed:
        'Impossible de chercher du travail non enregistré dans {task}, donc rien n’a été supprimé : {reason}',
      notWorktree:
        '{path} n’est pas un worktree du dépôt {repo}, Moly ne l’a donc pas supprimé. Déplacez ou supprimez le dossier vous-même, puis supprimez de nouveau le worktree {task}.',
      worktreeFailed:
        'Impossible de supprimer le dossier du worktree {task} ({path}) : {message}. Ses sessions sont supprimées ; supprimez de nouveau le worktree pour terminer.',
      branchKept:
        'Le worktree {task} a été supprimé, mais sa branche locale {branch} est restée : {message}',
      addedDuring:
        'Un worktree ou un projet est apparu dans {name} pendant la suppression, rien n’a donc été supprimé. Recommencez la suppression.',
      linkFailed:
        'Impossible de dissocier {account} de la configuration propre à cet espace : {message}. Ses projets sont supprimés ; supprimez de nouveau l’espace pour terminer.',
      folderFailed:
        'Impossible de supprimer le dossier de cet espace ({path}) : {message}. Ses projets sont supprimés ; supprimez de nouveau l’espace pour terminer.',
      repoMissing: 'Le dossier du dépôt {path} est introuvable',
      another: 'Une autre suppression est en cours. Attendez qu’elle se termine, puis recommencez.',
      secretFailed:
        'Impossible de supprimer le secret {name} de {project} : {reason}. Le projet reste ; supprimez-le à nouveau pour terminer.',
      secretsDeleted:
        'Les secrets {names} de {project} ont déjà été supprimés ; si le projet reste, enregistrez-les à nouveau.'
    },
    permissions: {
      optionNotOffered: 'Ce choix n’est pas proposé pour cette demande.',
      otherSession: 'Cette demande appartient à une autre session.',
      unavailable:
        '{agent} ne propose pas {mode} dans cette session. Choisissez un autre mode pour cet espace dans les Réglages.',
      failed: '{agent} n’a pas pu passer à {mode} : {reason}',
      unconfirmed: '{agent} n’a pas confirmé {mode}, sa session a donc été arrêtée.',
      noModes: '{agent} n’a pas listé ses modes d’autorisation, impossible donc d’appliquer {mode}.'
    },
    images: {
      unsupported: '{agent} n’accepte pas les images.',
      unsupportedQueued:
        '{agent} n’accepte pas les images. Supprimez le prompt en file d’attente qui contient des images pour continuer.',
      promptTooLarge:
        'Ce prompt est trop long pour être envoyé avec ses images. Raccourcissez le texte ou joignez moins d’images.',
      migrationSkipped:
        'Clés Linear enregistrées impossibles à déplacer : {count}. Leurs entrées de serveur ont été conservées. Vérifiez le Trousseau et redémarrez Moly.',
      migrationCleanupFailed:
        'Les connexions Linear ont été migrées, mais certains anciens secrets du Trousseau n’ont pas pu être supprimés.',
      notChecked: 'Pas encore vérifié',
      saveFailed: 'Impossible d’enregistrer les images de ce prompt ({code}).',
      unreadable:
        'Une image de ce prompt est illisible. Supprimez le prompt et joignez de nouveau l’image.',
      folderUnsafe:
        'Le dossier des images de prompts est un lien ou n’est pas privé, les images n’ont donc pas été enregistrées.'
    },
    usage: {
      unauthorized: 'Utilisation indisponible. Reconnectez-vous.',
      expired: 'Utilisation indisponible jusqu’au prochain lancement de ce compte.',
      refused: 'Utilisation indisponible. Le fournisseur a refusé cette requête.',
      'rate-limited': 'Utilisation indisponible. Le fournisseur demande d’attendre.',
      'no-token': 'Utilisation indisponible. Aucun jeton d’accès trouvé.',
      error: 'Utilisation indisponible. Impossible de lire les limites.',
      codexMissing: 'Utilisation indisponible. La commande codex est introuvable.',
      probeClosed: 'Utilisation indisponible. Codex s’est fermé avant de répondre.',
      probeTimeout: 'Utilisation indisponible. Codex n’a pas répondu à temps.',
      terminationFailed:
        'Utilisation indisponible. Son processus n’a pas pu être arrêté ; redémarrez Moly pour la relire.'
    },
    fileFailed: 'Impossible d’accéder à {path} ({code}).',
    fileHeld:
      'Windows n’a pas laissé Moly modifier {path} ({code}). Un autre programme l’a ouvert. Fermez ce programme et réessayez.',
    stateSaveFailed: 'Moly n’a pas pu enregistrer son état dans {path} ({code}).',
    stateSaveHeld:
      'Moly n’a pas pu enregistrer son état : un autre programme a ouvert {path} ({code}). Vos dernières modifications sont gardées en mémoire et enregistrées à la prochaine modification.',
    taskSaveFailed:
      'Moly n’a pas pu enregistrer le nouveau worktree. Son dossier reste dans {path} : {message}',
    sessionSaveFailed: 'Impossible d’enregistrer le statut de la session ({failure}) : {message}',
    turnEndFailed: 'Moly n’a pas pu finir son travail après ce tour : {message}',
    taskSourceUnavailable:
      'Ce worktree ou cette branche n’est plus disponible. Choisissez-le de nouveau dans Nouveau worktree.',
    taskNotAdopted:
      'Seuls les worktrees ajoutés depuis un dossier ou une branche existants peuvent être oubliés',
    taskForgetting: 'Ce worktree est en train d’être oublié',
    taskRemovalBusy: 'Un agent travaille dans ce worktree. Arrêtez-le d’abord.',
    projectInOtherSpace: 'Ce dépôt est déjà un projet dans l’espace {space}',
    plugins: {
      configReadFailed: 'Impossible de lire la configuration des plugins : {path}',
      unknownId: 'ID de plugin inconnu : {id}',
      conflictingId: '{id} est à la fois activé et désactivé'
    },
    identity: {
      linearAccountUnknown:
        'Compte Linear inconnu. Choisissez-en un sous Comptes dans les réglages de l’espace.',
      jiraAccountUnknown:
        'Site Jira inconnu. Choisissez-en un sous Comptes dans les réglages de l’espace.',
      higgsfieldAccountUnknown:
        'Connexion Higgsfield inconnue. Choisissez-en une sous Comptes dans les réglages de l’espace.',
      claudeAccountUnknown: 'Compte Claude inconnu : {id}',
      codexAccountUnknown: 'Compte Codex inconnu : {id}',
      grokAccountUnknown: 'Compte Grok inconnu : {id}',
      githubAccountUnknown: 'Compte GitHub inconnu : {id}',
      commitNameInvalid: 'Le nom de commit doit contenir un caractère que Git peut conserver',
      commitEmailInvalid: 'L’e-mail de commit semble incorrect',
      privateKeyRequired: 'Choisissez la clé privée, pas le fichier .pub',
      sshKeyExpansionUnsupported: 'Les chemins de clé SSH avec ${…} ne sont pas pris en charge',
      sshKeyMissing: 'Clé SSH introuvable : {path}',
      sshKeyNotFile: 'La clé SSH n’est pas un fichier : {path}'
    },
    mcp: {
      cleanupFailed:
        'Les réglages MCP ont été enregistrés, mais les identifiants inutilisés n’ont pas pu être retirés du Trousseau',
      rollbackCleanupFailed:
        'Les réglages MCP n’ont pas été enregistrés. Les identifiants existants sont intacts, mais les identifiants préparés n’ont pas pu être retirés du Trousseau',
      serverUnknown: 'Serveur MCP inconnu : {id}',
      nameInvalid: 'Le nom d’un serveur MCP peut contenir des lettres, des chiffres, - et _',
      nameReserved: 'molylab et preview sont des noms de serveur MCP réservés',
      builtInHost: 'Linear et Higgsfield se connectent dans Comptes, pas comme serveurs MCP',
      nameDuplicate: 'Ce nom de serveur MCP existe déjà : {name}',
      headerNameInvalid:
        'Le nom d’un en-tête MCP peut contenir des lettres, des chiffres et - (64 caractères au maximum)',
      urlInvalid:
        'L’URL HTTP d’un serveur MCP doit utiliser HTTPS, ou HTTP sur 127.0.0.1 ou localhost',
      commandRequired: 'Un serveur MCP stdio a besoin d’une commande',
      envNameInvalid:
        'Les noms de variables d’environnement MCP doivent utiliser des lettres, des chiffres et _, et ne peuvent pas commencer par un chiffre',
      importUnreadable: 'Les serveurs MCP de ce fichier n’ont pas pu être lus',
      importSse:
        'Il utilise SSE, que Moly ne prend pas en charge. Si le service propose du HTTP simple, ajoutez ce serveur à la main.',
      importTypeUnknown:
        'Moly ne reconnaît pas ce type de serveur et ne sait pas comment s’y connecter.',
      importSubstitution:
        'Il utilise des variables ${…}, que Moly ne remplace pas. Ajoutez-le à la main en écrivant les valeurs en clair.',
      importCredential:
        'Un secret semble écrit dans son adresse ou ses arguments. Ajoutez-le à la main et gardez le secret dans un en-tête ou une variable d’environnement.',
      importHeaders: 'Il définit plus d’un en-tête, et Moly en garde un par serveur.',
      importHeaderHelper:
        'Ses en-têtes viennent d’une commande, et Moly n’exécute pas de commandes.',
      importWorkingDirectory: 'Il définit un dossier de travail, que Moly ne peut pas définir.',
      importFieldInvalid: 'Un de ses champs n’a pas une forme que Moly peut lire.',
      importAdded: 'Il est déjà ajouté à Moly.',
      importNameTaken: 'Moly a déjà un autre serveur nommé {name}.',
      importChanged: 'Il a changé ou a disparu de son fichier depuis la lecture de la liste.',
      importFieldsUnused:
        'Il définit des champs que son type de connexion n’utilise pas, donc Moly perdrait une partie de la configuration.',
      nameCollision:
        'Le serveur MCP « {name} » est aussi défini dans {file}. Renommez-le dans Réglages → Serveurs MCP.',
      migrationSaveFailed:
        'Impossible de déplacer les serveurs MCP dans les Réglages : le fichier d’état n’a pas pu être enregistré. Rien n’a été modifié. Vérifiez l’espace disque libre, puis redémarrez Moly pour réessayer.',
      migrationFailed:
        'Impossible de déplacer les serveurs MCP dans les Réglages : leurs secrets n’ont pas pu être copiés dans le Trousseau. Rien n’a été modifié. Vérifiez le Trousseau, puis redémarrez Moly pour réessayer.',
      migrationCleanupFailed:
        'Les serveurs MCP ont été déplacés dans les Réglages, mais certains anciens secrets du Trousseau n’ont pas pu être supprimés. Moly réessaiera au prochain démarrage.',
      configUnreadable: 'Impossible de lire les serveurs MCP depuis {path}',
      secretMissing: 'secret absent du Trousseau'
    },
    ipc: {
      sender: 'IPC depuis un cadre non fiable',
      invalid: '{name} invalide pour {method}'
    },
    promptNotEditable: 'Seuls les prompts utilisateur en file d’attente peuvent être modifiés',
    promptClaimed: 'Ce prompt est en cours d’envoi. Attendez la réponse.',
    emptyPrompt: 'Saisissez un prompt avant d’enregistrer',
    goalEmpty: 'Saisissez un objectif avant d’enregistrer',
    goalReserved:
      'Un objectif ne peut pas être juste « {objective} ». Décrivez ce que l’agent doit accomplir.',
    goalUnsupported: 'Cet agent ne peut pas mettre en pause ni reprendre un objectif',
    goalWaitFailed: 'Impossible de mettre en pause ou de reprendre l’objectif. Réessayez.',
    goalClearFailed: 'Impossible de retirer l’objectif. Réessayez.',
    goalClearRefused: 'Impossible de retirer l’objectif maintenant : {reason}',
    steerUnavailable:
      'L’envoi dans le tour en cours n’est pas disponible pour ce prompt ou cet agent',
    steerFailed:
      'Impossible d’envoyer ce prompt dans le tour en cours. Il reste dans la file d’attente ; réessayez.',
    spacePolicyRefused: 'Impossible de modifier les autorisations : {message}',
    spacePolicyPartlyKept:
      'Impossible de modifier les autorisations : {message}. Certaines sessions n’ont pas pu revenir en arrière et gardent le nouveau réglage.',
    stopTaskFailed: 'Impossible d’arrêter cette tâche. Réessayez.',
    askTaskEnded: 'Cette tâche est déjà terminée.',
    taskOutputUnreadable: 'Impossible de lire la sortie de cette tâche.',
    stopTaskStillRunning: 'Impossible d’arrêter la tâche {name}, elle tourne toujours.',
    cancelStoppedAgent:
      'L’agent ne s’est pas arrêté, Moly a donc arrêté son processus. Les prompts en file d’attente attendent que vous envoyiez un prompt.',
    restartBusy:
      'Attendez la fin du tour en cours, des sous-agents et des tâches en arrière-plan, puis redémarrez la session.',
    appFileMissing: 'Moly n’a pas trouvé {file} dans son installation. Réinstallez Moly.',
    trayFailed:
      'Moly n’a pas pu ajouter son icône à la zone de notification. Relancez Moly pour retrouver sa fenêtre.',
    keepAwakeFailed: 'Impossible de garder l’ordinateur éveillé. Moly réessaiera.',
    lidHeldElsewhere:
      'Une autre instance de Moly maintient encore le capot pour ses agents : l’action de fermeture du capot reste donc jusqu’à la fin de son travail.',
    lidTestOverride:
      'MOLY_TEST_LID doit être un JSON avec powercfg, un tableau de chaînes : le programme, puis ses arguments, et backupFile, un chemin.',
    lidCommandFailed:
      'Moly n’a pas pu lire ou modifier l’action de fermeture du capot de Windows (powercfg {code}).',
    lidOutputUnreadable:
      'Moly n’a pas pu lire l’action de fermeture du capot dans la sortie de powercfg.',
    lidBackupUnreadable:
      'Moly n’a pas pu lire l’action de fermeture du capot enregistrée dans {path}. Vérifiez « Lorsque je ferme le capot » dans les options d’alimentation de Windows, puis supprimez ce fichier.',
    lidWatchdogArguments:
      'Le gardien du capot a besoin de l’id de processus de Moly et de son fichier journal, ou de --restore.',
    lidWatchdogNotStarted:
      'Moly n’a pas pu démarrer l’assistant qui rétablit l’action de fermeture du capot si Moly se ferme de façon inattendue : {reason}',
    macUserNameUnsafe:
      'Moly ne peut pas autoriser la coupure de la mise en veille pour le nom de compte « {user} » : les règles sudo de macOS ne peuvent pas le contenir sans risque.',
    macSleepUnreadable: 'Moly n’a pas pu savoir avec pmset si la mise en veille du Mac est coupée.',
    macSleepPermissionFailed:
      'macOS n’a pas modifié l’autorisation de Moly de changer la veille : {detail}',
    macSleepPermissionUnreadable:
      'Moly n’a pas pu demander à sudo s’il peut changer la veille du Mac ({code}).',
    macSleepCommandFailed:
      'Moly n’a pas pu lire ni changer la mise en veille du Mac ({command} {code}).',
    macSleepNotSwitchedOn:
      'sudo n’a pas laissé Moly réactiver la veille du Mac. Lancez « sudo pmset -a disablesleep 0 » dans le Terminal pour la réactiver.',
    macSleepWatchdogStopped:
      'L’assistant qui réactive la veille du Mac si Moly se ferme de façon inattendue ne tourne pas. Moly la réactivera alors à son prochain démarrage.',
    macSleepPromptOpen:
      'macOS demande déjà votre mot de passe pour Moly. Répondez d’abord à cette demande.',
    macProcessStartUnreadable:
      'Moly n’a pas pu savoir quand le processus {pid} a démarré (ps {code}).',
    notificationFailed:
      'Impossible d’afficher une notification. Vérifiez les autorisations de notification de Moly dans Réglages Système.',
    notFoundOnPath: '{bin} introuvable dans le PATH',
    notFoundInFolders: '{bin} introuvable. Moly a cherché dans : {folders}',
    cliLauncherUnsupported:
      '{bin} dans {path} est un lanceur de script que Moly ne peut pas exécuter. Installez {bin} avec son programme d’installation natif.',
    cliLauncherTargetMissing:
      '{bin} dans {path} pointe vers un fichier qui n’existe pas. Réinstallez {bin}.',
    cliNeedsNode:
      '{bin} a été installé avec npm et a besoin de node.exe, introuvable dans le Path.',
    gitBashMissing:
      'Git for Windows est introuvable. Installez-le depuis https://git-scm.com/download/win et redémarrez Moly.',
    agentCommandOverride:
      'MOLY_AGENT_COMMAND doit être un tableau JSON de chaînes : le programme, puis ses arguments.',
    start: {
      unsupportedSystem:
        'Moly fonctionne sous macOS et Windows. Elle ne fonctionne pas encore sur ce système.',
      gitForWindowsMissing:
        'Moly a besoin de Git for Windows et ne l’a pas trouvé. Installez-le depuis git-scm.com/download/win avec les options par défaut, puis relancez Moly.',
      getGit: 'Ouvrir la page de téléchargement',
      quit: 'Quitter'
    },
    strict: {
      notOnWindows:
        'Le mode strict n’est pas encore disponible sous Windows. Désactivez-le pour cet espace pour y démarrer des sessions.'
    },
    isolation: {
      unprotectedPath:
        'Moly ne peut pas tenir les agents à l’écart de {path} : seul un chemin complet sur un disque local, comme C:\\Users\\…, peut être protégé. Gardez votre dossier personnel et les dossiers de Moly sur un disque local.',
      noAppData:
        'Windows n’a pas indiqué à Moly ses dossiers AppData, elle ne peut donc pas protéger les identifiants enregistrés. Redémarrez Moly.'
    },
    keychain: {
      notOwned: 'Le service du Trousseau doit commencer par molylab:',
      unsafeName:
        'Le service et le compte du Trousseau ne peuvent pas contenir de guillemets, de barres obliques inverses, de sauts de ligne ni de caractères nuls',
      tooLong: 'Le secret est trop long pour la commande du Trousseau macOS',
      notVerified: 'L’écriture dans le Trousseau n’a pas pu être vérifiée',
      timeout: 'Le Trousseau n’a pas répondu (est-il verrouillé ?)',
      writeFailed: 'L’écriture dans le Trousseau a échoué (code {code})',
      commandFailed: 'La commande du Trousseau a échoué (code {code})',
      commandFailedWithDetail: 'La commande du Trousseau a échoué (code {code}) : {detail}'
    },
    secrets: {
      encryptionUnavailable:
        'Windows ne peut pas chiffrer les secrets de cet utilisateur pour le moment, Moly n’a donc pas enregistré celui-ci. Rien n’a été écrit.',
      undecryptable:
        'Moly n’a pas pu déchiffrer ce secret enregistré. Il a été enregistré par un autre utilisateur Windows ou sur un autre PC. Saisissez-le à nouveau.',
      vaultDamaged:
        'Le coffre de secrets de Moly est illisible et a été mis de côté à côté sous le nom {name}. Saisissez à nouveau vos clés enregistrées.',
      notReady: 'Le coffre de secrets n’est pas encore prêt.',
      notVerified:
        'Moly n’a pas pu vérifier ce secret après l’avoir chiffré et ne l’a donc pas enregistré. Rien n’a été écrit.',
      decryptionUnavailable:
        'Windows ne peut pas déchiffrer les secrets de cet utilisateur pour le moment. Déconnectez-vous de Windows, reconnectez-vous, puis réessayez.'
    },
    worktreeIncludeFailed:
      'Impossible de copier les fichiers locaux du worktree depuis {path}. Le worktree a été créé.',
    worktreeIncludeLimit:
      'La copie des fichiers locaux du worktree s’est arrêtée à la limite de 1 000 fichiers ou 50 Mo.',
    gitBusy: 'Git est occupé dans ce dépôt, réessayez',
    gitFailed: 'L’opération Git a échoué',
    morePaths: '{named} et {count} de plus',
    gitFetchStopFailed:
      '{remote} n’a pas répondu en {seconds} s et la récupération n’a pas pu être arrêtée',
    gitFetchTimeout: '{remote} n’a pas répondu en {seconds} s',
    gitFetchFailed:
      'Impossible de récupérer {remote} ; la branche part de la copie locale. Git : {reason}',
    gitNoMergeBase: '{branch} n’a aucun historique commun avec la branche par défaut',
    gitNoCommits: 'Le dépôt n’a encore aucun commit',
    gitNoBranch: 'Le dépôt n’a aucune branche de départ',
    gitNoBaseRef: 'Branche par défaut introuvable sur origin',
    cliTooOld: '{bin} {minimum} ou plus récent est requis',
    cliVersionFailed: '{bin} --version a échoué',
    cliRunFailed: 'Impossible de lancer {bin}',
    cliTimedOut: '{bin} n’a pas répondu à temps',
    signInAddress: 'Adresse de connexion inattendue ({bin}) : {host}',
    ghLoginUnusable:
      'Moly ne peut pas utiliser la connexion {login} de gh sur cet ordinateur. Ajoutez le compte via le navigateur.',
    signInUnreadable: 'Moly n’a pas pu lire la connexion renvoyée par {bin}. Réessayez.',
    signInLaunch: 'Impossible de lancer {bin}',
    signInInput: 'Impossible de transmettre le code à {bin}',
    signInBrowser: 'Impossible d’ouvrir le navigateur',
    signInCopy: 'Impossible de copier le code de connexion',
    signInCodeIncomplete: 'Collez le code complet de la page de connexion',
    accountLoginEnded: 'La connexion s’est terminée avant que le compte soit connecté.',
    signInNotReady: 'La page de connexion n’est pas encore prête',
    signInNoCode: 'Cette connexion ne demande pas de code',
    cliStatusUnreadable: '{bin} a affiché un statut illisible',
    accountNameEmpty: 'Saisissez un nom de compte.',
    accountNameUnreadable:
      'Les noms de compte ne peuvent pas contenir de sauts de ligne ni d’autres caractères de contrôle.',
    accountNameTooLong: 'Les noms de compte ne peuvent pas dépasser {max} caractères.',
    accountNameTaken: 'Un autre compte de cet agent utilise déjà ce nom.',
    accountLoginBusy: 'Terminez d’abord la connexion en cours',
    accountLoginTimeout: 'La connexion n’a pas abouti à temps. Réessayez.',
    accountIdentityUnreadable:
      'Impossible de lire l’identité de ce compte. Reconnectez-vous depuis Comptes.',
    accountCredentialsRemoveFailed:
      'Impossible de supprimer les identifiants de ce compte du Trousseau',
    accountAlreadyAdded: 'Déjà ajouté en tant que {login}',
    accountSigningIn: 'Terminez la connexion à ce compte avant de le retirer',
    accountSignInNotStopped:
      'La connexion de ce compte n’a pas pu être arrêtée, son dossier est donc toujours utilisé',
    accountInUse: 'Le compte est utilisé par une session en cours',
    accountRemoved: 'Le compte IA de cette session a été retiré. Démarrez une nouvelle session.',
    accountFolderMissing:
      'Dossier du compte introuvable : {path}. Reconnectez-vous depuis Comptes.',
    githubSignedOut: 'Le compte GitHub {login} est déconnecté. Reconnectez-vous depuis Comptes.',
    agentProcessInspectionFailed:
      'Moly n’a pas pu vérifier si des agents de sa dernière exécution tournent encore, elle n’a donc pas démarré.',
    processTableUnreadable: 'Moly n’a pas pu lire la liste des processus en cours depuis Windows.',
    agentStopTimeout: 'Les processus des agents ne se sont pas arrêtés après l’arrêt forcé.',
    agentStartTimeout: '{agent} n’a pas démarré en {minutes} min',
    replayEndTimeout: '{agent} n’a pas fini de charger la session',
    agentExited: 'Le processus de l’agent s’est arrêté (code {code})',
    projectFolderMissing: 'Dossier du projet introuvable : {path}',
    projectFolderUnreadable:
      'Impossible de lire le dossier du projet : {path}. Choisissez un dossier lisible ou modifiez ses autorisations.',
    projectFolderUnwritable:
      'Impossible d’écrire dans le dossier du projet : {path}. Choisissez un dossier accessible en écriture ou modifiez ses autorisations.',
    taskFolderMissing: 'Dossier du worktree introuvable : {path}',
    accountFolderRemoveFailed:
      'Compte retiré, mais son dossier n’a pas pu être supprimé : {reason}',
    accountFolderOutsideRoot: 'Suppression refusée hors du dossier des comptes',
    codexConfigInvalid:
      'Impossible de copier {path} : TOML invalide ligne {line}, colonne {column}',
    projectGitLeftover:
      '{path} n’est pas un dépôt Git fonctionnel. Réparez-le ou supprimez-le, puis réessayez.',
    quitting: 'Moly est en cours de fermeture',
    optionRejected:
      'L’agent n’a pas accepté {value} pour {option}, ce réglage a donc été abandonné : {message}',
    unknown: {
      login: 'Connexion inconnue : {id}',
      project: 'Projet inconnu : {id}',
      space: 'Espace inconnu : {id}',
      task: 'Worktree inconnu : {id}',
      comparison: 'Comparaison inconnue : {id}',
      session: 'Session inconnue : {id}',
      prompt: 'Prompt inconnu : {id}',
      account: 'Compte inconnu : {id}',
      orchestrator: 'Aucun orchestrateur pour le projet {id}',
      goal: 'Objectif inconnu : {id}',
      orchestratorTask: 'Tâche d’orchestrateur inconnue : {id}',
      planTask: 'Le plan n’a pas de tâche {id}',
      question: 'Question inconnue : {id}',
      stop: 'Arrêt inconnu : {id}',
      lesson: 'Leçon inconnue : {id}'
    },
    orchestrator: {
      alreadyAnswered: 'Cette question a déjà reçu une réponse',
      alreadyResolved: 'Cet arrêt est déjà réglé',
      alreadyFinished: 'L’objectif {id} est déjà terminé',
      alreadyLeft: 'L’objectif {id} a déjà quitté la file d’attente',
      notPlanned: 'L’objectif {id} n’a pas de plan à remplacer',
      goalStarted:
        'L’objectif {id} a des tâches déjà commencées, il ne peut donc pas être supprimé',
      alreadyDecided: 'Cette leçon a déjà été gardée ou ignorée',
      notPutAside: 'La tâche {title} n’est pas mise de côté, elle ne peut donc pas être supprimée',
      onHold: 'La tâche {title} est en pause avec son objectif ; reprenez d’abord l’objectif',
      alreadyHeld: 'L’objectif {id} est déjà en pause',
      notHeld: 'L’objectif {id} n’est pas en pause',
      duplicate: {
        goal: 'L’orchestrateur a déjà l’objectif {id}',
        orchestratorTask: 'L’orchestrateur a déjà la tâche {id}',
        question: 'L’orchestrateur a déjà la question {id}',
        stop: 'L’orchestrateur a déjà l’arrêt {id}',
        lesson: 'L’orchestrateur a déjà la leçon {id}'
      },
      goalPlace: 'Un objectif peut aller à une place de 1 à {count}',
      notPlanning: 'L’objectif {id} n’est pas en cours de planification',
      notFailed: 'L’objectif {id} n’attend pas de nouvelle planification',
      noProposal: 'L’objectif {id} n’a aucun plan en attente d’approbation',
      notChecking:
        'La tâche {title} n’est pas en vérification, aucune série de ses tests ne peut donc échouer',
      planNotChecked: 'Le plan de l’objectif {id} n’est pas en cours de vérification',
      noPull: 'La tâche {title} n’a pas de pull request',
      noSent: 'Moly n’a pas ouvert la pull request #{number} avec des tâches prêtes à envoyer',
      notSent: 'La tâche {id} n’est pas dans la pull request #{number}',
      notReadyToSend: 'La tâche {title} n’attend pas dans la branche prête à envoyer',
      notStuck: 'La tâche {title} n’est pas bloquée, il n’y a donc rien à réessayer',
      autoTriesUsed: 'La tâche {title} a épuisé ses essais automatiques, elle attend donc l’auteur',
      noCheckForConflict:
        'La tâche {title} n’a pas de vérifications pour envoyer un conflit avec main à son exécutant',
      noStopToNote:
        'La tâche {title} n’est pas bloquée sur un arrêt enregistré, main ne peut donc pas lui être associé',
      noChangeNotReady:
        'La tâche {title} n’est pas prête, elle ne peut donc pas attendre sans modification de code',
      noChangeNotWaiting: 'La tâche {title} n’attend pas votre décision sans modification de code',
      mergeBatch: {
        running: 'Des tâches sont déjà testées ensemble avant la fusion',
        none: 'Aucune tâche n’est testée avec d’autres avant la fusion',
        members:
          'Seules des tâches prêtes, ou qui relancent leurs tests avant la fusion, peuvent être testées ensemble',
        tooSmall: 'Une seule tâche ne se divise pas : celle qui reste est celle qui a échoué',
        notLanded: 'Toutes les tâches testées ensemble ne sont pas encore dans main'
      },
      notMerged: 'La tâche {title} n’est pas fusionnée, il n’y a donc aucune fusion à annuler',
      fullRunGoing: 'Une exécution complète des tests est déjà en cours',
      noFullRun: 'Aucune exécution complète des tests en cours',
      invalidEvent:
        'Moly a refusé une modification de l’orchestrateur parce qu’elle ne pouvait pas l’enregistrer',
      saveFailed: 'Moly n’a pas pu enregistrer l’orchestrateur dans {path} ({code}).',
      archiveUnreadable: 'L’archive de l’orchestrateur {path} est illisible ({reason}).',
      archiveLine: 'une ligne n’est pas un événement',
      recovered:
        'L’état enregistré d’un orchestrateur était illisible ({reason}) et a été déplacé vers {path}. Il est reparti de zéro.',
      rejected: {
        notJson: 'le fichier n’est pas du JSON',
        backlog: 'le backlog enregistré n’a pas pu être converti en objectifs',
        otherProject: 'le fichier appartient à un autre projet',
        root: 'le fichier',
        version: 'le fichier vient d’une autre version de Moly',
        field: '{field} ne passe pas sa vérification : {check}',
        expected: 'attendu : {expected}',
        oneOf: 'attendu : une valeur parmi {values}',
        format: 'attendu : format {format} valide',
        unknownKind:
          'valeur inconnue pour {discriminator}, peut-être écrite par une version plus récente',
        noShape: 'ne correspond à aucune de ses formes autorisées',
        range: 'hors limites',
        rule: 'enfreint une règle de son schéma'
      },
      projectId: 'Moly ne peut pas tenir d’orchestrateur pour le projet {id}',
      olderThanData:
        'Cette version de Moly est plus ancienne que vos données. Quittez-la et ouvrez celle qui est installée.',
      nothingSetAside: 'Cet orchestrateur n’a aucun tableau mis de côté à restaurer',
      restoreBusy:
        'Le tableau contient du travail. Le restaurer le remplacerait ; recommencez plutôt à zéro.',
      restoreMissing:
        'Le tableau mis de côté n’est pas dans {path}, il ne peut donc pas être restauré.',
      restoreUnreadable: 'Le tableau mis de côté est toujours illisible ({reason}).'
    },
    freezeElsewhere: 'Ce compte est gelé dans un autre espace. Dégelez-le d’abord.',
    freezeInvalid: 'Choisissez un espace et une période qui ne sont pas encore passés.',
    dataNewer:
      'Cette version de Moly est plus ancienne que vos données. Quittez-la et ouvrez celle qui est installée.',
    stateRestored:
      'Moly n’a pas pu lire son état enregistré et a repris sa sauvegarde du {time}. Les modifications suivantes sont perdues.',
    stateRecovered:
      'Moly n’a pu lire ni son état enregistré ni aucune sauvegarde ; elle est repartie de zéro.',
    stateDamagedFile: 'Le fichier illisible se trouve dans {path}.',
    stateFilesKept:
      'Les fichiers que Moly ne peut plus rattacher à une session ou à un espace ont été conservés, et le nettoyage automatique a été désactivé.',
    startupFailed: 'Moly n’a pas pu démarrer',
    quitStateNotSaved: 'Moly n’a pas pu enregistrer l’état de ses sessions en quittant',
    windowPlaceNotSaved:
      'Moly n’a pas pu enregistrer la taille et la position de sa fenêtre : {detail}'
  }
}
