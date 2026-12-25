import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const rest: Pick<Translation<'fr'>, KeysOf<'rest'>> = {
  menu: {
    file: 'Fichier',
    close: 'Fermer',
    safeReload: 'Rechargement sécurisé',
    label: 'Menu Moly',
    whatsNew: 'Nouveautés',
    about: 'À propos de Moly',
    hide: 'Masquer Moly',
    quit: 'Quitter Moly'
  },
  diagnostics: {
    commands: {
      title: 'Commandes Moly du jour',
      loading: 'Chargement des compteurs de commandes…',
      none: 'Aucune commande Moly appelée aujourd’hui.',
      failed: 'Impossible de lire les compteurs de commandes.',
      command: 'Commande',
      plain: 'Appels ordinaires',
      orchestrator: 'Appels de l’orchestrateur',
      planner: 'Appels du planificateur',
      checker: 'Appels du vérificateur',
      errors: 'Erreurs',
      refusals: 'Refus',
      toolUnavailable: 'Outil indisponible'
    },
    export: 'Exporter les diagnostics',
    menu: 'Exporter les diagnostics…',
    show: 'Afficher dans le dossier',
    help: 'Enregistre un zip dans Téléchargements : les journaux de Moly, la version, des informations sur cet ordinateur et les programmes trouvés. Aucun dossier de compte ni aucune conversation ; les formats de jeton connus sont retirés. Relisez-le avant de l’envoyer.',
    saved: '{file} enregistré.',
    failed: 'Impossible d’enregistrer les diagnostics dans {folder} : {reason}',
    timedOut: 'délai dépassé',
    readme: [
      'Diagnostics de Moly',
      '',
      'Ce zip aide un ingénieur à comprendre pourquoi Moly a mal fonctionné sur cet ordinateur. Il contient :',
      '- build.json : la version de Moly et les versions d’Electron, Chrome et Node qu’elle embarque',
      '- system.json : la version du système, le processeur, la langue, la mémoire, les écrans et les dossiers propres à Moly',
      '- environment.json : les dossiers de PATH, quelques variables qui indiquent où chercher les programmes et le nom de toutes les autres variables, sans leur valeur',
      '- programs.json : où Moly a trouvé claude, codex, grok, gh, git et Git Bash, leurs versions ou pourquoi ils sont introuvables',
      '- shims/ : les fichiers de lancement qu’écrit Moly, ainsi que le nom, la taille et la date de tout le reste de ce dossier',
      '- logs/ : la fin de exit.log, start.log et restart-problems.jsonl ; listing.json indique lesquels manquaient ou n’ont pas pu être lus',
      '',
      'Il ne contient jamais de dossiers de compte, de conversations, de réglages, de projets ni de clés enregistrées. Les formats de jeton connus sont remplacés par [redacted].',
      'Les chemins montrent toujours votre nom d’utilisateur et les noms des dossiers.',
      '',
      'Relisez-le avant de l’envoyer.'
    ].join('\n')
  },
  app: {
    moly: 'Moly',
    name: 'Moly'
  },
  palette: {
    conversations: 'Dans les conversations',
    session: '{agent} · {task}',
    archived: 'Archivée',
    untitled: 'Conversation sans titre',
    placeholder: 'Rechercher, ou tapez > pour les actions',
    recent: 'Sessions récentes',
    sessions: 'Sessions',
    spaces: 'Espaces',
    tasks: 'Worktrees',
    actions: 'Actions',
    title: 'Palette de commandes',
    search: 'Rechercher des espaces, projets, worktrees et sessions',
    newTask: 'Nouveau worktree',
    newSession: 'Nouvelle session',
    settings: 'Réglages',
    toggleSidebar: 'Afficher ou masquer la barre latérale',
    appearance: 'Apparence',
    empty: 'Aucun résultat'
  },
  common: {
    labelTag: '{label} · {tag}',
    edit: 'Modifier',
    remove: 'Retirer',
    dismiss: 'Ignorer',
    retry: 'Réessayer',
    cancel: 'Annuler',
    close: 'Fermer',
    moreFiles: '{files} et {count} de plus'
  },
  project: {
    openFolder: 'Ouvrir un dossier',
    openFolderHint: 'Travaillez sur du code déjà présent sur cet ordinateur',
    createNew: 'Créer un projet',
    createNewHint: 'Commencez avec un dossier vide et un nouveau dépôt git',
    name: 'Nom du projet',
    shownName: 'Nom',
    shownNameLine: 'Visible uniquement dans Moly ; le dossier garde son nom.',
    renameInvalid: 'Le nom du projet doit contenir entre 1 et {max} caractères',
    renameUnreadable:
      'Le nom du projet doit contenir un caractère visible et aucun contrôle de direction du texte',
    location: 'Créer dans',
    choose: 'Choisir…',
    create: 'Créer',
    reservedName: 'Ce nom est réservé aux métadonnées Git. Choisissez un autre nom de projet.',
    invalidName:
      'Utilisez un nom de dossier sans /, \\, :, *, ?, ", <, >, | ni caractères de contrôle ; évitez les noms faits seulement de points, les espaces au début ou à la fin et un point final.',
    nameTooLong: 'Le nom du dossier est trop long.',
    folderExists: 'Un dossier ou un fichier porte déjà ce nom. Choisissez un autre nom.',
    folderCheckFailed: 'Impossible de vérifier cet emplacement. Choisissez un dossier accessible.',
    folderCreateFailed:
      'Impossible de créer le dossier du projet. Choisissez un emplacement accessible en écriture.',
    unsupportedPath:
      'Moly ne peut pas utiliser ce dossier. Les chemins qui commencent par \\\\?\\ ou \\\\.\\ ne sont pas pris en charge ; choisissez le dossier par son chemin habituel.',
    createRepositoryHint: 'Un dépôt sera créé dans ce dossier.',
    createRepository: 'Créer le dépôt et ajouter le projet',
    commitTitle: 'Nom dans les commits',
    commitOptional: 'facultatif',
    commitName: 'Nom',
    commitEmail: 'E-mail',
    commitFromSpace:
      'Issu des réglages de l’espace {space}. Une modification ici s’applique à tous ses projets.',
    commitFromGit:
      'Laissé vide, les commits utilisent le nom de vos réglages Git. Un nom saisi ici est enregistré dans l’espace {space}.',
    commitFallback:
      'Laissé vide, le premier commit est signé {name}. Un nom saisi ici est enregistré dans l’espace {space}.'
  },
  sidebar: {
    devServer: 'Serveur de développement sur le port {port}',
    failed: {
      title: 'La barre latérale n’a pas pu s’afficher',
      body: 'Le reste de Moly continue de fonctionner.'
    },
    resize: 'Redimensionner la barre latérale',
    boardAll: 'Tableau · Tous les espaces',
    boardAndSpaces: 'Tableau et espaces',
    work: 'Tableau et chats',
    createSpace: 'Créer un espace…',
    search: 'Rechercher',
    placeNeedsYou: '{name}, vous attend',
    reorderRefused: 'Seuls les éléments d’une même liste peuvent être réordonnés.',
    archive: 'Archiver',
    previousSessions: 'Sessions archivées · {count}',
    clearPrevious: 'Vider les sessions archivées',
    clearPreviousTitle: 'Supprimer les sessions archivées',
    deletePrevious: 'Supprimer',
    deletingPrevious: 'Suppression…',
    clearPreviousConfirm: {
      one: 'Supprimer {count} session archivée de ce worktree ? Cette action est irréversible.',
      many: 'Supprimer {count} sessions archivées de ce worktree ? Cette action est irréversible.'
    },
    deletedIn: {
      one: 'Supprimée dans {count} jour',
      many: 'Supprimée dans {count} jours'
    },
    deletedToday: 'Supprimée aujourd’hui',
    archived: 'Archivée',
    continuedTo: '→ {name}',
    restore: 'Restaurer',
    sessionMenu: 'Menu : {name}',
    removeSession: 'Retirer…',
    removeBusy: 'Arrêtez le tour pour retirer cette session.',
    forgetTask: 'Oublier le worktree',
    taskMenu: 'Menu : {task}',
    copyBranch: 'Copier la branche',
    copyFolderPath: 'Copier le chemin du dossier',
    label: 'Barre latérale',
    rail: 'Barre latérale réduite',
    board: 'Tableau',
    waiting: 'À vous : {count}',
    projects: 'Projets',
    noProjects: 'Aucun projet pour l’instant.',
    addProject: 'Ajouter un projet',
    pickProject: 'Choisissez un dossier de projet',
    addTask: 'Nouveau worktree dans {project}',
    addSession: 'Nouvelle session dans {task}',
    projectState: '{project} · {state}',
    collapse: 'Réduire la barre latérale',
    expand: 'Développer la barre latérale'
  },
  date: {
    months: 'janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.',
    day: '{day} {month} {year}'
  },
  age: {
    now: 'à l’instant',
    seconds: '{count} s',
    minutes: '{count} min',
    hours: '{count} h',
    days: '{count} j'
  },
  newTask: {
    source: 'Partir de',
    fresh: 'Nouvelle branche',
    existing: 'Existant',
    pickExisting: 'Worktree ou branche',
    chooseExisting: 'Choisissez un worktree ou une branche',
    loadingExisting: 'Chargement des worktrees et des branches…',
    noExisting: 'Aucun worktree ni branche disponible',
    worktreeOption: '{branch} — {folder}',
    branchOption: '{branch} — branche locale',
    usesWorktree: 'Utilise le dossier existant',
    createsWorktree: 'Crée un worktree pour',
    createsBranch: 'Crée une branche depuis',
    title: 'Nouveau worktree',
    titleLabel: 'Titre (facultatif)',
    account: 'Compte',
    best: 'Meilleur',
    remaining: '{percent} % restants',
    left: 'restants',
    accountWindow: '{window} : {percent} · réinitialisation {reset}',
    noAccount: 'Ajoutez un compte {agent} dans les réglages de l’espace',
    otherAccounts: 'Autres comptes {agent}',
    titlePlaceholder: 'Corriger la redirection après connexion',
    project: 'Projet',
    projectInSpace: '{project} · {space}',
    agent: 'Agent',
    presetDefault: 'par défaut',
    presetDisabled: 'indisponible',
    presetNone: 'Aucune vérification après le travail',
    presetOff: {
      one: '{skills} est désactivée dans {space} · Moly l’active au démarrage du travail',
      many: '{skills} sont désactivées dans {space} · Moly les active au démarrage du travail'
    },
    presetMissing: {
      one: '{skills} a été supprimée de la bibliothèque · ne peut pas s’exécuter',
      many: '{skills} ont été supprimées de la bibliothèque · ne peuvent pas s’exécuter'
    },
    create: 'Créer le worktree',
    creating: 'Création…'
  },
  quit: {
    title: 'Du travail est encore en cours',
    restart: 'Redémarrer en douceur',
    soft: 'Quitter en douceur (recommandé)',
    now: 'Quitter maintenant',
    cancel: 'Annuler',
    turn: 'Tour en cours',
    background: 'Travail en arrière-plan',
    queued: {
      one: '{count} message en file d’attente',
      many: '{count} messages en file d’attente'
    },
    checkFailed: 'Impossible de vérifier la version installée de Moly.'
  },
  tray: {
    open: 'Ouvrir Moly',
    quit: 'Quitter Moly',
    waiting: {
      one: 'Moly · {count} session a besoin de vous',
      many: 'Moly · {count} sessions ont besoin de vous'
    }
  },
  star: {
    give: 'Donner une étoile',
    given: 'Étoile donnée',
    send: 'Envoyer',
    sent: 'Envoyée',
    later: 'Pas maintenant',
    close: 'Fermer',
    from: 'de @{login}',
    accounts: 'Quel compte la donne',
    unexpected: 'Impossible de terminer l’action. Réessayez.',
    failed:
      'GitHub n’a pas accepté l’étoile de @{login}. Vérifiez que le compte est connecté et réessayez.',
    medal: {
      title: 'C’est qui, la bonne chienne ?',
      body: 'Donnez une étoile à Moly sur GitHub pour que d’autres la trouvent.',
      thanks: 'Moly est une bonne chienne !',
      thanksBody: 'Merci, l’étoile est sur GitHub.'
    },
    catch: {
      title: 'Moly n’arrive pas à attraper l’étoile',
      body: 'Aidez-la : donnez une étoile à Moly sur GitHub.',
      thanks: 'Attrapée !',
      thanksBody: 'Merci, l’étoile est sur GitHub.'
    },
    sky: {
      title: 'Il manque une étoile',
      body: 'Ajoutez-la sur GitHub et plus de gens trouveront Moly.',
      thanks: 'Toutes les étoiles sont là',
      thanksBody: 'Merci, la vôtre est sur GitHub.'
    },
    peek: {
      title: 'Moly vous plaît ?',
      body: 'Une étoile sur GitHub aide les autres à la trouver.',
      thanks: 'Merci !',
      thanksBody: 'L’étoile est sur GitHub.'
    },
    fall: {
      title: 'Une étoile attrapée pour Moly',
      body: 'L’envoyer sur GitHub ?',
      thanks: 'En route vers GitHub !',
      thanksBody: 'Merci pour l’étoile.'
    },
    corner: {
      title: 'Ouaf ! Vous me donnez une étoile ?',
      body: 'Sur GitHub, en un clic.',
      thanks: 'Ouaf ! Merci !',
      thanksBody: 'L’étoile est sur GitHub.'
    }
  },
  quitOffer: {
    stopped: {
      one: 'Le travail s’est arrêté dans {count} session à la fermeture de Moly',
      many: 'Le travail s’est arrêté dans {count} sessions à la fermeture de Moly'
    },
    resumeAll: 'Tout reprendre',
    notNow: 'Pas maintenant',
    session: 'Le travail s’est arrêté ici à la fermeture de Moly',
    resume: 'Reprendre'
  },
  restart: {
    problems: 'Moly a redémarré avec des problèmes',
    problemsSaveFailed:
      'Moly n’a pas pu garder ces problèmes de redémarrage pour le prochain lancement',
    problemsReadFailed: 'Moly n’a pas pu lire ni effacer les problèmes de son dernier redémarrage',
    title: 'Redémarrage de Moly',
    quitTitle: 'Fermeture de Moly',
    turns: {
      one: 'Attente de la fin de {count} tour en cours (jusqu’à {seconds} s)',
      many: 'Attente de la fin de {count} tours en cours (jusqu’à {seconds} s)'
    },
    turnsEnded: 'Attente des tours en cours terminée',
    background: 'Arrêt du travail en arrière-plan',
    saving: 'Enregistrement de vos sessions',
    restarting: 'Redémarrage…',
    quitting: 'Fermeture…',
    skipped: '{step} (étape ignorée)',
    now: 'Redémarrer maintenant',
    cancel: 'Annuler'
  },
  size: {
    kb: '{count} Ko',
    mb: '{count} Mo',
    gb: '{count} Go'
  },
  tokens: {
    thousands: '{count} k',
    millions: '{count} M',
    billions: '{count} Md'
  },
  inspector: {
    title: 'Inspecteur du repère {n}',
    edit: 'Modifier le repère {n}',
    none: '—',
    noValues: 'Aucune valeur du thème pour {category}',
    applied: 'Écrit dans {file}',
    apply: 'Appliquer',
    undo: 'Défaire',
    cancel: 'Annuler',
    sendToAgent: 'Envoyer à l’agent',
    textHint: 'Appuyez sur Entrée pour l’aperçu',
    property: {
      text: 'Texte',
      color: 'Couleur du texte',
      backgroundColor: 'Fond',
      padding: 'Marge intérieure',
      paddingX: 'Marge intérieure X',
      paddingY: 'Marge intérieure Y',
      margin: 'Marge',
      marginX: 'Marge X',
      marginY: 'Marge Y',
      gap: 'Écart',
      fontSize: 'Taille de police',
      fontWeight: 'Graisse',
      borderWidth: 'Épaisseur de bordure',
      borderColor: 'Couleur de bordure',
      radius: 'Arrondi',
      shadow: 'Ombre'
    },
    category: {
      color: 'les couleurs',
      spacing: 'l’espacement',
      fontSize: 'les tailles de police',
      fontWeight: 'les graisses',
      radius: 'les arrondis',
      shadow: 'les ombres',
      borderWidth: 'les épaisseurs de bordure'
    }
  }
}
