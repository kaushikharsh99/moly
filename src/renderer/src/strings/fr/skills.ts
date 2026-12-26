import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const skills: Pick<Translation<'fr'>, KeysOf<'skills'>> = {
  skillBackup: {
    title: 'Sauvegarde',
    description:
      'La bibliothèque est un simple dossier git. Poussez-la vers un dépôt privé qui vous appartient et restaurez-la sur un autre Mac.',
    remote: 'Dépôt distant',
    remoteHint:
      'Saisissez l’URL SSH ou HTTPS d’un dépôt privé qui vous appartient. Les identifiants git déjà présents sur le système sont utilisés.',
    lastBackup: 'Dernière sauvegarde',
    never: 'Pas encore sauvegardée',
    includes: 'Contenu',
    includesDescription:
      'Compétences, sources, étiquettes et préréglages. Pas l’endroit où chaque compétence est activée : cela reste propre à ce Mac.',
    configure: 'Définir le dépôt',
    changeRemote: 'Changer de dépôt',
    updated: 'Mise à jour : {name}',
    autoUpdated: 'Mise à jour automatique : {name}',
    now: 'Sauvegarder',
    history: 'Historique',
    restoreHint: 'Avant de restaurer, la bibliothèque actuelle est enregistrée comme version.',
    restore: 'Restaurer',
    current: 'Actuelle',
    count: {
      one: '{count} compétence',
      many: '{count} compétences'
    },
    enabled: 'Sauvegarde activée',
    added: {
      one: '{count} compétence ajoutée',
      many: '{count} compétences ajoutées'
    },
    tagged: 'Étiquette ajoutée : {tag}',
    renamedTag: 'Étiquette renommée : {tag}',
    presetSaved: 'Préréglage enregistré : {name}',
    presetDeleted: 'Préréglage supprimé',
    presetsReordered: 'Préréglages réordonnés',
    flowSaved: 'Préréglage de vérification enregistré : {name}',
    flowDeleted: 'Préréglage de vérification supprimé',
    removed: {
      one: '{count} compétence retirée',
      many: '{count} compétences retirées'
    },
    edited: 'Modifiée : {name}',
    adopted: '1 compétence ajoutée à la bibliothèque',
    replaced: '1 copie remplacée',
    approved: 'Approuvée : {name}',
    manual: 'Sauvegarde manuelle',
    beforeRestore: 'Avant restauration',
    restored: 'Bibliothèque restaurée',
    success: 'Bibliothèque sauvegardée.',
    restoreResult:
      'Version restaurée : {time}. L’ancienne bibliothèque est enregistrée comme version.',
    restoreKept: 'Compétences laissées hors de la sauvegarde, inchangées : {names}.',
    refreshUpdated: {
      one: '{count} copie mise à jour',
      many: '{count} copies mises à jour'
    },
    refreshEdited: {
      one: '{count} copie modifiée gardée',
      many: '{count} copies modifiées gardées'
    },
    refreshFailed: {
      one: '{count} copie n’a pas pu être mise à jour',
      many: '{count} copies n’ont pas pu être mises à jour'
    },
    failed:
      'Impossible de sauvegarder la bibliothèque. Vérifiez votre identité git système, le dépôt distant et les identifiants, puis réessayez.',
    setupFailed:
      'La sauvegarde n’est pas configurée : le dépôt distant est injoignable ou le premier push a échoué. Vérifiez l’URL et vos identifiants git système, puis définissez à nouveau le dépôt.',
    restoreFailed:
      '{detail}. La restauration n’a pas été entièrement annulée ; impossible de restaurer : {paths}',
    pushFailed:
      'La version est enregistrée localement, mais n’a pas pu être poussée. Vérifiez le dépôt distant et vos identifiants git système, puis sauvegardez à nouveau. Aucun historique distant n’a été écrasé.',
    invalidRemote: 'Saisissez l’URL SSH ou HTTPS d’un dépôt, sans identifiants intégrés.',
    invalidVersion:
      'Cette version de la bibliothèque n’est pas disponible. Rechargez l’historique et réessayez.',
    excluded:
      'Laissées hors de la sauvegarde, car un nom de fichier n’est pas pris en charge : {names}.',
    unsupportedName:
      'Le chemin {path} porte un nom que la sauvegarde de la bibliothèque ne prend pas en charge.',
    unsafe:
      'Impossible de sauvegarder ou de restaurer des dossiers de bibliothèque liés, des liens hors d’une compétence ou des fichiers non pris en charge.',
    remoteNotBackup:
      'Ce dépôt distant a un historique sans rapport. Utilisez un dépôt privé vide ou une sauvegarde de bibliothèque existante.',
    existingRepo:
      'Ce dossier contient déjà un dépôt git qui n’est pas géré par la sauvegarde de la bibliothèque.',
    empty: 'Aucune version de la bibliothèque pour l’instant.'
  },
  skillBatch: {
    empty: 'Sélectionnez au moins une compétence.',
    removeFailedAt: 'Impossible de mettre à jour {path} : {detail}',
    restoreFailed:
      '{detail}. Le retrait n’a pas été entièrement annulé ; impossible de restaurer : {restored}',
    invalidTag: 'Saisissez une étiquette de 1 à 80 caractères.',
    foreign:
      'Impossible de retirer {path} : cette copie n’est pas gérée. Laissez-la telle quelle ou ajoutez-la d’abord à la bibliothèque.',
    exportUnsafe:
      'Impossible d’exporter {name} : le dossier contient des liens ou des fichiers non pris en charge.',
    exportFailed: 'Impossible d’exporter les compétences : {detail}',
    exportTooLarge:
      'Ces compétences sont trop volumineuses pour un seul fichier zip. Exportez-en moins à la fois.',
    select: 'Sélectionner',
    selected: 'Sélection : {count}',
    manage: 'Gérer…',
    tags: 'Étiquettes',
    untagged: 'Sans étiquette',
    turnOn: 'Activer dans…',
    tag: 'Étiqueter',
    addTag: 'Ajouter une étiquette',
    add: 'Ajouter',
    preset: 'Ajouter au préréglage',
    export: 'Exporter en zip',
    remove: 'Retirer',
    removeMore: 'et {count} de plus',
    removeOne: 'Retirer {name}',
    removeTitle: {
      one: 'Retirer {count} compétence de la bibliothèque ?',
      many: 'Retirer {count} compétences de la bibliothèque ?'
    },
    trash: '.molylab-trash',
    removeBody: {
      zero: 'Elle n’est activée nulle part. Rien n’est supprimé définitivement.',
      one: 'Elle est activée à {count} endroit. Ces copies vont aussi dans {trash}, et les nouvelles sessions ne la reçoivent plus. Rien n’est supprimé définitivement.',
      many: 'Elle est activée à {count} endroits. Ces copies vont aussi dans {trash}, et les nouvelles sessions ne la reçoivent plus. Rien n’est supprimé définitivement.'
    },
    rename: 'Renommer',
    delete: 'Supprimer l’étiquette',
    name: 'Nom',
    done: 'Terminé',
    cancel: 'Annuler',
    failed: 'Impossible de terminer l’action. Réessayez.',
    exported: 'Zip enregistré dans {path}',
    newPreset: 'Nouveau préréglage',
    newPresetRow: '+ Nouveau préréglage',
    tagPlaceholder: 'ex. frontend',
    presetSelection: {
      one: 'Démarre avec {count} compétence sélectionnée.',
      many: 'Démarre avec {count} compétences sélectionnées.'
    },
    turnOnTitle: {
      one: 'Activer {count} compétence',
      many: 'Activer {count} compétences'
    },
    tagged: {
      one: '{count} compétence étiquetée',
      many: '{count} compétences étiquetées'
    },
    create: 'Créer',
    on: 'Activer',
    in: 'Dans',
    close: 'Quitter la sélection',
    placed: {
      one: '{count} copie activée',
      many: '{count} copies activées'
    },
    skipped: ' ; ignorées (non gérées) : {count}',
    removeFailed: 'Impossible de retirer {name} dans {path} : {detail}'
  },
  ownSet: {
    folderExists: 'Le dossier de configuration personnel existe déjà : {path}',
    insideBase: 'Lien refusé dans un dossier de configuration de base : {path}',
    skippedEntry:
      'Ignoré : {path} — lien qui sort de sa compétence, ne mène nulle part ou boucle, entrée verrouillée, ou ni fichier ni dossier',
    droppedSettings: 'Laissé hors du settings.json copié : {keys}',
    settingsInvalid: 'Impossible de copier {path} : ce n’est pas un objet JSON'
  },
  skills: {
    activity: 'Activité',
    agentConfig: 'Configuration des agents',
    activityDescription:
      'Chaque ajout, mise à jour, activation, désactivation et retrait — par vous ou par une session d’agent.',
    activityEmpty: 'Aucune activité de compétence pour l’instant.',
    activityInvalid: 'Le journal d’activité des compétences n’est pas un fichier ordinaire.',
    activityReadFailed:
      'Impossible de lire le journal d’activité des compétences. Vérifiez le fichier et réessayez.',
    activityWriteFailed:
      'La compétence a changé, mais son activité n’a pas pu être enregistrée. Vérifiez le journal d’activité et réessayez.',
    activityAdded: 'Ajoutée à la bibliothèque',
    activityUpdated: 'Mise à jour',
    activityAutoUpdated: 'Mise à jour automatiquement',
    activityOn: 'Activée',
    activityOff: 'Désactivée',
    activityPlaced: '{action} dans {place} · {agent}',
    activityRemoved: 'Retirée',
    activityMoved: 'Déplacée vers ~/.agents/skills',
    activityUser: 'Vous',
    activityMoly: 'Moly',
    activityTime: 'Heure',
    activitySkill: 'Compétence',
    activityChange: 'Changement',
    activityWho: 'Qui',
    updates: 'Mises à jour',
    close: 'Fermer',
    retry: 'Réessayer',
    updatesIntro:
      'Les sources git et dossier sont vérifiées au démarrage puis toutes les 24 heures. Mettre à jour actualise d’un coup la bibliothèque et toutes les copies non modifiées.',
    checkNow: 'Vérifier',
    checkForUpdates: 'Rechercher des mises à jour',
    todayTime: 'Aujourd’hui {time}',
    tomorrowTime: 'Demain {time}',
    versionChange: '{from} → {to}',
    manualUpdated: '{name} mise à jour : {copies} à jour',
    refreshedCopies: {
      one: '{count} copie',
      many: '{count} copies'
    },
    editedDecision: {
      one: ', {count} copie modifiée attend une décision',
      many: ', {count} copies modifiées attendent une décision'
    },
    autoUpdated: {
      one: '{count} compétence mise à jour automatiquement',
      many: '{count} compétences mises à jour automatiquement'
    },
    checking: 'Vérification…',
    afterCheck: 'Après chaque vérification',
    modeOff: 'Seulement sur demande',
    modeNotify: 'Me prévenir',
    modeAuto: 'Mettre à jour automatiquement',
    checksOff: 'Vérifie seulement quand vous cliquez sur Vérifier',
    checksDaily: 'Vérifie au démarrage puis toutes les 24 h tant que Moly est ouverte',
    lastCheck: 'dernière : {time}',
    nextCheck: 'prochaine : {time}',
    autoWarning:
      'Les nouvelles versions changent ce qui est demandé aux agents. Les copies modifiées ne sont jamais touchées.',
    notChecked: 'Pas encore vérifié. Cliquez sur Vérifier.',
    upToDate: 'Tout est à jour.',
    upstream: 'Nouvelles versions à la source',
    folderChanged: 'Modifiées dans leur dossier source',
    folderChangedHint: 'Vous l’avez modifiée dans son propre dossier après l’avoir ajoutée',
    changes: 'Changements',
    update: 'Mettre à jour',
    reimport: 'Réimporter',
    updateDiff: '{name} · changements dans SKILL.md',
    noMarkdownChanges: 'SKILL.md n’a pas changé. D’autres fichiers ont changé à la source.',
    editedCopies: 'Copies modifiées en attente de décision',
    editedCopiesHint: 'Les mises à jour ignorent les copies modifiées à la main.',
    outdatedCopies: 'Copies obsolètes',
    placementMissing:
      'La copie gérée dans {path} n’est pas disponible. Restaurez son projet ou son dossier, puis cliquez sur Réessayer.',
    adoptRunDropFailed: 'Échec de la fin de l’analyse Tout ajouter',
    stagingCleanupFailed: 'Échec du nettoyage des copies de compétences interrompues',
    legacyMoveFailed: 'Échec du déplacement des copies de compétences Codex vers ~/.agents/skills',
    updatesFailed: 'Les mises à jour des compétences n’ont pas pu aboutir. Vérifiez à nouveau.',
    updateSourceMissing:
      'Le dossier source {path} est introuvable. Restaurez-le, puis vérifiez à nouveau.',
    updateSkipped:
      'La source contient des liens ou des fichiers impossibles à copier sans risque : {paths}. Corrigez la source, puis vérifiez à nouveau.',
    updateAction: '{action} · {name}',
    updatePlacementAction: '{action} · {name} · {scope} · {vendor}',
    updateRollback:
      'La mise à jour n’a pas pu restaurer la bibliothèque. Sa copie précédente est conservée dans {path} : {reason}',
    updateStageUnknown:
      'Impossible d’identifier la compétence de la mise à jour interrompue dans {path}. Ses fichiers ont été conservés.',
    updateNameChanged:
      'La compétence source porte un autre nom. Ajoutez-la plutôt comme nouvelle compétence.',
    updateSourceChanged:
      'La source a changé depuis la vérification. Vérifiez à nouveau avant de mettre à jour.',
    adopt: 'Ajouter à la bibliothèque',
    adoptUnavailable:
      'Cette compétence ne peut plus être ajoutée à la bibliothèque. Actualisez l’écran Compétences et choisissez un dossier de compétence ordinaire.',
    adoptChanged:
      'La compétence dans {path} a changé pendant son ajout à la bibliothèque. Elle a été laissée telle quelle.',
    adoptFailed: 'Impossible d’ajouter cette compétence à la bibliothèque.',
    adoptBroken:
      'Impossible d’ajouter cette compétence : son SKILL.md n’a pas de front matter valide.',
    adopted: {
      zero: '{name} est maintenant dans la bibliothèque',
      one: '{name} est maintenant dans la bibliothèque ; {count} copie est gérée',
      many: '{name} est maintenant dans la bibliothèque ; {count} copies sont gérées'
    },
    sameSkillPlaces: 'Même compétence trouvée à {count} endroits',
    adoptDifferent: 'Même nom, contenu différent, laissées telles quelles : {paths}',
    adoptIssues: 'Impossible de gérer ces copies : {paths}',
    adoptAll: 'Tout ajouter à la bibliothèque',
    adoptAllTitle: {
      one: 'Ajouter {count} compétence à la bibliothèque ?',
      many: 'Ajouter {count} compétences à la bibliothèque ?'
    },
    adoptAllBody:
      'Chaque compétence est copiée dans la bibliothèque et son dossier d’origine devient une copie gérée. La même compétence ailleurs, avec le même contenu, devient aussi une copie.',
    adoptAllSkipping: 'Non ajoutées :',
    adoptAllConfirm: 'Ajouter {count}',
    adoptAllProgress: 'Ajout : {done} sur {total}',
    adoptAllStopping: 'Arrêt après la compétence en cours',
    adoptAllResultAdded: {
      one: '{count} compétence ajoutée',
      many: '{count} compétences ajoutées'
    },
    adoptAllResultSkipped: 'Ignorées',
    adoptAllResultFailed: 'Échecs',
    adoptAllCancelled: {
      one: 'Arrêté : {count} compétence non ajoutée',
      many: 'Arrêté : {count} compétences non ajoutées'
    },
    adoptSkipLink: {
      one: '{count} lien vers un dossier situé ailleurs',
      many: '{count} liens vers des dossiers situés ailleurs'
    },
    adoptSkipSuite: {
      one: '{count} suite qui se met à jour seule',
      many: '{count} suites qui se mettent à jour seules'
    },
    adoptSkipSynced: {
      one: '{count} compétence synchronisée',
      many: '{count} compétences synchronisées'
    },
    adoptSkipUnreadable: {
      one: '{count} compétence avec un SKILL.md illisible',
      many: '{count} compétences avec un SKILL.md illisible'
    },
    adoptSkipLarge: {
      one: '{count} dossier de plus de {mb} Mo',
      many: '{count} dossiers de plus de {mb} Mo'
    },
    adoptSkipInLibrary: {
      one: '{count} déjà dans la bibliothèque',
      many: '{count} déjà dans la bibliothèque'
    },
    adoptSkipConflict: {
      one: '{count} nom trouvé avec un contenu différent ; ajoutez-en une à la main',
      many: '{count} noms trouvés avec un contenu différent ; ajoutez-en une à la main'
    },
    newSkill: 'Nouvelle compétence trouvée : {name}',
    newSkills: {
      one: '{count} nouvelle compétence trouvée',
      many: '{count} nouvelles compétences trouvées'
    },
    seeThem: 'Voir',
    addToMoly: 'Ajouter à Moly',
    addAllToMoly: 'Tout ajouter',
    later: 'Plus tard',
    sameSkill: {
      one: 'même compétence à {count} autre endroit',
      many: 'même compétence à {count} autres endroits'
    },
    details: 'Détails de la compétence',
    detailsFor: 'Détails : {name}',
    closeDetails: 'Fermer les détails de la compétence',
    content: 'Contenu',
    use: 'Utilisation',
    whereOn: 'Active dans',
    turnOffIn: 'Désactiver {name} dans {place}',
    removeFromLibrary: 'Retirer de la bibliothèque',
    perAgent: 'Par agent',
    files: 'Fichiers',
    source: 'Source',
    version: 'Version',
    added: 'Ajoutée',
    tags: 'Étiquettes',
    openEditor: 'Ouvrir le dossier dans l’éditeur',
    editorFailed:
      'Impossible d’ouvrir le dossier de la compétence dans Visual Studio Code. Vérifiez qu’il est installé et réessayez.',
    turnOn: 'Activer',
    on: 'Activée',
    turnOff: 'Désactiver',
    review: 'Examiner',
    replaceForeign: 'Remplacer',
    actionLabel: '{action} · {scope} · {vendor}',
    foreignTitle: 'Remplacer la copie non gérée {name} dans {scope} · {vendor} ?',
    foreignBody:
      'Ce dossier n’est pas géré par Moly. Le remplacer met le dossier existant à la corbeille et place ici la version de la bibliothèque.',
    cancel: 'Annuler',
    unavailable: 'Indisponible',
    perAgentNote:
      'Normalement, une compétence est activée pour tous les agents. Désactivez-la ici pour la réserver à un seul agent.',
    petBase:
      'Moly (la mascotte) utilise Tous les espaces : elle suit donc la ligne Tous les espaces.',
    add: 'Ajouter une compétence',
    sourcePlaceholder: 'Collez un lien, ou déposez ici un dossier ou un zip',
    sourceUnknown: 'Lien GitHub, ou dossier ou archive sur ce Mac',
    sourceGit: 'Dépôt git',
    sourceFolder: 'Dossier sur ce Mac',
    sourceZip: 'Archive',
    choose: 'Choisir…',
    chooseFolder: 'Dossier…',
    chooseZip: 'Archive…',
    chooseSource: 'Choisissez un dossier ou une archive',
    find: 'Chercher des compétences',
    finding: 'Récupération… recherche de dossiers avec SKILL.md',
    found: {
      one: '{count} compétence trouvée',
      many: '{count} compétences trouvées'
    },
    alreadyInLibrary: 'Déjà dans la bibliothèque',
    turnOnIn: 'Activer dans',
    turnOnNote: 'Pour tous les agents à cet endroit.',
    nowhere: 'Nulle part pour l’instant',
    addCount: {
      one: 'Ajouter {count} compétence',
      many: 'Ajouter {count} compétences'
    },
    adding: 'Ajout des compétences…',
    importFailed: 'Impossible d’ajouter des compétences depuis {source} : {reason}',
    importRollback: 'L’import a échoué et le nettoyage n’a pas pu se terminer : {reason}',
    importUnknown: 'La source n’a pas pu être lue.',
    importEmpty: 'Aucun dossier avec SKILL.md trouvé.',
    importDuplicate:
      'La compétence « {name} » est déjà dans la bibliothèque ou apparaît plusieurs fois dans cette source.',
    importSelection: 'Choisissez au moins une compétence disponible.',
    importConflict: 'Impossible d’activer {name} dans {path} : une compétence s’y trouve déjà.',
    gitUrlInvalid:
      'Utilisez une URL git https ou ssh avec un chemin de dossier valide et sans mot de passe intégré.',
    gitTreeRefMissing: 'La branche ou l’étiquette du lien est introuvable dans ce dépôt : {ref}.',
    gitHostKey:
      'L’hôte SSH ne figure pas dans vos hôtes connus. Connectez-vous-y une fois avec ssh ou git dans un terminal, puis réessayez.',
    gitAuth: 'Git n’a pas pu se connecter à ce dépôt. Vérifiez votre accès.',
    gitFailed: 'Git n’a pas pu récupérer ce dépôt. Vérifiez l’URL et les droits d’accès.',
    gitTimeout: 'Git n’a pas terminé en 60 secondes.',
    zipInvalid: 'L’archive est endommagée ou utilise un format ZIP non pris en charge.',
    zipTooLarge: 'L’archive dépasse la limite totale de 50 Mo.',
    zipUnsafe: 'L’entrée {path} de l’archive sort de son dossier ou a un chemin dangereux.',
    zipLink:
      'L’entrée {path} de l’archive est un lien ou un fichier spécial ; seuls les fichiers et dossiers sont acceptés.',
    library: 'Bibliothèque',
    overview: 'Aperçu',
    where: 'Où',
    sidebar: 'Barre latérale des compétences',
    tidyUp: 'Ranger',
    followsAll: '= Tous les espaces',
    ownSkills: '+ propres',
    placeCost: {
      one: 'Une nouvelle session ici démarre avec {count} compétence, environ {tokens} tokens',
      many: 'Une nouvelle session ici démarre avec {count} compétences, environ {tokens} tokens'
    },
    packsIn: 'Packs dans {place}',
    addedIn: 'Ajoutées dans {place}',
    packUse: '{used} sur {count} utilisées en 30 jours',
    packUsed: '{used}/{count}',
    pluginPerSpace:
      'Les plugins Claude s’activent et se désactivent par espace. Ouvrez un espace pour y changer ce plugin.',
    placePage: 'Ce que reçoit une nouvelle session',
    whoBase: 'Chaque espace sans ensemble personnel reçoit exactement ceci.',
    whoFollows:
      'Suit Tous les espaces. Changer un pack ici donne à cet espace son ensemble personnel, à partir d’une copie.',
    whoSpace: 'Seules les sessions de cet espace reçoivent ceci.',
    whoProject:
      'Projet de l’espace {space}. Ses sessions reçoivent tout ce que reçoit l’espace {space}, plus ce qui est ajouté ici.',
    placeLede: 'Une nouvelle session ici démarre avec {skills} — environ {tokens}.',
    layersLede: '{fromSpace} de l’espace {space}, {added} ajoutées ici.',
    layerSpace: 'de l’espace {space}',
    layerAdded: 'ajoutées dans ce projet',
    layerWritten: 'écrites pour ce projet',
    layerPart: {
      space: '{name} · de l’espace',
      added: '{name} · ajout du projet'
    },
    comesFrom: 'Vient de l’espace {space}',
    packAdded: '+{count}',
    tooBigTitle: 'Trop volumineux pour un dépôt : {name}',
    tooBigBody:
      '{name} occupe {size}. Les compétences ajoutées à un projet sont copiées dans son dépôt et ajoutées dans un commit. Activez-le plutôt pour l’espace {space}, ou choisissez-y des compétences une à une.',
    tooBigSkillBody:
      '{name} occupe {size}. Les compétences ajoutées à un projet sont copiées dans son dépôt et ajoutées dans un commit. Activez-la plutôt pour l’espace {space}.',
    pickSingles: 'Choisir une à une',
    turnOnInSpace: 'Activer dans l’espace {space}',
    writtenTitle: 'Écrites pour ce projet',
    writtenWhere: 'Dans le dépôt : {claude} et {codex} — dans un commit avec le code',
    writtenNone:
      'Aucune compétence écrite pour ce projet pour l’instant. Un agent peut aussi en écrire une : un dossier avec SKILL.md dans le dépôt.',
    writtenFailed: 'Impossible de lire les compétences écrites pour ce projet.',
    onBranch: 'sur la branche {branch}',
    onBranchTitle: 'Seulement sur la branche du worktree jusqu’à sa fusion',
    byYou: 'Vous',
    byTask: '{agent} · worktree « {task} »',
    byAgent: 'Un agent',
    openSkillFile: 'Ouvrir {name}',
    newProjectSkill: 'Nouvelle compétence pour ce projet',
    newSkillTitle: 'Nouvelle compétence · {project}',
    newSkillName: 'Nom',
    newSkillWhen: 'Quand les agents doivent-ils l’utiliser ?',
    newSkillCreates:
      'Moly crée {path} et son équivalent pour Codex dans le dépôt, puis l’ouvre dans votre éditeur.',
    newSkillCommitted: 'Elle part dans un commit avec le code : votre équipe la reçoit aussi.',
    createAndOpen: 'Créer et ouvrir',
    createSkillFailed: 'Impossible de créer la compétence. Réessayez.',
    placeSkills: {
      one: '{count} compétence',
      many: '{count} compétences'
    },
    placeTokens: '{tokens} tokens',
    budget: 'Coût en tokens par pack',
    budgetPart: '{name} · {tokens} tokens',
    otherSkills: 'Autres compétences',
    share: '{share} %',
    views: 'Vues',
    viewPacks: 'Packs',
    viewTiles: 'Vignettes',
    viewMap: 'Carte',
    mapHint:
      'Chaque bloc est un pack : sa taille suit les tokens par session, sa couleur l’usage. Cliquez sur un bloc pour choisir ses compétences ; cochez des packs dans la barre latérale.',
    blockUse: '{used}/{count} utilisées · {tokens} tok',
    tileUsed: '{used}/{count} utilisées',
    tileTokens: '{tokens} tok',
    backToMap: 'Retour à la carte',
    panelMeta: {
      one: '{kind} · {count} compétence',
      many: '{kind} · {count} compétences'
    },
    packKind: {
      plugin: 'Plugin Claude',
      skillssh: 'skills.sh',
      suite: 'Suite git · se met à jour seule',
      synced: 'Synchronisé par Claude',
      family: 'Groupé par nom',
      single: 'Compétences isolées'
    },
    calls: '{count}×',
    unused: 'inutilisée',
    pluginSkill:
      'Fournie avec le plugin {pack} ; cochez le pack dans la barre latérale pour l’activer ou la désactiver.',
    fromSpace: 'Vient de l’espace de ce projet ; désactivez-la dans l’espace.',
    fixedWord: {
      plugin: 'plugin',
      space: 'espace',
      unmanaged: 'non gérée'
    },
    onIn: '{name} activée dans {place}',
    offIn: '{name} désactivée dans {place}',
    pluginsFailed: 'Impossible de savoir quels plugins Claude sont activés.',
    tidyIntro: {
      one: 'Moly a trié {count} pack selon ce que les agents ont réellement utilisé ces 30 derniers jours. Chaque carte propose une décision ; tout changement peut être annulé, et un pack supprimé va dans la Corbeille.',
      many: 'Moly a trié vos {count} packs selon ce que les agents ont réellement utilisé ces 30 derniers jours. Chaque carte propose une décision ; tout changement peut être annulé, et un pack supprimé va dans la Corbeille.'
    },
    tidyLearning:
      'Pas encore assez d’historique. Moly propose des changements après 7 jours d’utilisation des compétences.',
    tidyPlace: 'Endroit à ranger',
    tidyDecided: '{decided}/{count} décidés',
    tidyTokensNow: '{tokens} tokens par session actuellement',
    tidyLane: {
      keep: 'Garder',
      trim: 'Alléger',
      off: 'Désactiver'
    },
    tidyLaneHint: {
      keep: 'Souvent utilisé. Rien à faire.',
      trim: 'Quelques compétences utilisées, la plupart non.',
      off: 'Inutilisé depuis 30 jours.'
    },
    tidyCardMeta: {
      one: '{kind} · {count} compétence · {size}',
      many: '{kind} · {count} compétences · {size}'
    },
    tidyWhyOff: 'Rien d’utilisé en 30 jours.',
    tidyWhyTrim: 'Jamais utilisées : {unused} sur {count}.',
    tidyWhyKeep: '{used} sur {count} utilisées.',
    tidyUnknown: 'Utilisation inconnue — exécutions pas encore comptées : {agents}',
    tidyNew: 'Nouveau',
    tidyCost: '{tokens} tokens dans chaque session.',
    tidyCostUnused: '{tokens} tokens dans chaque session, dont {unused} inutilisés.',
    tidyOldVersions: 'Anciennes versions : {size}',
    tidyFree: 'Les libérer',
    tidyFreed: 'Anciennes versions du pack {pack} mises à la Corbeille · {size} libérés',
    tidyFreedNone: 'Il ne restait aucune ancienne version du pack {pack} à libérer.',
    tidyFreeFailed: 'Impossible de mettre les anciennes versions à la Corbeille.',
    deletePack: 'Supprimer…',
    deleteTitle: 'Supprimer {pack} partout ?',
    deleteHow: {
      plugin: 'Désinstalle le plugin Claude {pack} et supprime ses versions en cache.',
      skillssh:
        'Retire ses compétences de ~/.agents/skills, les liens vers elles dans ~/.claude/skills et son entrée dans le fichier de verrouillage de skills.sh.',
      suite: 'Retire la suite et les dossiers qui pointent vers elle.',
      family: 'Retire ces dossiers de compétences de tous les endroits où ils se trouvent.',
      single: 'Retire ces dossiers de compétences de tous les endroits où ils se trouvent.'
    },
    deleteEffect: {
      one: 'Plus aucun espace ni projet ne reçoit la compétence de ce pack ({count}). Les fichiers vont dans la Corbeille de macOS : vous pourrez encore les remettre depuis là.',
      many: 'Plus aucun espace ni projet ne reçoit ses {count} compétences. Les fichiers vont dans la Corbeille de macOS : vous pourrez encore les remettre depuis là.'
    },
    deleteFolders: {
      one: '{dir} · {count} dossier',
      many: '{dir} · {count} dossiers'
    },
    deleteLinks: {
      one: '{dir} · {count} lien',
      many: '{dir} · {count} liens'
    },
    deleteNoSpace: '≈ 0 Ko',
    deleteRepository: '{project} — dans le dépôt',
    deleteCommit: 'commit nécessaire',
    deleteUsed: {
      one: '{count} de ses compétences a été utilisée ces 30 derniers jours : {names}.',
      many: '{count} de ses compétences ont été utilisées ces 30 derniers jours : {names}.'
    },
    deleteChecking: 'Vérification de ce qui part…',
    deleteDo: 'Supprimer · {size} à la Corbeille',
    deletePlanFailed: 'Impossible de vérifier ce que Supprimer retirerait.',
    deleteFailed: 'Impossible de mettre le pack à la Corbeille.',
    deleteSyncedNote: 'Synchronisé par Claude ; on peut seulement le désactiver',
    inTrash: '{pack} est dans la Corbeille · {size} libérés',
    putBack: 'Remettre',
    putBackFailed: 'Impossible de remettre le pack.',
    deleteSynced: 'Claude synchronise ce pack et le ramène : on peut seulement le désactiver.',
    deleteOutside:
      '{path} n’est pas dans un dossier de compétences : Moly ne le supprime donc pas.',
    deleteNothing: 'Il ne reste rien de ce pack à supprimer.',
    putBackSkipped:
      'Remis, sauf ce qui appartenait à {projects} : ce dossier n’existe plus, ces liens, copies et réglages ont donc été ignorés.',
    putBackGone: 'Il ne reste rien à remettre.',
    putBackTaken:
      'Un nouvel élément se trouve dans {path} : le pack n’a pas pu être remis. Déplacez-le ailleurs et réessayez.',
    putBackFileChanged:
      '{path} n’a plus la section où se trouvait l’entrée de ce pack : il n’a pas pu être remis.',
    putBackNoTrash:
      'Le dossier de la Corbeille {path} est introuvable : le pack n’a pas pu être remis.',
    putBackEmptied: '{path} n’est plus dans la Corbeille : le pack n’a pas pu être remis.',
    trashOtherDisk:
      '{path} est sur un autre disque : Moly ne peut pas le mettre à la Corbeille puis le remettre.',
    heldOtherDisk:
      '{path} n’a pas pu être déplacé dans le dossier d’attente de Moly sur son disque : Moly ne peut pas le supprimer puis le remettre.',
    heldNoFolder:
      'Moly n’a pas pu créer son dossier d’attente {folder} : elle ne peut pas supprimer {path} puis le remettre.',
    deleteStuck:
      'Suppression interrompue : {error} Moly n’a pas pu tout remettre : {rollback} Ce qui n’a pas été remis est dans la Corbeille.',
    tidyFreeInUse:
      'Une session Claude lancée avant la mise à jour du pack {pack} peut encore utiliser ses anciennes versions. Fermez-la, puis libérez-les.',
    tidyAlsoIn: {
      one: '{count} nom de compétence aussi présent dans un autre pack',
      many: '{count} noms de compétence aussi présents dans un autre pack'
    },
    tidyKeepAll: 'Tout garder',
    tidyKeepUsed: {
      one: 'Garder {count} utilisée',
      many: 'Garder les {count} utilisées'
    },
    tidyTurnOff: 'Désactiver',
    tidyTurnOffEverywhere: 'Désactiver partout',
    tidyOnInNoSpace:
      'Aucun espace n’a {name} activé. Supprimez-le pour que les nouveaux espaces ne le reçoivent pas.',
    tidyKept: 'Gardé',
    tidyKeptUsed: {
      one: '{count} utilisée gardée',
      many: '{count} utilisées gardées'
    },
    tidyKeptHint:
      'Chaque pack revient sur le tableau après 30 jours, ou plus tôt s’il gagne une compétence.',
    tidyKeptReadFailed: 'Impossible de lire quels packs vous avez gardés : {error}',
    tidyKeepFailed:
      'Impossible d’enregistrer « Tout garder », le pack reste donc sur le tableau : {error}',
    tidyUnkeepFailed: 'Impossible de remettre le pack sur le tableau : {error}',
    tidyOffIn: 'Désactivé dans {place}',
    tidyLeftOn: {
      one: '{count} reste activée : modifiée ou non placée par Moly',
      many: '{count} restent activées : modifiées ou non placées par Moly'
    },
    tidyOffInSpaces: {
      one: 'Désactivé dans {count} espace',
      many: 'Désactivé dans {count} espaces'
    },
    tidySpacesStillOn: {
      one: 'encore activé dans {count} espace',
      many: 'encore activé dans {count} espaces'
    },
    tidyPlaceFailed: 'Impossible de modifier {place} : {error}',
    tidyNothingChanged:
      'Rien n’a changé pour le pack {pack} : ses copies ont été modifiées ou non placées par Moly, elles restent donc activées.',
    tidyUndo: 'Annuler',
    tidyOff: 'Désactiver {pack}',
    tidyOffWhy: {
      one: 'Sa compétence ({count}) n’a pas été utilisée depuis 30 jours.',
      many: 'Aucune de ses {count} compétences n’a été utilisée depuis 30 jours.'
    },
    tidyTrim: 'Garder seulement les compétences utilisées du pack {pack}',
    tidyTrimWhy: '{used} sur {count} utilisées en 30 jours.',
    tidyClash: '{name} se trouve dans {packs}',
    tidyClashWhy:
      'L’agent prend l’une ou l’autre copie. Gardez-en une pour qu’une même demande suive les mêmes instructions.',
    tidySameTitle: 'Le même nom deux fois',
    tidySameIntro:
      'Deux packs fournissent une compétence du même nom. L’agent prend l’une ou l’autre copie à chaque fois, et l’historique ne dit pas laquelle a été exécutée. Gardez-en une ; l’autre est désactivée dans son pack, pas supprimée.',
    tidySameCalls: {
      one: '{count}× en 30 jours — l’historique ne dit pas quelle copie a été exécutée',
      many: '{count}× en 30 jours — l’historique ne dit pas quelle copie a été exécutée'
    },
    tidySameUnused: 'Inutilisée depuis 30 jours',
    tidyKeepThis: 'Garder celle-ci',
    tidyKeepBoth: 'Garder les deux',
    tidyKeepingBoth: 'Les deux sont gardées',
    tidyCopyOff: 'Désactivée',
    tidyRenameOne: 'En renommer une…',
    tidyRenamed: 'Copie du pack {pack} renommée en {name} — les deux restent activées',
    tidySameName:
      'Les deux copies s’appellent {name} : Moly ne peut pas en désactiver une seule. Renommez-en plutôt une.',
    renameTitle: 'Renommer une copie :',
    renameBody:
      'Les deux copies restent activées, sous des noms différents, pour que l’agent puisse les distinguer. Moly renomme le dossier et le nom dans son SKILL.md.',
    renameCan: 'Sa copie peut être renommée',
    renameWhy: {
      plugin: 'Les compétences de plugin gardent les noms de leur plugin',
      synced: 'Claude garde les noms synchronisés',
      suite: 'La suite se met à jour seule et remettrait l’ancien nom',
      library: 'La copie de Moly issue de la bibliothèque garde son nom'
    },
    renameNew: 'Nouveau nom',
    renameDo: 'Renommer',
    renameSkillsSh:
      'Une mise à jour de skills.sh peut remettre l’ancien nom ; si c’est le cas, Moly le signalera à nouveau.',
    renameNotAllowed:
      'Moly renomme seulement les compétences installées à la main ou avec skills.sh ; les noms de plugin, synchronisés et de suite restent tels quels.',
    renameLibraryCopy:
      'Ici, {name} est la copie de Moly issue de la bibliothèque. Renommez plutôt l’autre copie.',
    renameTaken: 'Un dossier de compétence nommé {name} existe déjà à cet endroit.',
    renameLinksClash:
      'La copie et ses liens ne pourraient pas tous porter le nom {name} : rien n’a été renommé. Retirez d’abord le lien en trop.',
    renameNotWritable:
      'Impossible d’écrire dans {folder}. Rendez le dossier accessible en écriture et réessayez.',
    renameFailed: 'Impossible de renommer cette compétence.',
    pluginUnknown: 'Le plugin Claude {id} n’est pas installé.',
    overviewTitle: 'Aperçu des compétences',
    overviewLedeBase:
      'Chaque nouvelle session lit toujours les {skills} activées dans Tous les espaces — environ {tokens} tokens avant le premier message.',
    overviewNoSkills: 'Aucune compétence installée pour l’instant.',
    overviewLedeUse:
      'Les agents ont utilisé {used} des {total} compétences installées ces 30 derniers jours.',
    overviewLearning:
      'Apprentissage en cours : Moly a moins de 7 jours d’utilisation des compétences, elle montre donc ce qu’elle a et ne propose encore rien.',
    overviewCounted: 'Les exécutions sont comptées seulement à partir de l’historique de Claude.',
    overviewDays: 'Appels de compétences par jour',
    overviewDaysHint: '30 derniers jours · d’après l’historique de Claude sur ce Mac',
    overviewBar: {
      one: '{day} : {count} appel',
      many: '{day} : {count} appels'
    },
    overviewToday: 'aujourd’hui',
    overviewSuggests: 'Moly propose',
    overviewSaved: '−{tokens}',
    overviewOpenTidy: 'Ouvrir Ranger',
    overviewNothingToTidy: 'Rien à ranger.',
    overviewMostUsed: 'Les plus utilisées',
    overviewMostUsedHint: '30 jours',
    overviewNoCalls: 'Aucun appel de compétence pour l’instant.',
    overviewFading: 'En perte de vitesse',
    overviewFadingHint: 'utilisées, mais pas la semaine dernière',
    overviewNothingFading: 'Rien en perte de vitesse.',
    daysAgo: {
      one: 'il y a {count} jour',
      many: 'il y a {count} jours'
    },
    overviewNever: 'Jamais utilisées',
    overviewNeverHint: {
      one: '{count} compétence dans {packs}',
      many: '{count} compétences dans {packs}'
    },
    overviewNeverPacks: {
      one: '{count} pack',
      many: '{count} packs'
    },
    overviewNothingNever: 'Tous les packs ont servi.',
    overviewPlaces: 'Chaque endroit, par session',
    overviewPlacesHint: 'compétences et tokens avec lesquels démarre une nouvelle session',
    libraryIntro:
      'Chaque compétence gérée par Moly se trouve ici une seule fois, dans ~/molylab/skills. Activez-la par espace ou par projet.',
    nextSession:
      'Les changements s’appliquent aux sessions lancées ensuite. Les sessions en cours gardent ce qu’elles avaient au départ.',
    search: 'Rechercher des compétences',
    all: 'Toutes',
    inUse: 'Utilisées',
    notInUse: 'Inutilisées',
    libraryUsed: '{calls}× en 30 jours · dernière utilisation il y a {age}',
    libraryUnused: 'Inutilisée depuis 30 jours',
    libraryUsePending: 'Utilisation pas encore comptée',
    libraryUnusedPending:
      'L’utilisation n’est pas encore comptée, aucune compétence n’apparaît donc comme inutilisée.',
    libraryFilter: 'Filtrer les compétences',
    notUsed30: 'Inutilisées depuis 30 jours',
    librarySort: 'Trier les compétences',
    librarySortBy: {
      mostUsed: 'Les plus utilisées',
      leastRecentlyUsed: 'Utilisées il y a le plus longtemps',
      name: 'Nom',
      recentlyAdded: 'Ajoutées récemment'
    },
    noMatch: 'Aucune compétence ne correspond.',
    empty: 'Aucune compétence dans la bibliothèque pour l’instant.',
    loading: 'Chargement des compétences…',
    loadFailed: 'Impossible de charger les compétences. Réessayez.',
    updating: 'Mise à jour…',
    updatingHint: 'affichage de ce que Moly a vu la dernière fois',
    readingHistory: 'Lecture de l’historique…',
    readingHistoryHint: 'l’utilisation des compétences est comptée d’après l’historique de Claude',
    historyFailed: 'Impossible de lire l’historique de Claude.',
    detailFailed: 'Impossible de charger cette compétence. Réessayez.',
    filesFailed: 'Impossible de lister les fichiers de cette compétence. Réessayez.',
    markerMissing: 'Il n’y a pas de SKILL.md dans {path}, ou c’est un lien et non un fichier.',
    filesTruncated:
      'Tous les fichiers ne sont pas listés ici. Ouvrez le dossier dans l’éditeur pour les voir tous.',
    changeFailed: 'Impossible de modifier cette compétence. Réessayez.',
    shared: 'Configuration partagée',
    sharedIntro: '{name} suit Tous les espaces.',
    sharedBody:
      'Claude et Codex reçoivent toutes les compétences activées dans Tous les espaces. Pour leur donner un ensemble à part, passez cet espace à sa propre configuration dans Réglages de l’espace. Les compétences de Grok se gèrent ici et s’appliquent dès votre prochain message, sans redémarrage.',
    openBase: 'Ouvrir Tous les espaces',
    spaceSettings: 'Réglages de l’espace…',
    fromLibrary: 'De la bibliothèque',
    notInLibrary: 'Absente de la bibliothèque',
    orphanChanged:
      'La copie {name} dans {path} a changé. Vérifiez le dossier avant de la retirer ; Moly ne l’écrasera pas.',
    state: 'État',
    current: 'À jour',
    edited: 'Modifiée',
    outdated: 'Obsolète',
    foreign: 'Non gérée par Moly',
    newSkillsSection: 'Nouvelles compétences',
    foreignNote: 'Installées autrement ; Moly ne les modifie jamais.',
    linkedNote: '{vendor} lié à la copie {target}',
    linkTo: 'Lier à',
    linkedFrom: '{vendor} utilise cette copie via un lien ; désactivez d’abord {vendor} ici.',
    suite: {
      one: '{count} compétence · se met à jour seule',
      many: '{count} compétences · se met à jour seule'
    },
    synced: 'Synchronisées par Claude',
    singleSkills: 'Compétences isolées',
    syncedNote: 'Claude les tient à jour avec claude.ai ; Moly les laisse telles quelles.',
    syncedCopies: {
      one: '{count} copie',
      many: '{count} copies'
    },
    grokNextMessage:
      'Claude et Codex appliquent les changements dans les nouvelles sessions. Grok les applique dès votre prochain message, sans redémarrage.',
    switchLabel: '{name} · Activée ici',
    vendorSwitchLabel: '{name} · {vendor}',
    onHere: 'Activée ici',
    switchTitle: 'Activée pour tous les agents dans {place}',
    reaches: 'Une compétence activée ici atteint tous les agents, Claude et Codex, dans {place}.',
    reachesBase:
      'Une compétence activée ici atteint tous les agents, Claude et Codex, dans chaque espace qui utilise Tous les espaces.',
    onlyOn: '{vendor} seulement',
    editNameChanged:
      'Impossible d’enregistrer la compétence « {name} » comme version de la bibliothèque sous le nom « {editedName} ». Gardez le nom « {name} » ou ajoutez-la comme nouvelle compétence.',
    editChanged: 'Cette copie a changé. Fermez cette fenêtre et examinez-la à nouveau.',
    editSkipped:
      'Impossible d’enregistrer ces fichiers sans risque : {paths}. La bibliothèque n’a pas changé.',
    diffLinesOmitted: {
      one: '{count} ligne omise.',
      many: '{count} lignes omises.'
    },
    diffTooLarge:
      'Le fichier {path} est trop volumineux pour l’aperçu. {size} octets ; empreinte : {hash}',
    diffLink: 'Lien vers {path}',
    diffBinary: 'Contenu binaire (SHA-256 : {hash})',
    saveLibrary: 'Enregistrer comme version de la bibliothèque',
    diffHeading: 'bibliothèque → {scope}',
    diffMadeExecutable: 'Rendu exécutable',
    diffNotExecutable: 'N’est plus exécutable',
    replaceRollbackFailed:
      '{detail}. La copie précédente n’a pas pu être remise ; elle se trouve toujours dans {path}',
    replacedEdited: 'Remplacée. Votre modification est dans .molylab-trash',
    diffFailed: 'Impossible de comparer cette copie. Réessayez.',
    saveFailed: 'Impossible d’enregistrer cette copie comme version de la bibliothèque.',
    saveResult: {
      one: '{name} enregistrée dans la bibliothèque depuis cette copie : {count} copie actualisée',
      many: '{name} enregistrée dans la bibliothèque depuis cette copie : {count} copies actualisées'
    },
    saveEdited: {
      one: '{count} copie modifiée attend une décision',
      many: '{count} copies modifiées attendent une décision'
    },
    saveIssues: 'Copies qui demandent encore de l’attention : {paths}',
    editedTitle: '{name} a été modifiée dans {scope} · {vendor}',
    editedBody:
      'Quelqu’un a modifié cette copie après que Moly l’a placée. Les mises à jour l’ignorent jusqu’à votre décision.',
    orphanEditedBody:
      'Cette copie modifiée n’est plus disponible dans la bibliothèque. Déplacez-la dans ',
    trashFolder: '.molylab-trash',
    orphanEditedBodyEnd: ' pour la désactiver, ou gardez la modification.',
    moveToTrash: 'Mettre à la corbeille',
    keepEdit: 'Garder la modification',
    replace: 'Remplacer par la bibliothèque',
    skipped: 'Entrées ignorées : {paths}',
    invalidName: 'Nom de compétence non valide.',
    formatRefused: '{name} ne respecte pas le format SKILL.md : {reasons}',
    projectSkillExists: 'Le dépôt a déjà un dossier de compétence {name} dans {path}.',
    projectSkillMissing: 'Aucun SKILL.md pour {name} dans {path}.',
    format: {
      nameLength: 'Le nom doit faire de 1 à 64 caractères — certains agents l’ignorent',
      nameCapitals: 'Le nom contient des majuscules — certains agents l’ignorent',
      nameCharacters:
        'Le nom ne peut contenir que des minuscules, des chiffres et des tirets — certains agents l’ignorent',
      nameHyphenEdge: 'Le nom commence ou finit par un tiret — certains agents l’ignorent',
      nameDoubleHyphen: 'Le nom contient deux tirets d’affilée — certains agents l’ignorent',
      nameFolder: 'Le nom ne correspond pas à celui de son dossier — certains agents l’ignorent',
      descriptionLength:
        'La description doit faire de 1 à 1024 caractères — certains agents l’ignorent',
      compatibilityLength: 'La compatibilité dépasse 500 caractères — certains agents l’ignorent'
    },
    formatWarning: 'Ne respecte pas le format SKILL.md',
    sessionCost: 'Chaque session',
    runCost: 'À l’exécution',
    costTokens: '~{count} tokens',
    longHint: 'Longue — répartissez la référence en fichiers',
    invalidTarget: 'Cette destination de compétence n’est plus disponible.',
    libraryMissing: 'La compétence « {name} » n’est plus dans la bibliothèque.',
    frontmatterAbsent: 'Le front matter est absent dans {path}',
    frontmatterBroken: 'Le front matter dans {path} n’est pas du YAML valide',
    frontmatterNoField: 'Le front matter dans {path} n’a pas de champ {field}',
    folderLinked: '{path} est un lien, pas un dossier de compétence',
    folderNotDirectory: '{path} est un fichier, pas un dossier de compétence',
    indexInvalid:
      'L’index des compétences {path} est endommagé. Corrigez-le ou retirez-le ; Moly ne l’écrasera pas.',
    indexNotFile:
      'L’index des compétences {path} est un lien ou un dossier, pas un fichier ordinaire. Déplacez-le ou retirez-le ; Moly ne l’écrasera pas.'
  },
  plugins: {
    title: 'Plugins',
    help: 'Sessions Claude seulement. Les données des plugins sont partagées avec les autres espaces.',
    baseOn: 'Par défaut (activé)',
    baseOff: 'Par défaut (désactivé)',
    on: 'Activé',
    off: 'Désactivé',
    missing: 'Non installé — Retirer',
    save: 'Enregistrer les plugins',
    loading: 'Chargement des plugins',
    empty: 'Aucun plugin installé',
    scopeTitle: '{name} · Plugins'
  },
  presets: {
    title: 'Préréglages',
    count: '{count}/{total}',
    new: 'Nouveau préréglage',
    name: 'Nom',
    create: 'Créer',
    save: 'Enregistrer',
    rename: 'Renommer',
    delete: 'Supprimer',
    add: 'Ajouter des compétences',
    remove: 'Retirer du préréglage',
    applyTo: 'Appliquer à…',
    apply: 'Appliquer',
    off: 'Tout désactiver',
    to: 'À',
    cancel: 'Annuler',
    intro:
      'Un préréglage active ses compétences en un clic. Il est copié une seule fois : modifier le préréglage ensuite ne change pas les espaces où il a été appliqué.',
    inUse: 'Utilisé',
    unused: 'Appliqué nulle part pour l’instant.',
    start: 'Démarrer avec un préréglage',
    none: 'Aucun',
    startNoteBefore:
      'Quand un espace passe à sa propre configuration, les Réglages de l’espace proposent ',
    startNoteAfter: ', pour qu’un nouvel espace démarre avec vos compétences habituelles.',
    startFailed:
      'L’espace est passé à sa propre configuration, mais le préréglage n’a pas été appliqué. Appliquez-le depuis Compétences. {detail}',
    reorderInvalid: 'La liste des préréglages a changé. Rechargez-la et réessayez.',
    addEmpty: 'Toutes les compétences de la bibliothèque sont déjà dans ce préréglage.',
    invalid: 'Saisissez un nom de préréglage de 1 à 80 caractères.',
    nameExists: 'Un préréglage porte déjà ce nom.',
    missingSkill: 'N’est plus dans la bibliothèque',
    missing: 'Ce préréglage n’existe plus.',
    failed: 'Impossible d’enregistrer ou d’appliquer le préréglage.',
    result:
      'Changées : {changed} · ignorées (non gérées) : {skipped} · copies modifiées gardées : {kept}',
    alreadyOn: 'Déjà activée',
    turnsOn: 'Sera activée',
    skipped: 'Ignorée : non gérée',
    moveUp: 'Monter',
    moveDown: 'Descendre'
  },
  skillFlows: {
    title: 'Préréglages de vérification',
    intro:
      'Un préréglage de revue est une liste ordonnée de compétences qui vérifie le travail terminé. Ensuite, l’agent corrige ou refuse chaque remarque. Les nouvelles sessions en reçoivent une copie ; les modifications ultérieures ne changent pas les sessions qui en ont déjà une.',
    groups: {
      code: {
        title: 'Préréglages de revue du code',
        tag: 'vérifie le code',
        line: 'Quand un agent termine un travail, le préréglage lit le code étape par étape. Ensuite, l’agent corrige ou refuse chaque remarque.',
        new: 'Nouveau préréglage de revue du code'
      },
      plan: {
        title: 'Préréglages de revue du plan',
        tag: 'vérifie le plan',
        line: 'Avant que les agents de l’orchestrateur commencent à construire, le préréglage lit le plan. Ensuite, le planificateur le corrige.',
        new: 'Nouveau préréglage de revue du plan',
        empty:
          'Aucune revue du plan ne s’exécute tant que vous n’avez pas créé un préréglage de revue du plan et ne l’avez pas choisi comme revue du plan d’un orchestrateur.'
      }
    },
    card: {
      name: 'Nom du préréglage',
      noSteps: 'Aucune étape pour l’instant. Ajoutez une compétence de la bibliothèque.',
      addStep: 'Ajouter une étape',
      removeStep: 'Retirer l’étape',
      fixes: { code: 'L’agent corrige le code', plan: 'Le planificateur corrige le plan' },
      fixesNote: 'Toujours en dernier : chaque remarque est corrigée ou refusée, avec une raison',
      usedIn: 'Utilisé dans : {places}',
      notUsed: 'Pas encore utilisé',
      newSessions: 'Nouvelles sessions',
      orchestrator: { plan: 'Orchestrateur de {name} ①', code: 'Orchestrateur de {name} ②' },
      delete: 'Supprimer {name}',
      deleteTitle: 'Supprimer {name} ?',
      deleteUsed: 'Il est utilisé dans : {places}. Ces endroits passeront à Aucun.',
      deleteUnused: 'Il n’est encore utilisé nulle part.',
      deleting: 'Suppression…'
    },
    sidebar: { code: 'Revue du code', plan: 'Revue du plan' },
    add: 'Ajouter une compétence',
    remove: 'Retirer du préréglage de vérification',
    cancel: 'Annuler',
    moveUp: 'Monter',
    moveDown: 'Descendre',
    missingSkill: 'N’est plus dans la bibliothèque',
    addEmpty:
      'Toutes les compétences de la bibliothèque sont déjà dans ce préréglage de vérification.',
    invalid: 'Saisissez un nom de préréglage de vérification de 1 à 80 caractères.',
    nameExists: 'Un préréglage de vérification porte déjà ce nom.',
    failed: 'Impossible d’enregistrer le préréglage de vérification.',
    forSession: 'Préréglage de vérification',
    none: 'Aucun',
    fixesStep: 'corrections',
    changeFailed: 'Impossible de changer le préréglage de vérification.',
    loadFailed: 'Impossible de charger les préréglages de vérification.',
    applyFailed:
      'Les nouvelles sessions utilisent maintenant ce préréglage de vérification, mais ses compétences n’ont pas été activées. Activez-les depuis Compétences. {detail}',
    places: {
      title: 'Où fonctionne chaque préréglage',
      sessions: 'Vos sessions',
      sessionsLine:
        'Le préréglage de chaque nouvelle session. Un nouveau worktree peut en choisir un autre.',
      allNew: 'Toutes les nouvelles sessions',
      allNewLine: 'Choisir un préréglage active ses compétences dans tous les espaces.',
      gone: 'Le préréglage des nouvelles sessions n’est plus dans Skill Manager. Choisissez-en un autre, ou Aucun.',
      followsAll: '= Tous les espaces',
      followsAllLabel: 'Suit Tous les espaces',
      ready: 'Prêt',
      off: { one: '{skills} est désactivée ici', many: '{skills} sont désactivées ici' },
      missing: {
        one: '{skills} a été supprimée de la bibliothèque',
        many: '{skills} ont été supprimées de la bibliothèque'
      },
      turnOn: 'Activer',
      turnOnIn: 'Activer dans {place}',
      turnOnFailed: 'Impossible d’activer les compétences. {detail}',
      confirmTitle: 'Activer dans Tous les espaces ?',
      confirmBody:
        '{space} suit Tous les espaces. {skills} sera activée dans chaque espace qui partage Tous les espaces.',
      turningOn: 'Activation…',
      orchestrator: 'Orchestrateur',
      orchestratorLine:
        'Il vérifie deux fois : le plan avec un préréglage de plan, puis chaque tâche construite avec un préréglage de code.',
      orchestratorPlan: '① Vérification du plan',
      orchestratorTask: '② Vérification de la tâche',
      loading: 'Lecture des orchestrateurs…',
      noOrchestrators: 'Aucun projet n’a encore d’orchestrateur.'
    },
    usage: {
      title: 'Utilité de chaque compétence',
      period: '90 derniers jours',
      skill: 'Compétence',
      items: 'Éléments de travail',
      remarks: 'Remarques',
      fixed: 'Corrigées',
      none: 'Aucun élément de travail terminé pour l’instant.',
      percent: '{percent} %',
      share: '{percent} % des remarques tranchées ont été corrigées',
      noShare: 'Aucune remarque à corriger',
      loadFailed: 'Impossible de lire l’utilité des compétences ({code}).',
      saveFailed: 'Moly n’a pas pu enregistrer l’utilité des compétences. Réessayez.',
      failed: 'Impossible de charger l’utilité des compétences.'
    }
  },
  skillTools: {
    exists:
      'Cette compétence est déjà dans la bibliothèque. Demandez-la par son nom, sans source git.',
    targetUnavailable: 'Cette destination de compétence n’est pas disponible dans cette session.',
    changed:
      'La compétence ou la destination a changé. Redemandez-la pour examiner la version actuelle.',
    conflict: 'Cette copie attend une décision dans Compétences avant de pouvoir être activée.',
    missing: 'Cette compétence n’est pas disponible.',
    failed:
      'La demande de compétence n’a pas pu aboutir. Examinez-la dans Compétences et réessayez.',
    requestMissing: 'Cette demande de compétence n’attend plus de décision.',
    library: 'Bibliothèque'
  },
  skillAccess: {
    allowedIn:
      'est activée dans {target}. Elle se charge à la prochaine session ; celle-ci continue sans elle.',
    title: 'Accès des agents',
    description:
      'Les agents des sessions Moly peuvent voir et demander des compétences avec les outils de Moly, au lieu d’écrire dans les dossiers de compétences à votre insu.',
    off: 'Désactivé',
    offDescription: 'Les agents ne reçoivent aucun outil de compétences.',
    read: 'Lecture seule',
    readDescription: 'Les agents peuvent lister les compétences et voir où chacune est activée.',
    ask: 'Me demander',
    askDescription:
      'Les agents peuvent aussi demander à ajouter ou activer une compétence. Chaque demande est une carte dans la session, que vous approuvez ou refusez.',
    tools: 'Outils reçus par les agents',
    list: 'Compétences de la bibliothèque, avec source et étiquettes',
    status: 'Où une compétence est activée, et si une copie est modifiée ou obsolète',
    request:
      'Ajouter une compétence depuis git ou la bibliothèque et l’activer ici — vous demande d’abord',
    failed: 'Impossible d’enregistrer l’accès des agents.',
    wants: '{agent} veut ajouter une compétence',
    skill: 'Compétence',
    from: 'Depuis',
    target: 'Activer dans',
    readSkill: 'Lire SKILL.md',
    allow: 'Autoriser',
    deny: 'Refuser',
    denied: 'Refusé. L’agent a reçu un non et continue.',
    failedRequest: 'Impossible de traiter cette demande de compétence.'
  }
}
