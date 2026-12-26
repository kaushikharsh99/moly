import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const orchestrator: Pick<Translation<'fr'>, KeysOf<'orchestrator'>> = {
  localMerge: {
    locked: 'Le travail de cette session est en cours de fusion dans le dossier local',
    pulling:
      'Les changements récents du dossier local sont en cours d’intégration dans cette branche',
    notOffered: 'Moly n’apporte pas le travail de cette session dans le dossier local.',
    askedToCommit:
      'Demandé à {sessions} de committer les fichiers pas encore enregistrés dans git.',
    nothingToCommit: 'Tous les fichiers sont déjà committés. Relancez la fusion.',
    refused: {
      pullFailed:
        'Impossible d’apporter les nouveaux changements de {target} dans {branch} : {reason}. Rien n’a été fusionné dans le dossier local.'
    },
    undo: {
      none: 'Moly n’a pas fusionné ce travail dans le dossier local, il n’y a donc rien à annuler.',
      moved:
        '{target} a changé depuis la fusion, Moly ne peut donc pas la retirer. Rien n’a été modifié.',
      failed:
        'La fusion n’a pas pu être retirée de la branche {target} : {reason}. Rien n’a été modifié.',
      refused: {
        mainDirty:
          'Le dossier local a des changements non enregistrés dans git. Faites-en un commit ou mettez-les de côté avec stash, puis annulez à nouveau. Rien n’a été modifié.',
        detached:
          'Le dossier local n’est sur aucune branche. Passez-le sur {target}, puis annulez à nouveau. Rien n’a été modifié.',
        notOnTarget:
          'Le dossier local est sur {current}, pas sur {target}. Passez-le sur {target}, puis annulez à nouveau. Rien n’a été modifié.'
      }
    },
    openFailed: 'Impossible d’ouvrir le dossier du projet {project}.',
    patch: {
      title: 'Enregistrer le travail comme patch',
      filter: 'Patch',
      empty:
        'La branche {branch} ne modifie aucun fichier par rapport à {target} : il n’y a pas de patch à enregistrer.',
      saveFailed: 'Impossible d’enregistrer le patch dans {path} : {reason}'
    },
    bar: {
      label: 'Travail et dossier local',
      ahead: {
        one: '{count} commit n’est pas encore dans votre dossier local.',
        many: '{count} commits ne sont pas encore dans votre dossier local.'
      },
      merge: 'Fusionner dans le dossier local',
      give: 'Donner à l’orchestrateur',
      always: 'Toujours fusionner',
      notNow: 'Plus tard',
      merged: 'Fusionné dans votre dossier local.',
      hide: 'Masquer',
      inFolder: 'Ce travail est déjà dans votre dossier local.',
      undo: 'Annuler',
      openFolder: 'Ouvrir le dossier',
      refused: {
        unsaved: {
          one: '{count} fichier du dossier local a des changements non enregistrés dans git, donc rien n’a été fusionné.',
          many: '{count} fichiers du dossier local ont des changements non enregistrés dans git, donc rien n’a été fusionné.'
        },
        uncommitted: {
          one: '{count} fichier n’est pas encore enregistré dans git, donc rien n’a été fusionné.',
          many: '{count} fichiers ne sont pas encore enregistrés dans git, donc rien n’a été fusionné.'
        },
        detached:
          'Le dossier local n’est sur aucune branche, donc rien n’a été fusionné. Passez-le sur {target}, puis réessayez.',
        notOnTarget:
          'Le dossier local est sur {current}, pas sur {target}, donc rien n’a été fusionné. Passez-le sur {target}, puis réessayez.',
        untrackedDiffer: {
          one: '{count} fichier hors de git dans le dossier local diffère de ce travail, donc rien n’a été fusionné. Déplacez-le ou supprimez-le, puis réessayez.',
          many: '{count} fichiers hors de git dans le dossier local diffèrent de ce travail, donc rien n’a été fusionné. Déplacez-les ou supprimez-les, puis réessayez.'
        }
      },
      waits: {
        unsaved: {
          one: '{count} fichier du dossier local a des changements non enregistrés dans git, donc rien n’a été fusionné. La fusion se fera d’elle-même dès qu’ils seront enregistrés.',
          many: '{count} fichiers du dossier local ont des changements non enregistrés dans git, donc rien n’a été fusionné. La fusion se fera d’elle-même dès qu’ils seront enregistrés.'
        },
        uncommitted: {
          one: '{count} fichier n’est pas encore enregistré dans git, donc rien n’a été fusionné. La fusion se fera d’elle-même dès qu’il sera enregistré.',
          many: '{count} fichiers ne sont pas encore enregistrés dans git, donc rien n’a été fusionné. La fusion se fera d’elle-même dès qu’ils seront enregistrés.'
        },
        detached:
          'Le dossier local n’est sur aucune branche, donc rien n’a été fusionné. La fusion se fera d’elle-même dès qu’il sera de retour sur {target}.',
        notOnTarget:
          'Le dossier local est sur {current}, pas sur {target}, donc rien n’a été fusionné. La fusion se fera d’elle-même dès qu’il sera de retour sur {target}.',
        untrackedDiffer: {
          one: '{count} fichier hors de git dans le dossier local diffère de ce travail, donc rien n’a été fusionné. La fusion se fera d’elle-même dès qu’il sera déplacé ou supprimé.',
          many: '{count} fichiers hors de git dans le dossier local diffèrent de ce travail, donc rien n’a été fusionné. La fusion se fera d’elle-même dès qu’ils seront déplacés ou supprimés.'
        }
      },
      tryAgain: 'Réessayer',
      clash:
        'Votre dossier a changé aux mêmes endroits que ce travail. La session n’a pas pu les combiner.',
      fixIt: 'Corriger',
      askToCommit: 'Demander de committer',
      more: 'Plus',
      fileCount: { one: '{count} fichier', many: '{count} fichiers' },
      given: 'Chez l’orchestrateur : position {place} dans sa file de fusion.',
      openInOrchestrator: 'Ouvrir dans l’orchestrateur',
      files: 'Fichiers',
      showFiles: 'Afficher les fichiers',
      hideFiles: 'Masquer les fichiers',
      savePatch: 'Enregistrer comme patch'
    },
    fixing: {
      text: 'Correction d’un conflit avec des changements plus récents',
      stop: 'Arrêter'
    }
  },
  compare: {
    title: 'Comparaison',
    taskTitle: '{title} · {agent}',
    held: 'Ce travail est encore en cours de comparaison. Choisissez d’abord un résultat ou rejetez-les tous.',
    discarding: 'Ce worktree est en cours de suppression',
    remoteChanged:
      'Le dépôt distant de ce projet a été ajouté ou retiré depuis le départ des agents, un choix a donc maintenant un autre effet. Choisissez à nouveau pour voir lequel.',
    notCompared: '{agent} ne fait pas partie de cette comparaison.',
    notReady: '{agent} n’a pas encore de résultat à utiliser.',
    nothingToMerge:
      '{agent} n’a fait aucun commit qui ne soit pas déjà dans votre dossier local, il n’y a donc rien à fusionner.',
    nothingToKeep: '{agent} n’a rien changé, il n’y a donc rien à garder.',
    decided: 'Vous avez déjà tranché cette comparaison.',
    undecided: 'Choisissez d’abord un résultat ou rejetez-les tous.',
    discardFailed: 'Impossible de supprimer le worktree de {agent} : {message}',
    cutOff: 'Moly s’est fermée avant de pouvoir lancer cet agent.',
    overLimit:
      'Votre limite est de {limit} comptes par comparaison. Laissez un agent de côté, ou augmentez-la dans Réglages › Comparer des agents.',
    needsPreset:
      'Vos réglages demandent un préréglage de revue. Choisissez-en un, ou changez cela dans Réglages › Comparer des agents.',
    noPresets:
      'Vos réglages demandent un préréglage de revue, et il n’y en a pas encore. Créez-en un dans Skill Manager, ou changez cela dans Réglages › Comparer des agents.',
    start: {
      agents: 'Comparer des agents',
      about:
        'Confiez le même travail à 2 ou 3 agents, chacun dans son propre worktree. Moly lance les tests du projet sur chaque résultat, et vous choisissez celui à garder.',
      text: 'Ce qu’il faut construire',
      textPlaceholder: 'Décrivez le travail. Chaque agent reçoit les mêmes mots.',
      choose: 'Agents (2 ou 3)',
      pickMore: 'Choisissez au moins 2 agents à comparer.',
      accounts: 'Comptes',
      accountOf: 'Compte pour {agent}',
      createsBranches: {
        one: 'Crée {count} branche depuis',
        many: 'Crée {count} branches depuis'
      },
      uses: {
        one: 'Utilise {count} compte sur votre limite de {limit}',
        many: 'Utilise {count} comptes sur votre limite de {limit}'
      },
      submit: { one: 'Lancer {count} agent', many: 'Lancer {count} agents' }
    },
    settings: {
      title: 'Comparer des agents',
      lead: 'Confiez le même travail à 2 ou 3 agents et gardez un résultat. Voici comment commence une nouvelle comparaison.',
      agents: 'Agents à comparer',
      agentsLine: 'Une nouvelle comparaison commence avec eux. Choisissez-en 2 ou 3.',
      noAccount: '{agent} n’a pas de compte, une comparaison commence donc sans lui.',
      checks: 'Vérifications',
      preset: 'Préréglage de revue',
      presetLine:
        'Une nouvelle comparaison commence avec lui. Modifiez les préréglages dans Skill Manager.',
      presetGone: 'Le préréglage choisi ici n’existe plus. Choisissez-en un autre.',
      editPresets: 'Modifier dans Skill Manager',
      needsPreset: 'Toujours utiliser un préréglage de revue',
      needsPresetLine:
        'Une comparaison ne démarre qu’avec un préréglage de revue, pour que chaque résultat montre ce que les vérifications ont trouvé.',
      noPresets:
        'Il n’y a pas encore de préréglage de revue. Créez-en d’abord un dans Skill Manager.',
      usage: 'Utilisation',
      maxAccounts: 'Comptes qu’elle peut utiliser',
      maxAccountsLine:
        'Chaque agent travaille avec son propre compte. Si passer sur un autre compte faisait dépasser ce nombre à la comparaison, l’agent attend que sa limite soit réinitialisée.',
      accounts: 'Vos comptes en ce moment',
      noAccounts: 'Aucun compte pour l’instant. Ajoutez-en dans Réglages › Comptes.'
    },
    comparing: { one: 'Comparaison de {count} agent', many: 'Comparaison de {count} agents' },
    ready: {
      one: '{count} résultat prêt à comparer',
      many: '{count} résultats prêts à comparer'
    },
    noneReady: 'Aucun agent n’a terminé avec un résultat à utiliser',
    unfinished: 'Votre décision est encore en cours d’application',
    results: 'Comparer les résultats',
    open: 'Ouvrir la comparaison',
    menu: 'Actions de la comparaison {title}',
    remove: 'Retirer de la liste',
    state: {
      starting: 'Démarrage',
      running: 'Au travail',
      waiting: 'Vous attend',
      paused: 'En pause',
      finished: 'Terminé',
      stopped: 'Arrêté',
      failed: 'Échec',
      removed: 'Supprimé',
      merged: 'Fusionné',
      undone: 'Fusion annulée',
      kept: 'Gardé',
      discarded: 'Écarté'
    },
    page: {
      intro:
        'Les agents font le même travail, chacun dans son propre worktree. Lisez ce que chacun a fait, puis choisissez celui à garder.',
      rejectAll: 'Tout rejeter',
      workedFor: 'a travaillé {time}',
      account: 'avec {account}',
      report: 'Ce que {agent} dit avoir fait',
      noReport: '{agent} n’a pas laissé de message final.',
      notDone: '{agent} n’a pas encore terminé.',
      whyFailed: 'Pourquoi il s’est arrêté',
      notStarted: 'Moly n’a pas pu lancer cet agent',
      openChat: 'Ouvrir le chat',
      tryIt: 'Essayer',
      use: 'Utiliser celui-ci',
      stillWorking:
        'Vous pourrez utiliser ce résultat quand {agent} y aura travaillé et se sera arrêté.',
      deletedNote: 'Le worktree, sa branche et ses chats sont supprimés.',
      kept: 'Fusionné dans votre dossier local.',
      undoneNote: 'La fusion a été annulée. Le worktree et sa branche sont toujours là.',
      goesOn: 'Continue comme un worktree ordinaire.',
      undo: 'Annuler cette fusion'
    },
    result: {
      suggested: 'Suggéré',
      why: {
        only: '{agent} est le seul dont le travail en commits a passé une vérification sans en échouer aucune. À vous de choisir.',
        checks: '{agent} a passé le plus de vérifications. À vous de choisir.',
        remarks:
          '{agent} a passé autant de vérifications que les autres et laisse le moins de remarques. À vous de choisir.'
      },
      changed: 'Ce qui a changé',
      open: 'Ce qui reste en suspens',
      saidBy: 'selon {agent}',
      openUnsaid: '{agent} n’a pas dit ce qui reste en suspens.',
      files: { one: '{count} fichier modifié', many: '{count} fichiers modifiés' },
      noFiles: 'Aucun commit ne modifie de fichier.',
      moreFiles: {
        one: 'Afficher {count} autre fichier',
        many: 'Afficher {count} autres fichiers'
      },
      unlisted: { one: 'et {count} autre fichier', many: 'et {count} autres fichiers' },
      binary: 'pas du texte',
      uncommitted: {
        one: '{count} fichier n’est pas encore enregistré dans git.',
        many: '{count} fichiers ne sont pas encore enregistrés dans git.'
      },
      checks: 'Vérifications',
      noReview: 'Aucune vérification du préréglage n’a été faite.',
      review: 'Vérification',
      step: {
        passed: 'Réussie',
        'self-check': 'A vérifié son propre travail',
        skipped: 'Ignorée',
        waiting: 'Pas encore faite'
      },
      stuck: 'Arrêtée avant la fin',
      remarks: 'Remarques',
      fixed: { one: '{count} corrigée', many: '{count} corrigées' },
      left: { one: '{count} restante', many: '{count} restantes' },
      tests: 'Tests',
      testsPassed: { one: '{count} réussi', many: '{count} réussis' },
      testsFailed: '{failed} sur {total} en échec',
      testsAllPassed: 'Réussis',
      testsBroken: 'En échec',
      testsNext: 'Pas encore lancés',
      runTests: 'Relancer les tests',
      noTests: {
        uncommitted: 'Aucun test lancé : tout le travail n’est pas dans des commits.',
        noCommand: 'Aucun test lancé : le projet n’a pas de commande de test.',
        dependencies: 'Aucun test lancé : les paquets du projet ne sont pas installés.',
        timedOut: 'Les tests ne se sont pas terminés à temps.',
        notStarted: 'Impossible de lancer les tests.',
        unknown: 'Aucun test lancé.'
      },
      verdict: {
        passed: { one: '{count} vérification réussie', many: '{count} vérifications réussies' },
        failed: { one: '{count} vérification en échec', many: '{count} vérifications en échec' },
        left: { one: '{count} remarque restante', many: '{count} remarques restantes' },
        waiting: 'Vérifications pas terminées'
      }
    },
    refused: {
      title: 'Le travail de {agent} n’a pas été fusionné, et rien n’a été supprimé.',
      clash:
        'Votre dossier a changé aux mêmes endroits que le travail de {agent}, git ne peut donc pas les réunir. Choisissez un autre résultat, ou demandez à {agent} dans son chat de résoudre le conflit.',
      inFolder: 'Votre dossier local contient déjà le travail de {agent}.',
      retry: 'Réessayer'
    },
    banner: {
      merging: 'Fusion du résultat de {agent}…',
      discarding: 'Suppression des worktrees que vous n’avez pas gardés…',
      finish: 'Terminer la suppression',
      merged: 'Le résultat de {agent} est fusionné dans votre dossier local.',
      mergedNote:
        'Les autres worktrees, leurs branches et leurs chats sont supprimés. Le compte rendu de chaque agent est gardé ici.',
      asking: 'Demande à {agent} de continuer avec sa branche…',
      kept: 'Vous avez gardé le résultat de {agent}.',
      undone: 'La fusion de {agent} a été annulée.',
      undoneNote:
        'Votre dossier local est revenu à son état d’avant. Le worktree de {agent} est toujours là ; les résultats supprimés ne reviennent pas.',
      rejected: 'Vous avez rejeté tous les résultats. Rien n’a été fusionné.',
      rejectedNote:
        'Tous les worktrees, leurs branches et leurs chats sont supprimés. Le compte rendu de chaque agent est gardé ici.'
    },
    pick: {
      title: 'Fusionner le résultat de {agent} ?',
      merge: 'Moly fusionne la branche {branch} dans votre dossier local.',
      deletes:
        'Elle supprime ensuite le worktree, la branche et les chats de tous les autres agents ({agents}), fichiers sans commit compris. Ils ne reviennent pas, même si vous annulez la fusion.',
      stops: 'Les agents encore au travail sont arrêtés.',
      refused: 'Si la fusion est refusée, rien n’est supprimé.',
      confirm: 'Fusionner le résultat de {agent}',
      busy: 'Fusion…'
    },
    keep: {
      title: 'Garder le résultat de {agent} ?',
      manual:
        'Moly garde la branche {branch}. Rien n’est poussé ni fusionné ; c’est à vous de le faire.',
      pr: 'Moly garde la branche {branch} et demande à {agent} de la pousser et d’ouvrir une pull request.',
      'pr-auto':
        'Moly garde la branche {branch} et demande à {agent} de la pousser, d’ouvrir une pull request et de la fusionner une fois ses vérifications réussies.',
      direct:
        'Moly garde la branche {branch} et demande à {agent} de la fusionner dans la branche principale du projet et de pousser celle-ci.',
      deletes:
        'Moly supprime le worktree, la branche et les chats de tous les autres agents ({agents}), fichiers sans commit compris. Ils ne reviennent pas.',
      confirm: 'Garder le résultat de {agent}',
      busy: 'Un instant…'
    },
    reject: {
      title: 'Rejeter tous les résultats ?',
      body: 'Rien n’est fusionné. Moly supprime tous les worktrees, branches et chats de cette comparaison, fichiers sans commit compris. C’est irréversible.',
      confirm: 'Tout rejeter',
      busy: 'Suppression…'
    },
    undo: {
      title: 'Annuler la fusion de {agent} ?',
      body: 'Moly remet votre dossier local dans son état d’avant la fusion. Le worktree de {agent} reste. Les résultats que vous n’avez pas gardés ont été supprimés et ne reviennent pas.',
      confirm: 'Annuler cette fusion',
      busy: 'Annulation…'
    }
  },
  startGate: {
    queued: 'En file : {reason}',
    notStarted: 'Agent non démarré : {reason}',
    memoryFull: 'Mémoire utilisée à {pct} %.'
  },
  board: {
    title: 'Tableau',
    failed: {
      title: 'Le tableau n’a pas pu s’afficher',
      body: 'Le reste de Moly continue de fonctionner.'
    },
    needYou: 'À vous : {count}',
    countCapped: '{count}+',
    running: '{count} en cours',
    search: 'Rechercher',
    newTask: 'Nouveau worktree',
    needsYou: 'À vous',
    nothingNeedsYou: 'Rien ne vous attend pour l’instant',
    allow: 'Autoriser',
    deny: 'Refuser',
    stopped: 'Arrêté par une erreur',
    openSession: 'Ouvrir {agent}',
    context: 'Contexte à {percent} %',
    runningTitle: 'En cours',
    nothingRunning: 'Rien ne tourne. Appuyez sur {key} pour lancer quelque chose.',
    nothingRunningIn: 'Rien ne tourne dans {space}. Appuyez sur {key} pour lancer quelque chose.',
    firstRunTitle: 'Ajoutez un projet pour commencer',
    firstRunBody:
      'Choisissez un dossier sur votre Mac, puis dites à un agent quoi construire. Tout ce qui vous attend s’affiche ici.',
    addProjectFolder: 'Ajouter un dossier de projet',
    bulk: {
      answers: 'Sera pris comme la réponse',
      pick: 'Choisir « {name} » dans « {worktree} » pour répondre à plusieurs sessions à la fois',
      cannotPick: '« {name} » dans « {worktree} » ne peut pas être choisie : {reason}',
      replyTo: { one: 'Répondre à {count} session', many: 'Répondre à {count} sessions' },
      clear: 'Effacer',
      clearKey: 'Échap efface',
      failure: 'Non envoyé à « {name} » : {message}',
      to: { one: 'À {count} session', many: 'À {count} sessions' },
      message: 'Répondre à toutes les sessions',
      placeholder: 'Écrivez une réponse pour toutes les sessions ci-dessus',
      send: 'Envoyer',
      sending: 'Envoi…',
      sendKey: 'Entrée envoie · Maj+Entrée ajoute une ligne',
      remove: 'Retirer « {name} » dans « {worktree} »',
      partial:
        'Envoyé à {sent} sur {total}. Non envoyé aux sessions ci-dessous ; votre texte est conservé.',
      reason: {
        gone: 'N’est plus disponible',
        removing: 'En cours de suppression',
        checker: 'Fait une vérification pour une autre session',
        led: 'Dirigée par l’orchestrateur'
      }
    }
  },
  needsYou: {
    allowKey: 'Y',
    denyKey: 'N',
    openChat: 'Ouvrir le chat',
    helper: 'Sous-agent {helper}',
    denyReason: 'Pourquoi vous refusez',
    denyWithReason: 'Refuser avec ce motif',
    denyWithoutReason: 'Refuser sans motif',
    reply: 'Répondre à {agent}',
    replyPlaceholder: 'Écrivez votre réponse à {agent}',
    replyOwnPlaceholder: 'Ou écrivez votre propre réponse à {agent}',
    send: 'Envoyer',
    sendFailed:
      'Votre réponse n’a pas été envoyée. Elle reste ici pour que vous puissiez la renvoyer.',
    secret: 'Cette question demande un secret. Ouvrez le chat pour y répondre.',
    showAll: 'Tout afficher',
    showLess: 'Afficher moins',
    newFile: 'Nouveau fichier',
    seeResult: 'Voir le résultat',
    seeWhatWentWrong: 'Voir ce qui a échoué',
    tryAgain: 'Demander à {agent} de réessayer',
    finished: 'Terminé',
    hide: 'Masquer',
    hideHint: 'Passe dans Inactifs. Rien n’est supprimé.'
  },
  boardMenu: {
    now: 'Maintenant',
    idle: 'Inactifs',
    accounts: 'Comptes',
    storage: 'Stockage',
    filter: 'Filtrer par espace',
    allSpaces: 'Tous les espaces',
    onlySpace: 'Seulement {space}',
    thisMac: 'Ce Mac'
  },
  idle: {
    lead: 'Worktrees où aucun agent ne travaille. Ouvrez-en un pour continuer.',
    review: 'Pas encore relu',
    finished: 'Terminé',
    empty: 'Aucun worktree inactif.',
    open: 'Ouvrir',
    remove: 'Retirer…',
    removeTitle: 'Retirer {title} ?',
    removeBody:
      'Supprime de ce Mac le dossier et les chats de ce worktree. Son travail est déjà fusionné, rien n’est donc perdu.',
    removeConfirm: 'Retirer',
    removing: 'Retrait…'
  },
  orchestrator: {
    title: 'Orchestrateur',
    dayMerged: {
      one: '{count} tâche fusionnée',
      many: '{count} tâches fusionnées'
    },
    landed: {
      main: 'dans le projet',
      ready: 'en attente d’envoi vers GitHub',
      pull: 'sur GitHub et dans votre projet',
      unchanged: 'à jour · aucun changement de code nécessaire',
      mixed: 'au bout du parcours'
    },
    goalEmpty: 'Décrivez d’abord l’objectif avec des mots',
    fastMode: {
      chip: 'Mode rapide',
      chipOn: 'Rapide · activé',
      chipUntil: 'Rapide · jusqu’à {when}',
      menu: 'Mode rapide pour tout le travail',
      menuLine: 'Constructeurs, vérificateurs et planificateur. Consomme les limites plus vite.',
      off: 'Désactivé',
      on: 'Activé',
      onLine: 'Jusqu’à ce que vous le désactiviez',
      untilReset: 'Jusqu’à la réinitialisation des limites hebdomadaires',
      untilResetLine: 'Se désactive tout seul : {when}',
      untilResetUnknown:
        'Aucune réinitialisation hebdomadaire n’est encore connue pour les comptes de ce travail',
      status: 'Mode rapide activé',
      statusUntil: 'Mode rapide activé · jusqu’à {when}',
      taskFast: 'rapide',
      taskNoFast: 'sans mode rapide',
      noReset:
        'Aucune réinitialisation de la limite hebdomadaire n’est encore connue pour les comptes de ce travail, le mode rapide ne peut donc pas s’arrêter à ce moment-là',
      failed: 'Impossible de changer le mode rapide d’une session du travail : {message}'
    },
    goalThere: {
      refused: 'Cet objectif existe déjà : « {title} » ({state})',
      state: {
        planning: 'en planification',
        checking: 'son plan est en vérification',
        proposed: 'en attente d’approbation',
        failed: 'non planifié',
        building: 'en construction',
        finished: 'terminé',
        dropped: 'abandonné'
      }
    },
    tasks: 'Tâches',
    nothing: {
      title: 'Rien en cours',
      how: 'Donnez un objectif dans le chat : décrivez-le, ou collez le lien ou la clé d’un ticket.'
    },
    showTask: 'Afficher {title} dans le panneau de travail',
    empty:
      'Donnez-lui un objectif : décrivez-le, ou collez le lien ou la clé d’un ticket ou d’une epic',
    placeholder: 'Donnez un nouvel objectif, ou dites à l’orchestrateur quoi changer',
    becomesGoal: 'deviendra un objectif',
    summary: {
      autopilot: {
        'ask-me': 'Me demander',
        full: 'Pilote automatique complet'
      },
      planning: '{count} en planification',
      checkingPlans: {
        one: '{count} plan en vérification',
        many: '{count} plans en vérification'
      },
      building: '{count} en construction',
      checking: '{count} en vérification',
      ready: 'Prêtes : {count}',
      readyForYou: 'Prêtes pour vous : {count}',
      needYou: {
        one: '{count} vous attend',
        many: '{count} vous attendent'
      },
      idle: 'Rien au travail',
      putAside: 'Mises de côté : {count}',
      onHold: 'En pause : {count}',
      show: 'Afficher les tâches',
      hide: 'Masquer les tâches'
    },
    panel: {
      close: 'Masquer les tâches',
      settings: 'Pilote automatique et vérifications'
    },
    goal: {
      urgent: 'Urgent',
      tasks: 'Tâches de l’objectif',
      openTicket: 'Ouvrir dans Linear',
      where: '{done} sur {total} · {now}',
      doing: {
        planning: '{count} en planification',
        building: '{count} en construction',
        checking: '{count} en vérification',
        ready: '{count} en fusion'
      },
      now: {
        planning: 'en planification',
        queued: 'en file',
        building: 'en construction',
        checking: 'en vérification',
        ready: 'prête',
        merged: 'terminée',
        stuck: 'bloquée',
        needsYou: 'vous attend',
        waits: 'attend',
        putAside: 'mise de côté',
        onHold: 'en pause',
        idle: 'inactive'
      }
    },
    hold: {
      since: 'en pause depuis {time}',
      resume: 'Reprendre',
      resumeGoal: 'Reprendre {title}',
      resumeAll: 'Tout reprendre',
      hold: 'Mettre en pause',
      holdGoal: 'Mettre en pause {title}',
      holdHint: 'S’arrête à un point sûr et libère sa place et ses fichiers. Rien n’est perdu.'
    },
    goalMenu: {
      label: 'Actions pour {title}',
      takeNext: 'Passer en premier',
      takeNextHint: 'Démarre avant tous les autres objectifs en file.',
      moveToEnd: 'Placer à la fin',
      drop: 'Abandonner l’objectif…',
      dropAsk: 'L’abandonner et supprimer ses worktrees ?',
      dropConfirm: 'Abandonner'
    },
    section: {
      needsYou: 'À vous',
      working: 'En cours',
      done: 'Terminées récemment',
      doneNote: 'chacune part {hours} h après son arrivée',
      putAside: 'Mises de côté',
      onHold: 'En pause',
      dropped: 'Sorties de la file',
      putAsideNote:
        'Pas de travail en cours. Reprendre pour continuer, Supprimer pour l’abandonner.',
      clearAll: 'Tout effacer',
      clearAsk: 'Supprimer {count} avec leurs worktrees ?',
      keep: 'Garder',
      folded: '{title} · {count}'
    },
    now: {
      accept: 'Prête · attend votre « Accepter »',
      asks: 'Demande : {text}',
      stopped: 'Arrêtée : {text}',
      waitsUntil: 'Attend · reprend à {time}',
      waitsConnection: 'Attend · la connexion',
      waitsForSlot: 'Attend une place libre',
      inMergeQueue: 'Prête · dans la file de fusion (n° {place})',
      readyAfter: 'Prête · attend la fusion de {titles}',
      mergesOnItsOwn: 'Prête · fusionne seule',
      testedTogether: {
        one: 'Prête · dans la file de fusion · testée avec {count} autre',
        many: 'Prête · dans la file de fusion · testée avec {count} autres'
      },
      doneAt: '{at} · départ {leaves}',
      answer: 'Répondre',
      decide: 'Décider'
    },
    dropped: {
      'ticket-closed': 'Son ticket est fermé ({detail})',
      'in-main': 'Son travail est déjà dans main ({detail})'
    },
    aside: {
      by: {
        author: 'Vous l’avez mise de côté',
        moly: 'Moly l’a mise de côté'
      },
      at: '{who} · {when}',
      justNow: 'à l’instant',
      minutesAgo: {
        one: 'il y a {count} minute',
        many: 'il y a {count} minutes'
      },
      hoursAgo: {
        one: 'il y a {count} heure',
        many: 'il y a {count} heures'
      },
      daysAgo: {
        one: 'il y a {count} jour',
        many: 'il y a {count} jours'
      },
      reminder: {
        one: '{count} tâche est mise de côté depuis plus de {days} jours.',
        many: '{count} tâches sont mises de côté depuis plus de {days} jours.'
      },
      deleteThese: {
        one: 'Supprimer {count} tâche',
        many: 'Supprimer ces {count}'
      },
      keepThem: {
        one: 'La garder',
        many: 'Les garder'
      },
      moly: 'Moly a mis ceci de côté : {reason}',
      retry: 'Réessayer',
      show: 'Afficher la tâche',
      resume: 'Reprendre',
      delete: 'Supprimer'
    },
    testProgress: {
      passed: '{passed} réussis',
      passedOf: '{passed} réussis sur {total}',
      passedOfAbout: '{passed} réussis sur ~{total}',
      failed: '{failed} en échec',
      percent: '{percent} %',
      aboutPercent: 'environ {percent} %',
      left: 'encore ~{time}',
      soFar: 'depuis {time}',
      moreFailed: { one: 'et {count} de plus', many: 'et {count} de plus' }
    },
    task: {
      see: 'Ce que vous verrez',
      steps: 'Étapes',
      done: 'Fait',
      checks: 'Vérifications : {title}',
      tests: 'Tests',
      testsPassed: 'réussis',
      testsNone: 'ce projet n’a pas de tests',
      testsAfterChecks: 'après les vérifications',
      testsRunning: 'en cours',
      testsWaitsForRoom: 'en attente de place',
      testsRound: 'en cours · passe {round}',
      testsFixing: 'passe {round} en échec · correction en cours',
      testsFixingCounted: 'passe {round} : {failed} sur {total} en échec · correction en cours',
      testsFixingFailed: 'passe {round} : {failed} en échec · correction en cours',
      testsRoundProgress: 'passe {round} : {progress}',
      testsFailed: 'en échec {count} fois de suite',
      testsStopped: 'arrêtés',
      testsOnlyNote: 'Après la correction d’un test, seuls les tests sont relancés.',
      recheck: 'Nouvelle vérification des corrections',
      recheckScope: 'seulement les changements',
      recheckConfirmed: '{confirmed} sur {total} confirmées',
      recheckNew: {
        one: '{count} nouvelle remarque',
        many: '{count} nouvelles remarques'
      },
      recheckAllFixed: '{remarks} — c’est corrigé',
      recheckNoNew: 'aucune nouvelle remarque',
      recheckStopped: 'arrêtée',
      round: 'Passe {round}',
      roundChecking: 'vérification',
      roundWaiting: 'en attente',
      ran: {
        typecheck: 'vérification des types',
        related: 'tests liés',
        allSetting: 'tous, selon les réglages',
        allSharedFile: 'tous — la tâche modifie {file}',
        rerunFailed: 'les tests en échec dans l’exécution complète',
        rerunSteady: 'le test instable, {count} fois',
        passed: 'réussis',
        failed: 'en échec'
      },
      github: 'Contrôles GitHub',
      githubWaiting: 'en cours',
      githubFixing: 'corrections en route',
      githubStuck: 'arrêtés',
      githubMerged: 'fusionnée',
      complexity: 'Complexité',
      complexityValue: '{complexity} sur 10',
      agent: 'Agent',
      agentNotStarted: 'non démarré',
      waitsFor: 'Attend',
      inMergeQueue: 'Dans la file de fusion (n° {place})',
      testedTogether: {
        one: 'Dans la file de fusion · testée avec {count} autre',
        many: 'Dans la file de fusion · testée avec {count} autres'
      },
      waits: {
        nothing: 'Rien',
        answer: 'Votre réponse',
        decision: 'Vous : réessayer, ou la mettre de côté',
        putAside: 'Que vous la repreniez',
        accept: 'Votre « Accepter »',
        noChange: 'Vous : la clore comme terminée, ou la renvoyer',
        until: 'Reprend à {time}',
        connection: 'La connexion ; nouvel essai automatique',
        after: '{titles} : d’abord {where}',
        afterFirst: '{titles} : finir d’abord',
        slotAuto:
          'Place pour une autre tâche · Auto exécute une tâche par cœur, jusqu’à 90 % des cœurs de cet ordinateur',
        slot: 'Une place libre · {count} à la fois',
        slotUnlimited: 'Démarre dès que le Mac a de la place'
      },
      openChat: 'Ouvrir le chat du constructeur',
      putAside: 'Mettre de côté',
      technical: 'Afficher le détail technique',
      hideTechnical: 'Masquer le détail technique',
      branch: 'Branche',
      notStarted: 'Pas encore démarrée',
      pullRequest: 'Pull request',
      noPullRequest: 'Aucune pour l’instant',
      approach: 'Approche'
    },
    line: {
      pickedUp: 'J’ai pris {id} : {title}',
      fromBacklog: 'J’ai pris {title} dans le backlog',
      goalDropped: {
        'ticket-closed': 'J’ai abandonné {goal} : son ticket est fermé ({detail})',
        'in-main': 'J’ai abandonné {goal} : son travail est déjà dans main ({detail})'
      },
      goalReplanned: 'Je replanifie {goal} : ses tâches non démarrées ont disparu',
      goalDeleted: 'J’ai supprimé {goal} : aucune de ses tâches n’avait démarré',
      unknownTask: 'une tâche qui n’est plus sur le tableau',
      unknownGoal: 'un objectif qui n’est plus sur le tableau',
      fromSession: 'Depuis {session} : {title}',
      openSession: 'Ouvrir la session',
      fullRunFix:
        'Tous les tests ont échoué sur main, j’ai donc ouvert une tâche pour les corriger',
      update: {
        prepared: 'Mise à jour prête : Moly a compilé {commit} et vérifié que l’app s’ouvre',
        noGreenRun: 'Aucune mise à jour préparée : aucune exécution par lot n’a encore réussi',
        notPrepared: {
          'red-run':
            'Aucune mise à jour préparée : la dernière exécution par lot, sur {commit}, a échoué',
          'nothing-to-run':
            'Aucune mise à jour préparée : la dernière exécution par lot, sur {commit}, n’avait rien à exécuter',
          setup:
            'Aucune mise à jour préparée depuis {commit} : l’installation de ses dépendances a échoué',
          package: 'Aucune mise à jour préparée depuis {commit} : l’empaquetage de l’app a échoué',
          start:
            'Aucune mise à jour préparée depuis {commit} : l’app empaquetée n’a pas ouvert sa fenêtre',
          error: 'Aucune mise à jour préparée depuis {commit}'
        },
        installed:
          'J’ai installé la mise à jour vers {commit} : la nouvelle version a ouvert sa fenêtre',
        rolledBack:
          'J’ai annulé la mise à jour vers {commit} et restauré la version précédente et son état',
        wentBack:
          'Retour depuis la mise à jour vers {commit} : vous avez demandé la version précédente et son état',
        stuck: 'Impossible de terminer ou d’annuler la mise à jour vers {commit}'
      },
      steadyTest:
        'Tous les tests ont réussi, mais {test} a eu besoin d’un second essai, j’ai donc ouvert une tâche pour le stabiliser',
      tasksAtOnceAuto:
        'Le réglage « Tâches en même temps » est passé de l’ancienne valeur par défaut, 3, à Auto. Moly exécute maintenant une tâche par cœur, jusqu’à 90 % des cœurs de cet ordinateur.',
      fastModeLapsed:
        'Mode rapide désactivé : les limites hebdomadaires se sont réinitialisées à {time}. Le travail continue à vitesse normale.',
      backlogSwitched:
        'Le backlog n’existe plus. Ce projet prend désormais du travail uniquement dans ce que vous lui donnez.',
      backlogLeft: {
        one: 'Le backlog n’existe plus. {count} élément n’était pas marqué prêt ; donnez-le à l’orchestrateur quand vous voulez qu’il soit fait :\n{items}',
        many: 'Le backlog n’existe plus. {count} éléments n’étaient pas marqués prêts ; donnez-les à l’orchestrateur quand vous voulez qu’ils soient faits :\n{items}'
      },
      planned: 'J’ai planifié {title}',
      planProposed: {
        one: 'Le plan pour {goal} est prêt : {count} tâche attend votre « Approuver »',
        many: 'Le plan pour {goal} est prêt : {count} tâches attendent votre « Approuver »'
      },
      planFailed: 'Impossible de planifier {goal}',
      planChecking: 'Un second agent vérifie le plan pour {goal}',
      planCheckFailed:
        'La vérification du plan pour {goal} a trouvé des remarques ; le planificateur les corrige',
      planHeld: {
        'check-failed': 'Le plan pour {goal} a de nouveau échoué à sa vérification et vous attend',
        'check-stopped':
          'La vérification du plan pour {goal} n’a pas pu se terminer ; le plan vous attend',
        author: 'Vous avez retenu le plan pour {goal}'
      },
      stopped: 'Vous attend : {title} : {text}',
      stopApproved: 'Vous avez approuvé {title}',
      stopKept: 'Vous avez retenu {title}',
      started: 'J’ai commencé à construire {title}',
      checking: 'Construction terminée pour {title} ; les vérifications sont en cours',
      tests: {
        running: 'Tests pour {title} : passe {round} · en cours',
        fixing: 'Tests pour {title} : passe {round} · correction',
        failed: 'Les tests pour {title} ont échoué à la passe {round}',
        passed: 'Les tests pour {title} ont réussi',
        passedInRound: 'Les tests pour {title} ont réussi à la passe {round}'
      },
      retried: '{title} réessaie',
      autoRetried: {
        'main-moved': '{title} réessaie seule après l’avancée de main',
        waited: '{title} réessaie seule après une attente',
        cleared: '{title} réessaie seule maintenant que la cause a disparu'
      },
      updated: '{dependency} est {where} : {title} a intégré ce travail et relance ses tests',
      updatedConflict:
        '{dependency} est {where} et entre en conflit avec {title} : son constructeur fait la fusion',
      ready: 'Tâche prête : {title}',
      merged: '{title} est {where}',
      accepted: 'Vous avez accepté {title} · désormais {where}',
      mergedOnItsOwn: '{title} a passé toutes les vérifications et est {where}',
      acceptedPull:
        'Vous avez accepté {title} · pull request #{number} fusionnée, désormais {where}',
      mergedOnItsOwnPull:
        '{title} a passé tous les contrôles GitHub · pull request #{number} fusionnée, désormais {where}',
      pullOpened:
        'J’ai ouvert la pull request #{number} pour {title} ; elle fusionne dès que les contrôles GitHub passent',
      sentPassed:
        'La pull request #{number} a passé les contrôles GitHub. Elle fusionne quand vous le demandez : dites « fusionner #{number} »',
      sentFailed:
        'La pull request #{number} a {problems}, le constructeur de la tâche {title} la corrige donc',
      sentUnclear:
        'La pull request #{number} a {problems}, et Moly ne sait pas quelle tâche en est la cause. Dites quel constructeur doit la corriger, ou corrigez-la vous-même sur GitHub',
      sentPushed: 'La pull request #{number} a un nouveau commit, et GitHub la contrôle à nouveau',
      sentStopped: {
        rounds:
          'La pull request #{number} ne peut toujours pas fusionner après {rounds} corrections. Dites quel constructeur doit réessayer, ou corrigez-la vous-même sur GitHub',
        closed:
          'La pull request #{number} a été fermée sur GitHub, ses tâches attendent donc d’être renvoyées',
        failed: 'Le suivi de la pull request #{number} s’est arrêté : {detail}'
      },
      sentMerged: {
        one: 'Pull request #{number} fusionnée sur GitHub : {titles} est {where}',
        many: 'Pull request #{number} fusionnée sur GitHub : {titles} sont {where}'
      },
      sentMergedBehind:
        'Pull request #{number} fusionnée sur GitHub, mais le dossier du projet n’a pas encore pu suivre, donc pour l’instant c’est seulement sur GitHub : {titles}',
      pullPushed:
        '{title} : ses corrections ont passé les tests et sont poussées ; les contrôles GitHub sont relancés',
      pullFailed: '{title} a {problems} sur sa pull request, et son constructeur s’en occupe',
      pullProblem: {
        conflict: 'un conflit avec des commits plus récents',
        checks: 'des contrôles GitHub en échec',
        remarks: 'de nouvelles remarques de revue'
      },
      pullStopped: {
        review:
          'La pull request #{number} de la tâche {title} attend qu’une personne la relise sur GitHub, la tâche est donc bloquée',
        closed:
          'La pull request #{number} de la tâche {title} a été fermée sur GitHub, la tâche est donc bloquée',
        failed:
          'La pull request #{number} de la tâche {title} n’a pas pu continuer, la tâche est donc bloquée : {detail}',
        pushed:
          'Quelqu’un d’autre a poussé sur la pull request #{number} de la tâche {title}, la tâche est donc bloquée'
      },
      mergeConflict:
        '{title} entre en conflit avec {target} : son constructeur fusionne {target} dans la tâche, puis elle est revérifiée',
      updatedForMerge: '{title} a intégré {target} et relance ses tests avant de fusionner',
      undone: {
        restore:
          'J’ai retiré {title} de la branche {target} : {target} est revenue à son état d’avant. Son travail reste sur la branche {branch}, et la tâche est mise de côté',
        revert:
          'J’ai retiré {title} de la branche {target} avec un commit d’annulation. Son travail reste sur la branche {branch}, et la tâche est mise de côté'
      },
      stuck: 'Tâche bloquée : {title}',
      stuckBecause: 'Tâche bloquée : {title} — {reason}',
      resumed: '{title} continue',
      stallMoved: '{title} n’avait pas avancé depuis {minutes} minutes : {action}',
      putAside: 'Mise de côté : {title}',
      putAsideStalled: 'Mise de côté : {title} — {reason}',
      asideKept: 'Vous avez gardé les tâches mises de côté depuis plus de {days} jours',
      leftoversRemoved: {
        'ticket-closed': {
          one: '{count} tâche restante retirée : son ticket est fermé ({titles})',
          many: '{count} tâches restantes retirées : leurs tickets sont fermés ({titles})'
        },
        'in-main': {
          one: '{count} tâche restante retirée : son travail est déjà dans main ({titles})',
          many: '{count} tâches restantes retirées : leur travail est déjà dans main ({titles})'
        }
      },
      queueStopped: {
        one: 'Le travail s’est arrêté : {count} tâche attend des tâches à l’arrêt ({titles})',
        many: 'Le travail s’est arrêté : {count} tâches attendent des tâches à l’arrêt ({titles})'
      },
      waits: '{title} attend, reprend à {time}',
      waitsConnection: '{title} attend la connexion',
      builderSwitched: '{agent} n’a pas de compte libre ; {builder} construit « {title} »',
      builderRunsE2e:
        '{builder} construit « {title} », car il peut exécuter les tests e2e en échec',
      asked: '{title} vous demande : {text}',
      answered: 'Vous avez répondu à {title} : {answer}',
      decided: 'Personne n’a répondu à {title} à temps, sa suggestion a donc été retenue : {answer}'
    },
    story: {
      decided: {
        one: 'J’ai retenu ma suggestion pour {count} question restée sans réponse à temps.',
        many: 'J’ai retenu ma suggestion pour {count} questions restées sans réponse à temps.'
      },
      goalDone: {
        lead: 'Objectif atteint : {goal}. {tasks} {where} en {time}.',
        tasks: {
          one: '{count} tâche',
          many: '{count} tâches'
        },
        answered: {
          one: 'Vous avez répondu à {count} question.',
          many: 'Vous avez répondu à {count} questions.'
        },
        fixed: {
          one: 'Les constructeurs ont corrigé {count} remarque issue des vérifications et des tests.',
          many: 'Les constructeurs ont corrigé {count} remarques issues des vérifications et des tests.'
        }
      },
      since: {
        evening: 'Fin de journée.',
        morning: 'Bonjour. Depuis mon dernier message :',
        merged: {
          one: '{count} tâche est {where} : {titles}.',
          many: '{count} tâches sont {where} : {titles}.'
        },
        more: '{titles} et {count} de plus',
        goals: {
          one: '{count} objectif atteint.',
          many: '{count} objectifs atteints.'
        },
        stuck: 'Tâches bloquées : {titles}.',
        needYou: {
          one: '{count} chose vous attend.',
          many: '{count} choses vous attendent.'
        },
        working: {
          one: '{count} tâche est encore en cours.',
          many: '{count} tâches sont encore en cours.'
        },
        leftoversRemoved: {
          'ticket-closed': {
            one: '{count} tâche restante retirée : son ticket est fermé.',
            many: '{count} tâches restantes retirées : leurs tickets sont fermés.'
          },
          'in-main': {
            one: '{count} tâche restante retirée : son travail est déjà dans main.',
            many: '{count} tâches restantes retirées : leur travail est déjà dans main.'
          }
        },
        asideForgotten: {
          one: '{count} tâche est mise de côté depuis plus de {days} jours : supprimez-la ou gardez-la.',
          many: '{count} tâches sont mises de côté depuis plus de {days} jours : supprimez-les ou gardez-les.'
        }
      }
    },
    readOnly: {
      title: 'Ce tableau est en lecture seule'
    },
    setAside: {
      title: 'Impossible de lire le tableau enregistré',
      body: 'Il a été mis de côté et ce tableau a démarré vide : {reason}. Il se trouve toujours dans {path}. Restaurer fonctionne dès que le fichier peut être lu, par exemple après une mise à jour.',
      busy: 'Ce tableau contient déjà du travail, l’ancien ne peut donc pas le remplacer.',
      restore: 'Restaurer',
      startOver: 'Repartir de zéro'
    },
    lesson: {
      title: 'Leçons de l’objectif {goal}',
      label: 'Leçons de l’objectif {goal}',
      keep: 'Garder',
      skip: 'Ignorer',
      keepLabel: 'Garder : {text}',
      skipLabel: 'Ignorer : {text}',
      refused: {
        text: 'L’auteur a refusé ceci, ne le faites donc pas sans demander d’abord : {what}',
        why: 'Vous l’avez refusé dans {title}'
      },
      chose: {
        text: 'À la question « {question} », l’auteur a choisi « {answer} » ; construisez dans ce sens dès le départ.',
        why: 'Vous l’avez préféré à la suggestion dans {title}'
      },
      tests: {
        text: 'Exécutez la vérification des types et les tests de vos propres changements avant de dire qu’une tâche est construite, pas toute la suite ; lors de travaux précédents ici, des tests ont échoué après l’arrêt du constructeur.'
      },
      checks: {
        text: 'Vérifiez votre travail par rapport au résultat attendu de la tâche avant de vous arrêter ; sur des travaux précédents ici, les vérifications ont trouvé des remarques que les constructeurs ont dû corriger ensuite.',
        why: {
          one: 'Les vérifications ont trouvé {count} remarque, corrigée ensuite par les constructeurs',
          many: 'Les vérifications ont trouvé {count} remarques, corrigées ensuite par les constructeurs'
        }
      }
    },
    whereWorkGoes: {
      title: 'Où va votre travail',
      thisMac: 'Le travail terminé est enregistré dans votre projet sur ce Mac.',
      github: 'Le travail terminé attend sur ce Mac jusqu’à ce que vous l’envoyiez sur GitHub.',
      githubEachTask:
        'Chaque tâche terminée passe d’abord par GitHub pour une revue, puis rejoint votre projet.',
      askInChat: 'Pour partager du travail sur GitHub, demandez-le dans le chat :',
      askInChatRequest: 'ouvrir une pull request sur GitHub',
      folder: 'Dossier du projet',
      repo: 'Projet GitHub',
      account: 'Compte GitHub',
      notConnected: 'Non connecté dans cet espace',
      connectLine: 'Connectez GitHub pour y envoyer du travail.',
      connect: 'Connecter',
      explain:
        'Votre projet est le dossier sur ce Mac. GitHub en garde une copie en ligne que d’autres peuvent voir.',
      sendEachTask: 'Envoyer d’abord chaque tâche sur GitHub pour une revue',
      sendEachTaskLine: {
        off: 'Désactivé : vous décidez dans le chat quand le travail part sur GitHub.',
        on: 'Activé : une revue sur GitHub par tâche.'
      },
      loadFailed: 'Impossible de lire où ce projet garde son travail.'
    },
    takesWorkFrom: {
      title: 'Prend du travail dans',
      'only-given': 'Seulement ce que je lui donne',
      'ready-for-agents': 'Tickets Linear marqués prêts',
      lines: {
        'only-given': 'Objectifs que vous écrivez ou collez dans le chat',
        'ready-for-agents': 'Tickets Linear avec l’étiquette ci-dessous, dans l’ordre'
      },
      short: {
        'only-given': 'Seulement ce que vous lui donnez',
        'ready-for-agents': 'Tickets marqués prêts'
      },
      linearLabel: 'Étiquette Linear des tickets prêts'
    },
    limits: {
      note: 'Quand une limite est atteinte, aucun nouveau travail ne démarre. Les étapes déjà en cours se terminent.',
      perGoal: 'Par objectif',
      perDay: 'Par jour',
      off: 'Sans limite',
      amountLabel: '{limit} : limite en dollars',
      set: 'Définir',
      turnOff: 'Désactiver',
      invalid: 'Saisissez un montant supérieur à zéro, en dollars',
      reachedDay:
        'La limite de dépense quotidienne est atteinte : aucun nouveau travail ne démarre tant qu’elle n’est pas relevée. Les étapes déjà en cours se terminent.',
      reachedGoal:
        'La limite de dépense pour « {goal} » est atteinte : aucun nouveau travail ne démarre pour cet objectif. Les étapes déjà en cours se terminent.',
      spentToday: '{amount} au total, {today} aujourd’hui',
      showCost: 'Afficher le coût',
      showCostLine: {
        on: 'Les tâches affichent leur coût aux prix de l’API.',
        off: 'Les tâches n’affichent pas de coût. Les limites le comptent toujours, et la dépense de chaque objectif reste listée ici.'
      }
    },
    costSection: {
      title: 'Coût',
      show: 'Afficher',
      hide: 'Masquer',
      note: 'Estimé aux prix de l’API ; avec un abonnement, ce montant ne vous est pas facturé.',
      today: 'Aujourd’hui',
      week: 'Cette semaine',
      allTime: 'Au total',
      ticket: '{amount} · {tokens} · {model}',
      tokens: '{count} tokens',
      costNotReported: 'coût non communiqué',
      tokensNotReported: 'tokens non communiqués',
      modelNotReported: 'modèle non communiqué'
    },
    checkingLine: {
      checks: 'Vérification',
      tests: 'Exécution des tests',
      testsRound: 'Exécution des tests · passe {round}',
      waitsForRoom: 'Attend de la place sur ce Mac',
      fixing: 'Correction · passe {round}',
      pull: 'Pull request #{number} · contrôles GitHub',
      mergeRetest: 'A intégré {target} · relance ses tests avant de fusionner',
      resolving: 'Résout un conflit avec {target}'
    },
    question: {
      label: '{agent} pose une question sur {title}',
      ownAnswer: 'Ou répondez avec vos propres mots',
      answer: 'Répondre à {agent}',
      send: 'Envoyer',
      decidesAt:
        'Seule cette tâche attend. Sans réponse de votre part, {agent} choisit « {answer} » à {time} et le note dans la tâche.',
      decidesOwnAt:
        'Seule cette tâche attend. Sans réponse de votre part, {agent} suit son propre choix à {time} et le note dans la tâche.',
      waits: 'Seule cette tâche attend votre réponse.',
      ownChoice: 'Son propre choix',
      timerAnswer: 'Décidé par le minuteur : {answer}',
      decidedNotice: 'Personne n’a répondu à temps, {agent} a donc suivi sa suggestion : {answer}',
      decidedLine:
        'Moly a choisi pour vous sur une question restée sans réponse. Vérifiez, puis cliquez sur « Accepter ».'
    },
    waitsLine: 'Attend, reprend à {time}',
    connectionLine: 'En attente de la connexion',
    waitsReason: '{agent} a atteint sa limite d’utilisation',
    planReady: {
      title: 'Plan prêt',
      label: 'Plan prêt : {goal}',
      body: {
        one: '{count} tâche attend votre « Approuver » avant tout changement dans votre projet.',
        many: '{count} tâches attendent votre « Approuver » avant tout changement dans votre projet.'
      },
      held: 'La vérification du plan n’a pas pu trancher, il vous attend donc.',
      review: 'Revoir le plan'
    },
    strip: {
      label: 'Étapes : {title}',
      open: 'Orchestrateur',
      openTitle: 'Ouvre l’orchestrateur de ce projet avec la tâche affichée'
    },
    board: {
      group: 'Orchestrateur du projet {project}',
      open: 'Ouvrir l’orchestrateur du projet {project}'
    },
    stall: {
      moved: {
        'continue-builder': 'j’ai dit au constructeur de continuer',
        'rerun-tests': 'j’ai relancé les tests',
        'restart-checks': 'j’ai relancé les vérifications',
        'replace-checkers': 'j’ai remplacé les vérificateurs arrêtés',
        'remind-remarks': 'j’ai rappelé ses remarques au constructeur',
        'ask-why': 'j’ai demandé au constructeur ce qui reste et pourquoi il s’est arrêté'
      },
      reason: {
        'continue-builder':
          'son constructeur s’est arrêté et n’a pas repris quand on le lui a demandé',
        'rerun-tests': 'ses tests ne sont pas allés jusqu’au bout',
        'restart-checks': 'ses vérifications n’ont pas démarré',
        'replace-checkers': 'ses vérificateurs se sont arrêtés sur une erreur',
        'remind-remarks': 'son constructeur a laissé des remarques sans décision après un rappel',
        'ask-why': 'son constructeur n’a pas dit ce qui reste'
      }
    },
    putAside: {
      title: 'Mise de côté',
      label: 'Mise de côté : {title}',
      body: 'La tâche n’avançait plus et rien ne l’a relancée, elle est donc mise de côté : {reason}.',
      open: 'Ouvrir l’orchestrateur'
    },
    queueStopped: {
      title: 'Le travail s’est arrêté : {waiting} {stalled}',
      waiting: {
        one: '{count} tâche attend',
        many: '{count} tâches attendent'
      },
      stalled: {
        one: '{count} tâche à l’arrêt',
        many: '{count} tâches à l’arrêt'
      },
      body: 'À l’arrêt : {stalled}. En attente : {waiting}.'
    },
    autoTried: {
      'main-moved': 'A réessayé seule après l’avancée de main ({count} sur {max})',
      waited: 'A réessayé seule après une attente ({count} sur {max})',
      cleared: 'A réessayé seule une fois la cause disparue ({count} sur {max})'
    },
    stuck: {
      title: 'Bloquée',
      label: 'Bloquée : {title}',
      rounds: 'Les tests du projet ont échoué {count} fois de suite, Moly a donc arrêté d’essayer.',
      pull: {
        rounds:
          'La pull request #{number} ne pouvait toujours pas fusionner après {count} passes de corrections.',
        review: 'La pull request #{number} attend qu’une personne la relise sur GitHub.',
        closed: 'La pull request #{number} a été fermée sur GitHub.',
        failed: 'La pull request #{number} n’a pas pu continuer : {detail}',
        pushed:
          'Quelqu’un d’autre a poussé sur la pull request #{number}, GitHub ne contrôle donc plus ce que Moly a testé.'
      },
      other:
        'Elle s’est arrêtée et ne peut pas continuer seule. Affichez la tâche pour voir pourquoi.',
      others: 'Les autres tâches continuent.',
      autoNext: {
        now: 'Réessaiera seule d’un instant à l’autre',
        at: 'Réessaiera seule à {time}',
        mainMoves: 'Réessaiera seule quand main avancera'
      },
      retry: 'Réessayer',
      show: 'Afficher la tâche',
      putAside: 'Mettre de côté'
    },
    noTests: {
      line: 'Ce projet n’a pas de tests, Moly ne peut donc pas le vérifier pour vous',
      offer: 'Ajouter l’objectif « Mettre en place les tests »',
      goalTitle: 'Mettre en place les tests',
      goalDetails:
        'Donnez à ce projet une commande de test, le script test dans package.json et un premier test qui passe, pour que chaque tâche soit vérifiée avant d’être terminée.'
    },
    repoInitialized:
      'Le dossier du projet n’était pas un dépôt git, Moly y a donc exécuté git init',
    update: {
      worktreeFailed:
        'Impossible de faire une copie temporaire du projet pour la mise à jour : {reason}',
      noApp: 'L’empaquetage s’est terminé sans laisser exactement une app dans {path}',
      packageTimedOut:
        'L’empaquetage ne s’est pas terminé et a été arrêté. Si macOS a demandé si codesign peut utiliser la clé Developer ID, choisissez « Toujours autoriser », ou dans Trousseaux d’accès ouvrez Lire les informations de la clé > Contrôle d’accès et ajoutez /usr/bin/codesign',
      copyFailed:
        'Impossible de copier l’app empaquetée dans le dossier des mises à jour : {reason}',
      startTimedOut: 'L’app empaquetée n’a pas ouvert sa fenêtre en {seconds} secondes',
      install: {
        steps: {
          'backup-state': 'Copie du dossier d’état',
          'stage-update': 'Copie de la nouvelle version à côté de l’app',
          'keep-previous': 'Mise de côté de la version actuelle',
          swap: 'Mise en place de la nouvelle version',
          start: 'Démarrage de la nouvelle version',
          finish: 'Suppression de la copie de la mise à jour installée',
          'restore-state': 'Remise en place du dossier d’état',
          'restore-app': 'Remise en place de la version précédente',
          clean: 'Suppression de ce que la mise à jour a laissé'
        },
        noReason: 'La raison n’a pas été enregistrée.',
        stepFailed: 'Échec de l’étape « {step} » : {reason}',
        noWindow: 'La nouvelle version n’a pas ouvert sa fenêtre en {seconds} secondes.',
        quit: 'La nouvelle version s’est fermée avant d’ouvrir sa fenêtre ({detail}).',
        couldNotStart: 'Impossible de démarrer la nouvelle version : {reason}',
        rolledBack:
          'Moly n’a pas installé la mise à jour vers {commit} et a restauré la version précédente et son état. {reason}',
        wentBack:
          'Moly est revenue à la version d’avant la mise à jour vers {commit}, avec l’état d’avant cette mise à jour.',
        goBack: {
          menu: 'Revenir à la version précédente…',
          title: 'Revenir à la version d’avant la mise à jour vers {commit} ?',
          detail:
            'Moly redémarre avec la version précédente et le dossier d’état copié avant cette mise à jour. Tout ce qui a été fait depuis la mise à jour est perdu : sessions, tâches, chats et réglages reviennent à leur état d’avant.',
          confirm: 'Revenir',
          cancel: 'Annuler',
          busy: 'Moly est déjà en train de quitter ou de redémarrer, elle n’est donc pas revenue en arrière. Choisissez de nouveau « Revenir à la version précédente » une fois qu’elle est ouverte.',
          nothingKept:
            'Aucune version précédente n’est conservée. Moly n’en garde une qu’après avoir installé une mise à jour d’elle-même.'
        },
        stuck:
          'Moly n’a pas pu terminer ni annuler la mise à jour vers {commit} : {reason}\n\nLa version précédente, si elle existe encore, se trouve dans {previous}, ou cachée dans {kept} ; une copie du dossier d’état est dans {work}.',
        installing: 'Moly installe une mise à jour et se rouvrira toute seule à la fin.',
        unreadable: 'Moly n’a pas pu lire le journal de mise à jour dans {path}.',
        notStarted: 'Moly n’a pas pu démarrer l’installateur de la mise à jour : {reason}',
        noProcess: 'le système ne lui a donné aucun ID de processus',
        noArguments:
          'L’installateur de la mise à jour a besoin du dossier de travail et de l’ID de processus de l’app.',
        notSignedAlike:
          'Moly n’a pas installé la mise à jour vers {commit} : elle n’est pas signée comme cette copie de Moly, donc cette version reste en service.',
        signatureUnread: 'Moly n’a pas pu lire la signature de {path} : {reason}',
        noSigner: 'codesign n’indique aucun signataire complet',
        noUpdateApp:
          'Moly n’a pas installé la mise à jour : {folder} ne contient pas exactement une app.',
        nameTaken:
          'Il y a déjà quelque chose à {path}, là où va la nouvelle version, donc Moly n’a pas installé la mise à jour. Déplacez-le et la prochaine mise à jour s’installera.'
      }
    },
    linear: {
      notMoved: 'Linear n’a pas passé {id} à son état suivant.',
      offline:
        'Linear est injoignable pour l’instant, Moly continue donc avec le travail qu’elle a déjà.',
      signedOut:
        'Linear n’accepte plus la clé de cet espace, Moly continue donc avec le travail qu’elle a déjà.',
      failed:
        'Impossible de lire Linear ({message}), Moly continue donc avec le travail qu’elle a déjà.'
    },
    finished: {
      unread:
        'Impossible de lire l’historique de main ({reason}), aucun objectif en attente n’y est donc comparé pour l’instant.'
    },
    plannerName: 'Plan · {goal}',
    word: {
      planning: 'En planification',
      queued: 'En file',
      building: 'En construction',
      checking: 'En vérification',
      ready: 'Prête',
      merged: 'Terminée',
      stuck: 'Bloquée',
      needsYou: 'À vous',
      waits: 'Attend',
      putAside: 'Mise de côté',
      onHold: 'En pause',
      idle: 'Inactive'
    },
    row: {
      needsYou: {
        one: '{count} tâche vous attend',
        many: '{count} tâches vous attendent'
      },
      working: {
        one: '{count} tâche en cours',
        many: '{count} tâches en cours'
      },
      finished: 'Terminées : {count}',
      opening: 'Ouverture…',
      ledBy: 'Dirigé par l’orchestrateur du projet {project}',
      checks: '{word} · {done}/{total}',
      sessions: 'Sessions de la tâche {task}',
      folded: {
        queued: 'En file : {count}',
        putAside: 'Mises de côté : {count}',
        onHold: 'En pause : {count}'
      },
      more: '… {count} de plus — ouvrez le panneau Tâches'
    },
    handOver: {
      action: 'Passer à l’orchestrateur',
      built: 'Passer à l’orchestrateur comme construit',
      home: 'Ce worktree contient la conversation de l’orchestrateur',
      led: 'L’orchestrateur dirige déjà ce worktree',
      noSession: 'Ce worktree n’a pas de session où construire',
      sessionWorking: '« {session} » travaille. Transmettez-la quand son tour est fini.',
      sessionGiven: 'L’orchestrateur poursuit déjà « {session} »',
      noBranch: 'La branche {branch} n’existe plus, il n’y a donc rien à transmettre',
      dialog: {
        session: 'Seulement cette session',
        recommended: 'recommandé',
        sessionBody:
          'L’orchestrateur poursuit « {session} » sur une nouvelle branche à lui. Cette branche, son dossier et ses autres sessions restent.',
        sessionBodyAlone:
          'L’orchestrateur poursuit « {session} » sur une nouvelle branche à lui. Cette branche et son dossier restent.',
        sessionNote:
          'Les commits de cette branche partent avec elle. Les fichiers non enregistrés dans git restent ici.',
        branch: 'Toute la branche',
        branchBody: 'Après la fusion, Moly supprime :',
        workingNow: 'travaille en ce moment',
        earlier: { one: '{count} session plus ancienne', many: '{count} sessions plus anciennes' },
        confirmSession: 'Transmettre la session',
        confirmBranch: 'Transmettre la branche',
        handing: 'Transmission…'
      },
      ownConversation: 'La conversation de l’orchestrateur ne peut pas lui donner de travail',
      given: 'L’orchestrateur a déjà ceci comme objectif',
      tooLong: 'Un objectif peut compter au plus {max} caractères'
    },
    startFailed: 'Impossible de démarrer « {title} » : {message}',
    builderGone: 'le worktree ou la session du constructeur qu’elle gardait a disparu',
    notStarted: '{agent} n’a pas pu démarrer : {error}',
    notStartedUnexplained: 'aucune raison donnée',
    setupFailed: 'Les dépendances n’ont pas pu être installées avec « {command} » :\n{output}',
    setupAgain: {
      folder:
        'Le dossier des dépendances manquait ou pointait vers un dossier supprimé, les dépendances ont donc été réinstallées.',
      lockfile:
        'Le lockfile a changé ou la dernière installation ne s’est pas terminée, les dépendances ont donc été réinstallées.',
      main: 'Les paquets du dossier principal ne correspondent plus au lockfile de cette tâche, la tâche a donc reçu les siens.',
      missingCommand:
        'Une vérification n’a pas trouvé une commande dont elle a besoin, les dépendances ont donc été réinstallées.'
    },
    commandNotFound:
      'Une vérification ne trouve toujours pas une commande dont elle a besoin après la réinstallation des dépendances, la tâche est donc bloquée. Vérifiez la commande d’installation et le lockfile du projet :\n{output}',
    testsNotRun:
      'Les tests du projet n’ont pas pu s’exécuter, la tâche est donc bloquée : {message}',
    ranNoTest:
      'Cette commande s’est terminée sans erreur mais n’a exécuté aucun test, le test qu’elle doit lancer a donc disparu ou changé de nom : {command}',
    steadyTestNotRunnable:
      'Le test que cette tâche stabilise ne peut plus s’exécuter seul, la tâche ne peut donc pas montrer qu’il est stable : {test}',
    roundsFailed:
      'Les tests du projet ont échoué {count} fois de suite, la tâche est donc bloquée :\n{output}',
    checksStuck:
      'Une vérification de cette tâche s’est arrêtée avant la fin, la tâche est donc bloquée.',
    checksFlowGone:
      'le préréglage de vérification « {name} » pour les tâches n’est plus dans Skill Manager',
    planChecksFlowGone:
      'le préréglage de vérification « {name} » pour les plans n’est plus dans Skill Manager',
    checksFlowWrongKind:
      '« {name} » n’est pas un préréglage de vérification de code, il ne peut donc pas vérifier les tâches',
    planChecksFlowWrongKind:
      '« {name} » n’est pas un préréglage de vérification de plan, il ne peut donc pas vérifier les plans',
    changesNotRead:
      'Moly n’a pas pu lire les changements de la tâche, elle est donc bloquée : {message}',
    noHome: 'Le worktree de base de l’orchestrateur a disparu',
    noBuilder: 'La tâche n’a pas de session de constructeur',
    continueFailed: 'Impossible de poursuivre « {title} » : {message}',
    restart: {
      merged: '{title} : déjà dans le projet',
      worktreeLost: '{title} : le worktree a disparu, la tâche est donc bloquée',
      branchLost: '{title} : la branche a disparu, la tâche est donc bloquée',
      builderStopped: '{title} : le constructeur s’était arrêté, il reprend donc',
      testsStopped: '{title} : les tests s’étaient arrêtés, ils sont donc relancés',
      checksStopped: '{title} : ses vérifications s’étaient arrêtées, elles redémarrent donc'
    },
    fullRun: {
      worktreeFailed:
        'Impossible de faire une copie temporaire du projet pour l’exécution complète : {reason}',
      notRun: 'L’exécution complète des tests n’a pas pu avoir lieu : {message}',
      noCommit: 'main n’a encore aucun commit, il n’y a donc rien à tester',
      notRunning: 'Aucune exécution complète n’est en cours, il n’y a donc rien à arrêter.',
      badPackageJson: 'Le package.json du projet n’est pas un JSON valide'
    },
    allTests: {
      label: 'Tous les tests',
      running: 'Tous les tests : en cours sur main',
      stopped: 'Tous les tests : arrêtés. Relancez-les ou attendez la prochaine fusion.',
      stop: 'Arrêter',
      stopping: 'Arrêt…',
      passed: 'Tous les tests : réussis à {time}',
      since: {
        one: '{count} tâche depuis',
        many: '{count} tâches depuis'
      },
      flaky: 'instables : {tests}',
      failed: 'Tous les tests : échec à {time}',
      notRun: 'Tous les tests : exécution impossible à {time}',
      nothingToRun:
        'Pas d’exécution complète pour ce projet : définissez une commande dans « Exécuter tous les tests »',
      failedTests: 'Tests en échec',
      mergedSince: 'Fusionnées depuis la dernière exécution réussie',
      noneMerged: 'Aucune tâche fusionnée depuis la dernière exécution réussie',
      more: 'et {count} de plus',
      runAgain: 'Relancer',
      starting: 'Démarrage',
      progress: {
        percent: 'Tous les tests · {percent} %',
        about: 'Tous les tests · environ {percent} %',
        firstRun: 'Tous les tests · première exécution',
        failedSoFarCount: {
          one: '{count} en échec pour l’instant',
          many: '{count} en échec pour l’instant'
        },
        left: 'encore ~{time}',
        almostDone: 'presque fini',
        byLastRun: 'd’après la durée de la dernière exécution',
        soFar: 'depuis {time}',
        passedOf: '{passed} réussis sur {total}',
        passedOfApprox: '{passed} réussis sur ~{total}',
        passed: '{passed} réussis',
        failed: '{failed} en échec',
        totalUnknown: 'total encore inconnu',
        running: 'en cours depuis {time}',
        lastTook: 'la dernière exécution a pris {time}',
        done: 'terminé',
        next: 'ensuite',
        failedSoFar: 'En échec pour l’instant',
        bar: 'Progression de tous les tests'
      }
    },
    testStage: {
      setup: 'Préparation',
      command: 'Commande',
      test: 'Tests unitaires',
      build: 'Compilation',
      e2e: 'E2E',
      typecheck: 'Analyse des types',
      tests: 'Tests',
      rerun: 'Relance',
      after: {
        setup: 'après la préparation',
        command: 'après la commande',
        test: 'après les tests unitaires',
        build: 'après la compilation',
        e2e: 'après les tests E2E',
        typecheck: 'après l’analyse des types',
        tests: 'après les tests',
        rerun: 'après la relance'
      }
    },
    testsTimedOut: 'Les tests du projet ont duré plus de {minutes} minutes et ont été arrêtés',
    tryIt: 'Essayer',
    tryItTitle: 'Ouvre le worktree de la tâche avec son aperçu',
    accept: 'Accepter',
    acceptTitle: {
      main: 'Moly l’ajoute au projet, dans le bon ordre',
      ready: 'Moly la prépare pour l’envoi vers GitHub, dans le bon ordre',
      pull: 'Moly l’envoie sur GitHub en pull request, dans le bon ordre'
    },
    mergedBy: {
      author: 'Acceptée',
      autopilot: 'Fusionnée seule'
    },
    autoMergeWaits: '{title} attend la fusion automatique : {reason}',
    mergeBatchAlone:
      'Moly n’a pas pu tester et fusionner {titles} ensemble, la prochaine tâche fusionne donc seule : {reason}',
    acceptAskedRefused:
      'Vous avez demandé d’accepter {title} une fois ses agents terminés, mais il n’a pas été accepté : {reason}',
    acceptAskedBackToChecks:
      'il est retourné à ses vérifications. Acceptez-le à nouveau une fois prêt',
    manualPolicy:
      'la règle de fusion de ce projet est manuelle uniquement, elle attend donc votre « Accepter »',
    mergeFailure: {
      conflict: 'La fusion dans {target} a rencontré un conflit',
      tests: 'Intégrer {target} a cassé ses tests',
      outOfTries: 'Elle n’a pas fusionné après {count} essais. Le dernier : {lastFailure}'
    },
    undo: {
      action: 'Annuler cette fusion',
      undoing: 'Annulation…',
      revertAsk:
        'D’autres changements sont arrivés dans {target} ensuite, Moly ne peut donc pas simplement restaurer {target}. Ajouter un commit qui annule la fusion ?',
      revert: 'Ajouter le commit d’annulation',
      keep: 'Garder',
      refused: {
        noRecord: 'Moly n’a pas fusionné {title} elle-même, elle ne peut donc pas l’annuler',
        noChange:
          '{title} n’a demandé aucun changement de code, il n’y a donc pas de fusion à annuler',
        pullRequest:
          '{title} a rejoint GitHub et votre projet via la pull request #{number}. Pour annuler, faites un revert de cette pull request sur GitHub.',
        sent: 'La tâche {title} est partie sur GitHub dans la pull request #{number}. Retirez-la sur GitHub : fermez cette pull request, ou modifiez-la là-bas.',
        builtOn:
          'La tâche {dependent} a démarré par-dessus la tâche {title}, retirer {title} la casserait donc. Rien n’a été modifié.',
        mainDirty:
          'Le dossier du projet a des changements sans commit. Faites-en un commit ou mettez-les de côté avec stash, puis annulez à nouveau. Rien n’a été modifié.',
        detached:
          'Le dossier du projet n’est sur aucune branche. Passez-le sur {target}, puis annulez à nouveau. Rien n’a été modifié.',
        notOnTarget:
          'Le dossier du projet est sur {current}, pas sur {target}. Passez-le sur {target}, puis annulez à nouveau. Rien n’a été modifié.',
        notInMain: '{title} n’est plus dans {target}, il n’y a donc rien à annuler',
        branchTaken:
          'La branche {branch} contient maintenant un autre travail, la tâche n’a donc pas pu y garder le sien. Rien n’a été modifié.',
        revertConflict:
          'Retirer {title} de la branche {target} entre en conflit avec ce qui est arrivé après. Rien n’a été modifié.'
      },
      failed:
        'Impossible de retirer {title} de la branche {target} : {reason}. Rien n’a été modifié.'
    },
    accepting: 'Acceptation…',
    acceptLocked: 'Cette tâche est en cours d’acceptation',
    acceptRefused: {
      notReady: 'Cette tâche n’est pas prête à être acceptée',
      githubUnread:
        'Impossible de lire la dernière version sur GitHub : {reason}. Rien n’a été modifié ; acceptez à nouveau quand GitHub sera joignable.',
      mainDirty:
        'Le dossier du projet a des changements sans commit. Faites-en un commit ou mettez-les de côté avec stash, puis acceptez à nouveau. Rien n’a été modifié.',
      notOnTarget:
        'Le dossier du projet est sur {current}, pas sur {target}. Passez-le sur {target}, puis acceptez à nouveau. Rien n’a été modifié.',
      detached:
        'Le dossier du projet n’est sur aucune branche. Passez-le sur {target}, puis acceptez à nouveau. Rien n’a été modifié.',
      worktreeDirty:
        'Le worktree a des changements sans commit : {paths}. Demandez au constructeur d’en faire un commit, puis acceptez à nouveau. Rien n’a été modifié.',
      nothingToMerge: 'La branche {branch} n’a aucun commit que {target} n’a pas déjà',
      waitsFor:
        'La tâche {title} a d’abord besoin de la tâche {dependency}, et {dependency} n’est pas encore prête. Rien n’a été modifié.',
      mergeFailed:
        'Impossible de fusionner {branch} dans {target} : {reason}. Rien n’a été modifié.'
    },
    batchFailed:
      'Les tâches {branches} n’ont pas pu être placées sur {target} : {reason}. Rien n’a été modifié.',
    asideNotAdded:
      'Fusion de {branch} faite, mais git n’a pas pu reprendre les fichiers qui étaient hors de git : {reason}. Si le dossier du projet les montre comme modifiés, ajoutez-les avec git add.',
    asideNotPutBack:
      'Les fichiers hors de git mis de côté pour fusionner {branch} n’ont pas pu être remis en place : {reason}. Ils sont dans {path}.',
    inTheWay: {
      line: '{title} ajoute des fichiers que le dossier du projet a déjà hors de git, avec un autre contenu :',
      files: 'Fichiers hors de git qui diffèrent',
      setAside: 'Mettre des copies de côté et fusionner',
      setAsideTitle:
        'Déplace ces fichiers dans un dossier à côté du projet, nommé d’après lui avec -before-merge et la date, puis fusionne',
      cancel: 'Annuler',
      autopilot:
        'le dossier du projet a des fichiers hors de git dont le contenu diffère de ce qu’elle ajoute : {paths}. Acceptez-la pour les mettre de côté et fusionner.'
    },
    copiesAside: {
      noFolder:
        'Impossible de créer {path} pour mettre de côté les fichiers hors de git : {reason}. Rien n’a été déplacé.',
      otherVolume:
        '{path} est sur un autre disque que le dossier du projet, les fichiers hors de git n’y ont donc pas été mis de côté. Rien n’a été déplacé.',
      putBack:
        'La fusion a échoué, et les fichiers mis de côté sont de retour dans le dossier du projet. {reason}',
      conflict:
        'La tâche {title} entre en conflit avec {target} et retourne à son constructeur. Les fichiers hors de git sont restés à leur place dans le dossier du projet.',
      done: 'La tâche {title} est fusionnée. Les fichiers hors de git qu’elle a remplacés sont dans {path}.'
    },
    readyCheckedOut:
      'Un dossier a la branche {branch} extraite, Moly ne peut donc rien y ajouter. Passez ce dossier sur une autre branche, puis réessayez. Rien n’a été modifié.',
    cleanupFailed:
      'La tâche est dans {target}, mais son worktree n’a pas pu être retiré : {message}',
    noChangeNotRemoved:
      'La tâche {title} n’a demandé aucun changement de code, mais son worktree n’a pas pu être retiré, elle reste donc dans « Prête » : {reason}',
    noChangeBranchLeft:
      'La tâche {title} n’a demandé aucun changement de code et est close, mais sa branche {branch} n’a pas pu être supprimée : {reason}',
    noChangeUnexplained: 'Le constructeur n’a pas dit pourquoi.',
    noChange: {
      title: 'Aucun changement de code',
      label: 'Aucun changement de code : {title}',
      line: 'Aucun changement de code dans {title}. Le constructeur dit : {reason}',
      close: 'Clore comme terminée',
      sendBack: 'Renvoyer'
    },
    discardLocked: 'La tâche est en cours de suppression.',
    leftoverUnread:
      'La tâche {title} a été gardée : Moly n’a pas pu savoir si elle contient du travail propre ({message}).',
    discardFailed:
      'La tâche {title} n’a pas été supprimée et reste telle quelle : son worktree ou sa branche n’a pas pu être supprimé ({message}). Réessayez.',
    pull: {
      ghFailed: 'gh a échoué : {reason}',
      unreadable: 'gh a répondu quelque chose que Moly n’a pas pu lire : {output}',
      pushFailed: 'Impossible de pousser {branch} sur GitHub : {reason}',
      noGithub: 'GitHub n’est plus connecté pour ce projet',
      behind:
        'La tâche {title} est dans {target} sur GitHub, mais {target} dans le dossier du projet n’a pas pu la rattraper : {reason}',
      roundsFailed:
        'La pull request ne peut toujours pas fusionner après {count} passes de corrections :\n{prompt}'
    },
    sentPull: {
      behind:
        'La pull request #{number} est fusionnée sur GitHub, mais {target} dans le dossier du projet n’a pas pu suivre : {reason}. Rien n’a été forcé ; faites un commit des changements qui s’y trouvent ou mettez-les de côté, puis lancez git pull sur {target}.',
      readyKept:
        'La tâche {title} entre en conflit avec {target} tel que GitHub l’a fusionné, la branche prête à envoyer a donc été laissée telle quelle. Envoyez {title} une fois corrigée.',
      readyFailed: 'La branche prête à envoyer n’a pas pu suivre GitHub après la fusion : {reason}',
      cleanupFailed: 'Le worktree de la correction n’a pas pu être retiré : {message}',
      fixStuck:
        'le constructeur de la correction s’est arrêté ; son worktree est conservé pour que vous puissiez l’examiner',
      fixGone: 'le worktree de la correction a disparu',
      noFix:
        'le constructeur de la correction n’a fait aucun commit ; son worktree est conservé pour que vous puissiez l’examiner'
    },
    send: {
      refused: {
        notReady:
          'La tâche {id} n’attend pas d’être envoyée sur GitHub. propose_pull_requests liste celles qui l’attendent.'
      }
    },
    homeBehind:
      'Le planificateur lit du code qui peut être en retard sur {target} : le worktree de l’orchestrateur n’a pas pu le rattraper ({reason}).',
    stop: {
      plan: 'Ce plan {what}.',
      changes: 'Cette tâche {what}.',
      more: '{shown} et {count} de plus',
      does: {
        'deleting-data': 'supprime des données ({where})',
        'database-changes': 'modifie la base de données ({where})',
        payments: 'touche au code de paiement ({where})',
        access: 'modifie la connexion ou les accès ({where})',
        secrets: 'touche à des secrets ({where})'
      }
    },
    autopilot: {
      title: 'Pilote automatique',
      'ask-me': 'Me demander',
      full: 'Pilote automatique complet',
      askMeLine: 'Vous approuvez chaque plan et acceptez chaque tâche terminée.',
      fullLine:
        'Les plans démarrent dès que leur vérification passe, puis les agents construisent, vérifient et corrigent seuls.',
      fullLineUnchecked:
        'Les plans démarrent dès qu’ils sont prêts, puis les agents construisent, vérifient et corrigent seuls.',
      merge: 'Accepter automatiquement',
      mergeLine:
        'Désactivé : chaque tâche terminée attend votre « Accepter ». Activé : elle fusionne dès que toutes les vérifications passent.',
      mergeFullOnly: 'Uniquement en pilote automatique complet.'
    },
    checks: {
      title: 'Vérifications',
      edit: 'Modifier dans Skill Manager',
      summary: 'Vérifications : {flow}',
      none: 'Aucune vérification',
      noFlow: 'Aucun',
      gone: '« {name} » n’est plus dans Skill Manager. Choisissez un autre préréglage, ou Aucun.',
      wrongKind: {
        plan: '« {name} » n’est pas un préréglage de vérification de plan. Choisissez un autre préréglage, ou Aucun.',
        code: '« {name} » n’est pas un préréglage de vérification de code. Choisissez un autre préréglage, ou Aucun.'
      },
      beforePlan: 'Vérification du plan',
      beforePlanLine:
        'Une fois le plan écrit par le planificateur, avant que les agents le construisent.',
      beforePlanNone: 'Les plans démarrent sans vérification',
      afterTask: 'Vérification de la tâche',
      afterTaskLine:
        'Une fois la tâche construite : relit le code, fait corriger les remarques, puis lance les tests du projet.',
      afterTaskNone: 'Seulement les tests du projet',
      recheckAfterFixes: 'Nouvelle vérification après corrections',
      recheckAfterFixesLine:
        'Ce que les vérifications relisent une fois leurs remarques corrigées.',
      recheckAfterFixesChoice: {
        changes: 'Changements seuls',
        full: 'Complète',
        off: 'Désactivée'
      },
      recheckAfterFixesLines: {
        changes: 'Seulement ce que les corrections ont changé',
        full: 'Toute la tâche à nouveau',
        off: 'Les corrections passent directement aux tests du projet'
      },
      runAllTests: 'Exécuter tous les tests',
      runAllTestsLine:
        'Les tests, le build et les e2e du projet sur main, une fois par lot de tâches. Le travail ne part sur GitHub qu’après leur réussite.',
      fullRunCommand: 'Commande pour tous les tests',
      fullRunCommandLine:
        'Laissez vide pour exécuter les scripts affichés. S’exécute dans une copie temporaire de main, sans installer les dépendances. Découpée aux espaces : guillemets et syntaxe shell ne sont pas compris.',
      fullRunNothingDetected:
        'Rien à exécuter : pas de package.json, ou pas de script test, build ni e2e dedans',
      fullRunDetectFailed: 'Impossible de lire les scripts de ce projet.',
      runAllTestsChoice: {
        'stops-and-every-10': 'Quand le travail s’arrête et toutes les 10 tâches',
        stops: 'Quand le travail s’arrête',
        off: 'Désactivé'
      },
      runAllTestsOffLine: 'Le travail part sur GitHub sans toute la suite',
      runAllTestsDefault: 'Par défaut',
      note: 'Chaque vérification tourne dans sa propre session d’agent, pas dans celle qui a écrit le code.'
    },
    tests: {
      title: 'Tests',
      perTask: 'Tests par tâche',
      own: 'Ceux de la tâche',
      all: 'Tous',
      lines: {
        own: 'La vérification des types et les tests liés à ce que la tâche change. Toute la suite tourne quand même quand une tâche change ce dont tous les tests dépendent.',
        all: 'Toute la suite à chaque passe de chaque tâche. Plus lent.'
      },
      oneTask: 'Tests pour une tâche',
      oneTaskLine:
        'Laissez vide pour utiliser la commande affichée. {files} représente les fichiers modifiés, {packages} les paquets Go modifiés.',
      nothingDetected: 'Rien trouvé : les tâches lancent seulement la vérification des types',
      detectFailed: 'Impossible de lire l’exécuteur de tests de ce projet.'
    },
    setup: {
      title: 'Dépendances',
      command: 'Commande d’installation',
      commandLine:
        'Installe les dépendances d’une tâche dans son worktree. Laissez vide pour utiliser la commande affichée, déduite du lockfile du projet.',
      nothingDetected: 'Rien trouvé : les tâches démarrent sans rien installer',
      detectFailed: 'Impossible de lire les fichiers de ce projet.'
    },
    selfUpdate: {
      title: 'Mises à jour',
      ready: {
        one: 'Moly {version} est prête · {count} tâche',
        many: 'Moly {version} est prête · {count} tâches'
      },
      update: 'Mettre à jour Moly depuis son propre projet',
      updateLine: {
        on: 'Moly prépare une mise à jour avec le travail qu’elle fusionne ici et propose de redémarrer dessus. Sauf si vous choisissez « Plus tard », elle redémarre d’elle-même après 15 minutes de calme.',
        off: 'Moly reste telle qu’installée ; vous la mettez à jour vous-même.'
      },
      manualOnWindows:
        'Sous Windows, Moly ne se met pas à jour toute seule. Pour la mettre à jour, lancez le nouvel installateur par-dessus cette version ; vos données sont conservées.'
    },
    pace: {
      title: 'Rythme et sécurité',
      default: 'Par défaut',
      tasksAtOnce: 'Tâches en même temps',
      tasksAtOnceLine:
        'Plus, c’est plus rapide, mais cela consomme plus vite les limites de votre forfait. Les autres attendent leur tour.',
      atOnce: '{count} à la fois',
      auto: 'Auto',
      autoLine:
        'Exécute une tâche par cœur, jusqu’à 90 % des cœurs de cet ordinateur, arrondi à l’entier inférieur, avec au moins une tâche.',
      oneAtOnce: 'L’une après l’autre, le plus léger pour votre forfait',
      unlimited: 'Sans limite',
      unlimitedLine:
        'Le plus rapide, et ce qui consomme le plus vite les limites de votre forfait. Ne ralentit que lorsque le Mac est occupé ou que sa mémoire est pleine.',
      running: {
        one: '{count} tâche en cours',
        many: '{count} tâches en cours'
      },
      runningHeld: '{running} · D’autres attendent : {reason}.',
      holdReason: {
        tasksAtOnce: 'la limite de ce projet',
        thisMac: 'la limite pour tout le Mac',
        memory: 'la mémoire du Mac est pleine',
        load: 'le Mac est occupé'
      },
      questions: 'Si vous ne répondez pas à une question',
      questionsLine:
        'L’agent choisit la réponse qu’il a suggérée et le note dans la tâche. Les autres tâches n’attendent jamais.',
      afterHours: {
        one: 'Après {count} heure',
        many: 'Après {count} heures'
      },
      afterMinutes: 'Après {count} minutes',
      hourLine: 'L’agent suit sa suggestion après une heure',
      never: 'Jamais, m’attendre',
      neverLine: 'Seule cette tâche attend votre réponse',
      quietHours: 'Heures calmes',
      quietHoursLine:
        'Le délai d’une question s’arrête la nuit, rien n’est donc décidé en votre absence.',
      quietSpan: '{from}–{to}',
      quietOff: 'Désactivées',
      quietOffLine: 'Le délai court jour et nuit',
      watchStalls: 'Surveiller les tâches à l’arrêt',
      watchStallsLine: {
        on: 'Une tâche qui n’avance plus est détectée et relancée.',
        off: 'Une tâche qui n’avance plus attend que vous le remarquiez.'
      },
      alwaysAsk: 'Toujours me demander avant',
      alwaysAskLine:
        'Même en pilote automatique complet, un plan ou les changements d’une tâche qui font l’une de ces choses attendent votre accord.',
      reasons: {
        'deleting-data': 'Supprimer des données',
        'database-changes': 'Changements de base de données',
        payments: 'Paiements',
        access: 'Accès et connexions',
        secrets: 'Secrets et clés'
      }
    },
    stopped: {
      title: {
        one: 'Vous attend · {count} tâche',
        many: 'Vous attend · {count} tâches'
      },
      label: 'Vous attend : {title}',
      never: 'Le pilote automatique ne fait jamais cela de lui-même.',
      others: 'Tout ce qui ne vous attend pas continue.',
      approve: {
        plan: 'Approuver ce plan',
        changes: 'Approuver ces changements'
      },
      show: {
        plan: 'Afficher le plan',
        changes: 'Afficher la tâche'
      },
      keep: {
        plan: 'Laisser en attente',
        changes: 'La mettre de côté'
      }
    },
    run: {
      withEffort: '{name} · {effort}'
    },
    whoReviews: {
      title: 'Qui vérifie',
      lead: 'L’agent, le modèle et l’effort pour les vérifications.',
      missingSkill: '{agent} ne peut pas voir {skill}.'
    },
    whoBuilds: {
      title: 'Qui construit quoi',
      lead: 'Le planificateur planifie chaque objectif, note chaque tâche de 1 à 10 et la confie au niveau de cette plage. Vous pouvez changer le niveau de n’importe quelle tâche d’un plan.',
      level: 'Niveau {level}',
      plannerRow: 'Planificateur',
      range: '{from}–{to}',
      from: '{from}–',
      lower: 'Abaisser : {label}',
      higher: 'Relever : {label}',
      agent: 'Agent pour {row}',
      model: 'Modèle pour {row}',
      effort: 'Effort pour {row}',
      defaultModel: 'Modèle par défaut',
      defaultEffort: 'Effort par défaut',
      noAccountInSpace: 'aucun compte dans cet espace',
      noFreeAccount: 'Aucun compte {agent} libre',
      addLevel: '+ Ajouter un niveau',
      removeLevel: 'Retirer {row}'
    },
    plan: {
      label: 'Plan pour {goal}',
      failed: {
        'not-started': 'Le planificateur n’a pas pu démarrer',
        stopped: 'Le planificateur s’est arrêté avant de faire un plan',
        'no-plan': 'Le planificateur a terminé sans plan'
      },
      again: 'Replanifier',
      ready: {
        one: 'Plan prêt · {count} tâche',
        many: 'Plan prêt · {count} tâches'
      },
      readyLine:
        'Ci-dessus, ce que vous obtiendrez, tâche par tâche, dans l’ordre de construction. Approuvez une fois et les agents construisent et vérifient tout seuls ; vous n’aurez de leurs nouvelles que pour une question ou quand une tâche sera prête pour vous.',
      why: 'Rien ne change dans votre projet avant votre approbation. Pour modifier le plan, dites à l’orchestrateur quoi changer.',
      approve: 'Approuver',
      approving: 'Approbation…',
      change: 'Dire quoi changer',
      startsFirst: 'démarre en premier',
      after: 'après {titles}',
      size: '{complexity}/10',
      sizeWord: ' · {size}',
      sizes: {
        small: 'petite',
        medium: 'moyenne',
        large: 'grande'
      },
      sizeTitle: 'Complexité, de 1 à 10',
      drop: 'Abandonner cette tâche',
      dropLabel: 'Abandonner {title}',
      undo: 'Annuler',
      undoLabel: 'Garder {title}',
      details: 'Détails : {title}',
      how: 'Comment',
      watchOut: 'Points d’attention',
      changeAgent: 'Changer l’agent pour {title}',
      builds: 'construit {from}–{to}',
      buildsNone: 'ne construit rien selon la règle',
      complexityLine: '{complexity} sur 10 · {builder} construit {from}–{to}',
      fallback: '{wanted} n’a pas de compte dans cet espace, c’est donc {builder} qui la construit',
      allDropped:
        'Toutes les tâches de ce plan sont abandonnées. Gardez-en au moins une, ou dites à l’orchestrateur quoi changer.',
      notChecking: 'Ce plan n’est plus en vérification',
      checking: {
        title: 'Un second agent vérifie le plan',
        starts: 'Rien à faire : il démarre tout seul quand la vérification passe.',
        why: 'Vous voulez d’abord le voir ? Retenez-le, il attendra votre « Approuver ».',
        hold: 'Retenir pour relecture',
        holding: 'Mise en attente…'
      },
      held: {
        'check-failed':
          'La vérification du plan a trouvé des remarques deux fois, ce plan vous attend donc.',
        'check-stopped':
          'La vérification du plan n’a pas pu se terminer, ce plan vous attend donc.',
        author: 'Vous avez retenu ce plan pour le relire.'
      }
    },
    agent: {
      state: {
        step: {
          merged: 'dans main'
        }
      },
      refused: {
        noSlot:
          '{title} ne peut pas encore continuer : toutes les places sont prises. Reprenez-la quand une tâche se termine ou est mise de côté.'
      }
    }
  },
  cleanup: {
    locked: 'Nettoyage du worktree en cours',
    noPr: 'Aucune pull request pour {branch}',
    noGithubLogin:
      'Cet espace n’a pas de compte GitHub pour vérifier la pull request de la branche {branch}. Ajoutez-en un dans les réglages de l’espace.',
    notMerged: 'La PR est à l’état {state}, non fusionnée',
    branchAhead: 'La branche {branch} a des commits absents de la PR fusionnée',
    branchMissing: 'La branche {branch} n’existe plus',
    worktreeChanged: 'Le worktree manque ou n’est plus sur la branche {branch}',
    needsPrPolicy: 'Le nettoyage exige une règle de fusion par pull request',
    prUnreadable: 'Impossible de lire la pull request de la branche {branch}',
    dirty: 'Le worktree a des changements sans commit',
    branchKept: 'Worktree retiré ; branche {branch} gardée : {message}',
    failed: 'Impossible de nettoyer le worktree : {message}',
    prFailed: 'Impossible de lire la pull request de la branche {branch} : {message}'
  }
}
