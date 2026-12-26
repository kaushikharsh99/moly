import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const work: Pick<Translation<'fr'>, KeysOf<'work'>> = {
  checkpoint: {
    linkNotAllowed:
      'Windows n’a pas laissé Moly restaurer le lien {path}. Activez le mode développeur dans les paramètres de Windows et annulez à nouveau.',
    sparse: 'Les points de contrôle ne prennent pas en charge les sparse checkouts',
    unmerged: 'Résolvez la fusion avant d’envoyer un lot',
    untracked:
      'Trop de fichiers non suivis pour le point de contrôle ({count}) ; ajoutez-les à .gitignore',
    missing: 'Les données de ce point de contrôle n’existent plus',
    conflict:
      'Des fichiers ont changé après ce point de contrôle : {paths}. Résolvez les conflits avant de revenir en arrière',
    unsafePath: 'Ce chemin n’est pas un fichier sûr dans le worktree',
    changed: 'Un fichier a changé pendant la capture du point de contrôle ; réessayez',
    timedOut: 'L’enregistrement du point de contrôle a duré plus de {seconds} s et a été arrêté',
    paused:
      'Les points de contrôle sont suspendus dans ce worktree pendant {minutes} min après {count} enregistrements lents d’affilée',
    rollback:
      'Le retour en arrière a échoué et certains fichiers n’ont pas pu être restaurés ; leurs copies sont gardées à côté, en fichiers .moly-*'
  },
  execution: {
    merge: 'Mode de fusion',
    inherit: 'Hériter ({policy})',
    manual: 'Manuel',
    pr: 'Pull request',
    'pr-auto': 'Pull request avec fusion automatique',
    direct: 'Direct',
    localMerge: 'Comment le travail terminé arrive dans le dossier local',
    localHint:
      'Ce projet n’a pas de dépôt distant. Choisissez comment le travail d’une session terminée arrive dans votre dossier local {path}.',
    remoteFailed: 'Impossible de lire les dépôts distants de ce projet.',
    local: {
      ask: 'Me demander',
      merge: 'Fusionner automatiquement',
      orchestrator: 'Confier à l’orchestrateur',
      manual: 'Manuel'
    },
    localLines: {
      ask: 'Une question sous le chat quand une session se termine, avant toute fusion.',
      merge:
        'Fusionne dès la fin de la session, avec possibilité d’annuler. Demande d’abord si quelque chose entre en conflit ou si le dossier a des modifications non enregistrées.',
      orchestrator:
        'L’orchestrateur vérifie le travail, puis le fusionne à son tour avec les autres tâches.',
      manual: 'Le travail reste sur la branche de la session ; vous le fusionnez vous-même.'
    },
    spawnedBy: 'lancée par {label}',
    queued: 'En attente de mémoire libre'
  },
  remove: {
    title: 'Retirer cette session ?',
    what: '{agent} · {task}',
    body: 'Moly arrête l’agent et supprime le chat de cette session, les messages en file d’attente et leurs images, les fichiers de passation et le journal de session propre à l’agent. Les fichiers et le git du worktree restent.',
    bodyNoLog:
      'Moly arrête l’agent et supprime le chat de cette session, les messages en file d’attente et leurs images, et les fichiers de passation. Les fichiers et le git du worktree restent.',
    previous: 'Ses sessions archivées sont aussi supprimées ({count}).',
    background: 'Son travail en arrière-plan s’arrête ({count} en cours).',
    helpers: 'Les sessions qu’elle a lancées restent.',
    logUnnamed:
      'Le journal de session propre à l’agent {agent} reste : Moly ne peut pas déduire le nom du fichier à partir de l’ID de cette session.',
    unverified:
      'L’agent {agent} a changé depuis la dernière vérification de Moly. Lancez d’abord l’autovérification, sinon une partie de son journal de session pourrait rester.',
    openElsewhere: 'Si cette session est ouverte dans un terminal, fermez-la d’abord là-bas.',
    undo: 'Cette action est irréversible.',
    confirm: 'Retirer',
    removing: 'Retrait…',
    unfinished: 'Le retrait n’a pas abouti. Retirez-la à nouveau.'
  },
  delete: {
    taskMenu: 'Supprimer le worktree…',
    projectMenu: 'Supprimer le projet…',
    spaceButton: 'Supprimer l’espace…',
    taskTitle: 'Supprimer ce worktree ?',
    projectTitle: 'Supprimer ce projet ?',
    spaceTitle: 'Supprimer cet espace ?',
    taskBody:
      'Arrête ses sessions, puis les supprime avec leurs journaux, son dossier et sa branche locale.',
    taskStays: 'Sa branche distante, l’éventuelle pull request et le dossier du dépôt restent.',
    projectBody:
      'Supprime chaque worktree ci-dessous avec ses sessions, journaux, dossier et branche locale.',
    projectStays: 'Le dépôt {path} reste, avec ses branches distantes et ses pull requests.',
    spaceBody:
      'Supprime chaque worktree ci-dessous avec ses sessions, journaux, dossier et branche locale, puis le dossier personnel du mode strict et la configuration propre à cet espace. Les dépôts, les branches distantes et les pull requests restent.',
    spaceAccounts:
      'Les comptes restent connectés et gardent leurs dossiers ; seul leur lien avec cet espace disparaît.',
    noTasks: 'Aucun worktree.',
    noProjects: 'Aucun projet.',
    checking: 'Recherche de travail non enregistré…',
    uncommitted: 'Modifications sans commit dans son dossier ({count})',
    commits:
      'Commits de ce worktree absents de tout dépôt distant et de toute autre branche ({count})',
    nothingLost:
      'Rien de non enregistré : son travail est commité et se trouve sur un dépôt distant ou une autre branche.',
    checkFailed: 'Impossible de chercher du travail non enregistré : {message}',
    previewFailed:
      'Impossible de vérifier ce qui serait perdu, donc rien ne peut être supprimé : {message}',
    repoMissing:
      'Le dossier du dépôt {path} est introuvable : ses worktrees n’ont donc plus de branches à garder. Leurs sessions et les dossiers de worktree créés par Moly sont supprimés.',
    taskRepoMissing:
      'Le dossier du dépôt {path} est introuvable, et sa branche locale a disparu avec lui. Ses sessions sont supprimées, ainsi que son dossier de worktree s’il a été créé par Moly.',
    changed:
      'Quelque chose a changé depuis la vérification, donc rien n’a été supprimé. Regardez ce qui serait perdu maintenant avant de supprimer.',
    noMessage: 'L’échec n’a donné aucune raison. Fermez cette fenêtre et réessayez.',
    failedNotice: 'Impossible de supprimer {name} : {message}',
    busy: '{task} : un agent y travaille. Arrêtez d’abord son tour.',
    lastSpace: 'Le dernier espace ne peut pas être supprimé.',
    undo: 'Cette action est irréversible.',
    confirm: 'Supprimer',
    deleting: 'Suppression…'
  },
  risk: {
    safe: {
      tests: 'Lance les tests du projet · Ne change rien',
      checks: 'Cherche des erreurs dans le code · Ne change rien',
      history: 'Consulte l’historique du projet · Ne change rien',
      reads: 'Lit seulement des fichiers · Ne change rien'
    },
    local: 'Modifie des fichiers dans ce worktree',
    outside: 'Sort de ce worktree : {what}',
    reasons: {
      deletes: 'supprime des fichiers',
      network: 'utilise le réseau',
      publishes: 'publie du code',
      elsewhere: 'utilise des fichiers ailleurs sur ce Mac'
    },
    unknown:
      'Moly ne sait pas ce que cela fait. Ouvrez le chat et demandez à {agent} de l’expliquer.'
  },
  goal: {
    label: 'Objectif',
    set: 'Fixer un objectif',
    setLabel: 'Objectif pour {agent}',
    placeholder: 'Quel objectif pour {agent} ?',
    save: 'Fixer',
    pause: 'Suspendre',
    resume: 'Reprendre',
    remove: 'Retirer l’objectif',
    unconfirmed: 'Non confirmé',
    unconfirmedHint: 'Conservé d’avant le rechargement. {agent} ne l’a pas encore signalé.',
    status: {
      active: 'Actif',
      paused: 'En pause',
      blocked: 'Bloqué',
      limited: 'Limite atteinte',
      complete: 'Atteint'
    },
    iterations: {
      one: '{count} itération',
      many: '{count} itérations'
    },
    mark: 'Objectif : {objective}'
  },
  background: {
    label: 'Travail en arrière-plan',
    waiting: 'À vous : {count}',
    sessions: 'Sessions',
    tasks: 'Tâches en arrière-plan',
    sessionCount: {
      one: '{count} session',
      many: '{count} sessions'
    },
    taskCount: {
      one: '{count} tâche',
      many: '{count} tâches'
    },
    countRunning: '{counts} en cours',
    stopSessions: 'Arrêter les sessions',
    stopTasks: 'Arrêter les tâches',
    stopAllTitle: 'Arrête : {work}',
    stoppedSession: 'session « {name} »',
    kind: {
      helper: 'sous-agent',
      shell: 'shell',
      workflow: 'flux de travail',
      monitor: 'monitor',
      task: 'tâche'
    },
    lastTool: 'Dernier outil · {tool}',
    toolUses: {
      one: '{count} appel d’outil',
      many: '{count} appels d’outils'
    },
    context: 'contexte',
    stop: 'Arrêter',
    stopLabel: 'Arrêter {name}',
    stopAll: 'Tout arrêter',
    ask: 'Demander',
    askLabel: 'Poser une question sur {name}',
    openLabel: 'Voir les détails : {name}',
    command: 'Commande',
    output: 'Dernière sortie',
    outputUnavailable: 'Impossible de lire la sortie.',
    helperCannotStop: 'Ne peut pas être arrêté seul'
  },
  writes: {
    waiting: 'En attente : {label} doit finir son tour',
    waitingForEdit: 'En attente de la fin d’une modification de ce worktree',
    busy: '{label} modifie ce worktree. Réessayez quand ce sera fini.',
    editing: 'Une autre modification de ce worktree est en cours. Réessayez quand elle sera finie.'
  },
  work: {
    checker: {
      name: '{skill} · {title}',
      startFailed: 'Moly n’a pas pu lancer la vérification {skill} sur « {title} » : {message}',
      gaveUp:
        'La vérification {skill} sur « {title} » s’est terminée sans rapport, même après {count} rappels. Ouvrez sa session pour voir pourquoi.',
      couldNotRun: 'la vérification {skill} n’a pas pu s’exécuter : {reason}',
      didNotReport: 'la vérification n’a pas rendu de rapport après {count} rappels',
      couldNotStart: 'la vérification n’a pas pu démarrer : {message}',
      noAgentStarts:
        'aucun agent ne peut démarrer dans cet espace ; ajoutez un compte dans les réglages de l’espace',
      noAgentSees:
        'aucun agent ici ({agents}) ne voit la compétence {skill} ; rendez-la visible à l’un d’eux dans Skill Manager'
    },
    flow: {
      invalid:
        'Un préréglage de vérification demande au moins une compétence, chacune une seule fois.',
      placeFailed:
        'Les compétences ajoutées n’ont pas toutes pu être placées dans l’espace de cette session, donc le préréglage de vérification reste inchangé. Les copies déjà placées restent dans l’espace.\n{reasons}',
      noSpace: 'Le projet de cette session n’a pas d’espace où placer les compétences ajoutées.'
    },
    unknownItem: 'L’élément de travail {item} n’existe pas. Éléments de travail : {items}.',
    saveFailed: 'Moly n’a pas pu enregistrer ce rapport. Réessayez.',
    loadFailed: 'Impossible de lire les vérifications de cette session ({code}).',
    badChain:
      'Le fichier des vérifications de cette session porte un nom que Moly ne peut pas utiliser.',
    status: {
      building: 'En construction',
      checking: 'En vérification',
      closed: 'Fermé par l’auteur',
      checkingStep: 'En vérification · étape {n} sur {of}',
      stuck: {
        one: 'Bloqué · relancé {count} fois',
        many: 'Bloqué · relancé {count} fois'
      },
      done: 'Terminé'
    },
    pip: {
      passed: 'réussi',
      'self-check': 'autovérification',
      skipped: 'ignorée',
      running: 'en cours',
      waiting: 'en attente',
      'no-report': 'aucun rapport',
      'lost-contact': 'contact perdu'
    },
    line: {
      open: 'Ouvrir le préréglage de vérification',
      step: 'étape {n} sur {of}',
      stuck: {
        one: 'bloqué, relancé {count} fois',
        many: 'bloqué, relancé {count} fois'
      },
      moreBuilding: {
        one: '{count} autre en construction',
        many: '{count} autres en construction'
      },
      moreChecking: {
        one: '{count} autre en vérification',
        many: '{count} autres en vérification'
      },
      remarksFixed: '{remarks} · corrigées : {fixed}',
      declined: {
        one: '{count} remarque importante refusée',
        many: '{count} remarques importantes refusées'
      }
    },
    panel: {
      tab: 'Préréglage de vérification',
      close: 'Fermer le panneau',
      heading: 'Préréglage de vérification de cette session',
      source: 'Depuis « {name} »',
      fixesStep: 'Corrections',
      testsOnlyStep: 'Tests seuls',
      testsOnlyChecked: 'tests vérifiés : ils contrôlent toujours la même chose',
      work: 'Travail',
      counts: 'Ouverts : {open} · Terminés : {done}',
      selfCheck: 'autovérification',
      skipped: 'ignorée par l’auteur',
      running: 'en cours…',
      waiting: 'en attente',
      afterChecks: 'après les vérifications',
      fixesWaiting: 'en attente de décisions',
      noReport: 'aucun rapport depuis {minutes} min',
      lostContact: 'la session a perdu le contact',
      closedUnreported: 'fermé sans rapport',
      fixesDone: 'terminées',
      noRemarks: 'aucune remarque',
      remarks: {
        one: '{count} remarque',
        many: '{count} remarques'
      },
      fixed: 'corrigées : {count}',
      declined: 'refusées : {count}',
      remarkFixed: 'Corrigée',
      remarkDeclined: 'Refusée',
      remarkOutside: 'Hors de ce travail',
      remarkOpen: 'Pas encore de décision',
      look: 'À examiner',
      lookStuck: 'L’agent s’est arrêté avant de finir les vérifications, même après des relances.',
      lookDeclined: 'Une remarque importante a été refusée : « {remark} »',
      lookReason: 'Agent : {reason}',
      fixAnyway: 'Corriger quand même',
      dismiss: 'Ignorer',
      runAgain: 'Relancer',
      skipStep: 'Passer cette étape',
      closeItem: 'Fermer l’élément',
      undoSkip: 'Annuler le saut',
      reopen: 'Rouvrir',
      runAsk: 'Relancer {step} ?',
      runBody: 'Moly relance cette vérification de « {title} ».',
      runBusy: 'Lancement…',
      skipAsk: 'Passer {step} ?',
      skipBody:
        'L’étape est marquée comme passée par l’auteur et « {title} » continue sans son rapport. Vous pouvez annuler.',
      skipBusy: 'Saut…',
      closeAsk: 'Fermer « {title} » ?',
      closeBody:
        'L’élément se termine avec les remarques qu’il a déjà ; les rapports qui arrivent encore sont gardés. Vous pouvez le rouvrir.',
      closeBusy: 'Fermeture…',
      unchecked: 'Modifié sans élément de travail ouvert',
      checkChanges: 'Vérifier ces modifications',
      edit: 'Modifier',
      apply: 'Appliquer',
      undoRemove: 'Annuler le retrait',
      added: 'ajoutée',
      removed: 'retirée',
      find: 'Chercher une compétence',
      fromLibrary: 'De la bibliothèque',
      noMatch: 'Aucune compétence de la bibliothèque ne correspond.',
      applyHint:
        'S’applique aux éléments de travail encore en construction et aux nouveaux. Ceux en vérification gardent leurs étapes.',
      saveAs: 'Enregistrer comme préréglage de vérification…',
      saveName: 'Nom du préréglage de vérification',
      save: 'Enregistrer',
      saved: 'Enregistré sous « {name} » dans Skill Manager.',
      turnOff: 'Désactiver le préréglage de vérification pour cette session',
      turnOffChecks: 'Désactiver les vérifications',
      offHint: 'Aucune vérification ne sera lancée pour le nouveau travail dans cette session.',
      checksOff:
        'Les vérifications sont désactivées pour le nouveau travail. Encore ouverts : {items}.',
      done: 'Terminés : {count}',
      empty:
        'Aucun élément de travail pour l’instant. L’agent en ouvre un pour chaque partie du travail.'
    },
    dot: {
      stuck: 'Bloqué : l’agent s’est arrêté avant de finir les vérifications',
      declined: 'Une remarque importante a été refusée',
      landed: 'La branche a été fusionnée avec des étapes restantes'
    },
    noUnchecked: 'Aucune modification non vérifiée à vérifier.',
    skip: {
      skipped: '{step} est déjà ignorée.',
      building:
        '{item} est encore en construction, il n’y a donc encore rien à ignorer ni à fermer.',
      reported: '{step} a déjà rendu son rapport, il n’y a donc rien à ignorer.',
      notSkipped: '{step} n’a pas été ignorée, il n’y a donc rien à annuler.'
    },
    close: {
      done: '{item} est déjà terminé, il n’y a donc rien à fermer.',
      notClosed: '{item} n’a pas été fermé, il n’y a donc rien à rouvrir.'
    },
    runAgain: {
      done: '{item} est déjà terminé, il n’y a donc rien à relancer.',
      notWaiting: '{step} n’attend aucun rapport, il n’y a donc rien à relancer.',
      running: '{step} tourne encore dans sa propre session.',
      fixingTests:
        'Des tests en échec sont en cours de correction ici, et seuls les tests vérifient cette correction. Les vérifications se lancent quand ils passent.',
      toolsOff:
        'Cette session ne peut plus rendre compte des vérifications, l’étape ne peut donc pas être relancée ici. Passez-la ou fermez l’élément.'
    },
    notDeclined: 'La remarque {finding} n’a pas été refusée, il n’y a donc rien à renvoyer.',
    notActive: 'Cette session n’est plus active.',
    checksOff: 'Les vérifications sont déjà désactivées pour cette session.',
    lostTools:
      'Les outils du flux de travail sont désactivés dans cette session ; impossible de rendre compte pour : {items}',
    restoreTools: 'Rétablir',
    notLost:
      'Les outils du flux de travail de cette session ne sont pas désactivés, il n’y a rien à rétablir.',
    findings: {
      one: '{count} remarque',
      many: '{count} remarques'
    },
    unchecked: {
      one: '{count} modification non vérifiée',
      many: '{count} modifications non vérifiées'
    }
  }
}
