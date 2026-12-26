import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const skills: Pick<Translation<'es'>, KeysOf<'skills'>> = {
  skillBackup: {
    title: 'Copia de seguridad',
    description:
      'La biblioteca es una carpeta git normal. Súbela a un repositorio privado tuyo y restáurala en otro Mac.',
    remote: 'Repositorio remoto',
    remoteHint:
      'Escribe la URL SSH o HTTPS de un repositorio privado tuyo. Se usan las credenciales de git que ya tiene el sistema.',
    lastBackup: 'Última copia',
    never: 'Aún sin copias',
    includes: 'Incluye',
    includesDescription:
      'Habilidades, orígenes, etiquetas y preajustes. No incluye dónde está activa cada habilidad: eso pertenece a este Mac.',
    configure: 'Definir remoto',
    changeRemote: 'Cambiar remoto',
    updated: 'Actualizada {name}',
    autoUpdated: '{name} se actualizó automáticamente',
    now: 'Copiar ahora',
    history: 'Historial',
    restoreHint: 'Al restaurar, primero se guarda la biblioteca actual como una versión.',
    restore: 'Restaurar',
    current: 'Actual',
    count: {
      one: '{count} habilidad',
      many: '{count} habilidades'
    },
    enabled: 'Copia de seguridad activada',
    added: {
      one: '{count} habilidad añadida',
      many: '{count} habilidades añadidas'
    },
    tagged: 'Etiqueta {tag} añadida',
    renamedTag: 'Etiqueta {tag} renombrada',
    presetSaved: 'Preajuste {name} guardado',
    presetDeleted: 'Preajuste eliminado',
    presetsReordered: 'Preajustes reordenados',
    flowSaved: 'Preajuste de verificación {name} guardado',
    flowDeleted: 'Preajuste de verificación eliminado',
    removed: {
      one: '{count} habilidad quitada',
      many: '{count} habilidades quitadas'
    },
    edited: 'Editada {name}',
    adopted: '1 habilidad añadida a la biblioteca',
    replaced: '1 copia reemplazada',
    approved: 'Aprobada {name}',
    manual: 'Copia manual',
    beforeRestore: 'Antes de restaurar',
    restored: 'Biblioteca restaurada',
    success: 'Copia de seguridad de la biblioteca guardada.',
    restoreResult: 'Versión restaurada: {time}. La biblioteca anterior se guardó como una versión.',
    restoreKept: 'Las habilidades que quedaron fuera de la copia no cambiaron: {names}.',
    refreshUpdated: {
      one: '{count} copia actualizada',
      many: '{count} copias actualizadas'
    },
    refreshEdited: {
      one: '{count} copia editada conservada',
      many: '{count} copias editadas conservadas'
    },
    refreshFailed: {
      one: 'No se pudo actualizar {count} copia',
      many: 'No se pudieron actualizar {count} copias'
    },
    failed:
      'No se pudo hacer la copia de seguridad de la biblioteca. Revisa tu identidad de git del sistema, el remoto y las credenciales, e inténtalo de nuevo.',
    setupFailed:
      'La copia de seguridad no está configurada: no se pudo llegar al remoto o falló la primera subida. Revisa la URL y tus credenciales de git del sistema, y vuelve a definir el remoto.',
    restoreFailed:
      '{detail}. La restauración no se deshizo del todo; no se pudo restaurar: {paths}',
    pushFailed:
      'La versión se guardó localmente, pero no se pudo subir. Revisa el remoto y tus credenciales de git del sistema, y vuelve a hacer la copia. No se sobrescribió ningún historial remoto.',
    invalidRemote: 'Escribe una URL de repositorio SSH o HTTPS sin credenciales incrustadas.',
    invalidVersion:
      'Esta versión de la biblioteca no está disponible. Vuelve a cargar el historial e inténtalo de nuevo.',
    excluded:
      'Quedaron fuera de la copia porque el nombre de un archivo no es compatible: {names}.',
    unsupportedName:
      'La ruta {path} tiene un nombre que la copia de seguridad de la biblioteca no admite.',
    unsafe:
      'No se pueden copiar ni restaurar carpetas de biblioteca enlazadas, enlaces fuera de una habilidad ni archivos no compatibles.',
    remoteNotBackup:
      'Este remoto tiene un historial ajeno. Usa un repositorio privado vacío o una copia de seguridad de biblioteca existente.',
    existingRepo:
      'Esta carpeta ya contiene un repositorio git que no gestiona la copia de seguridad de la biblioteca.',
    empty: 'Aún no hay versiones de la biblioteca.'
  },
  skillBatch: {
    empty: 'Selecciona al menos una habilidad.',
    removeFailedAt: 'No se pudo actualizar {path}: {detail}',
    restoreFailed:
      '{detail}. La eliminación no se deshizo del todo; no se pudo restaurar: {restored}',
    invalidTag: 'Escribe una etiqueta de 1 a 80 caracteres.',
    foreign:
      'No se puede quitar {path}: esta copia no está gestionada. Déjala como está o añádela antes a la biblioteca.',
    exportUnsafe:
      'No se puede exportar {name}: la carpeta contiene enlaces o archivos no compatibles.',
    exportFailed: 'No se pudieron exportar las habilidades: {detail}',
    exportTooLarge:
      'Estas habilidades son demasiado grandes para un solo archivo zip. Exporta menos a la vez.',
    select: 'Seleccionar',
    selected: '{count} seleccionadas',
    manage: 'Gestionar…',
    tags: 'Etiquetas',
    untagged: 'Sin etiqueta',
    turnOn: 'Activar en…',
    tag: 'Etiquetar',
    addTag: 'Añadir etiqueta',
    add: 'Añadir',
    preset: 'Añadir a preajuste',
    export: 'Exportar zip',
    remove: 'Quitar',
    removeMore: 'y {count} más',
    removeOne: 'Quitar {name}',
    removeTitle: {
      one: '¿Quitar {count} habilidad de la biblioteca?',
      many: '¿Quitar {count} habilidades de la biblioteca?'
    },
    trash: '.molylab-trash',
    removeBody: {
      zero: 'No está activa en ningún sitio. No se elimina nada definitivamente.',
      one: 'Está activa en {count} sitio. Esas copias también van a {trash} y las sesiones nuevas dejan de recibirla. No se elimina nada definitivamente.',
      many: 'Está activa en {count} sitios. Esas copias también van a {trash} y las sesiones nuevas dejan de recibirla. No se elimina nada definitivamente.'
    },
    rename: 'Renombrar',
    delete: 'Eliminar etiqueta',
    name: 'Nombre',
    done: 'Listo',
    cancel: 'Cancelar',
    failed: 'No se pudo completar la acción. Inténtalo de nuevo.',
    exported: 'Zip guardado en {path}',
    newPreset: 'Nuevo preajuste',
    newPresetRow: '+ Nuevo preajuste',
    tagPlaceholder: 'p. ej., frontend',
    presetSelection: {
      one: 'Empieza con {count} habilidad seleccionada.',
      many: 'Empieza con {count} habilidades seleccionadas.'
    },
    turnOnTitle: {
      one: 'Activar {count} habilidad',
      many: 'Activar {count} habilidades'
    },
    tagged: {
      one: '{count} habilidad etiquetada',
      many: '{count} habilidades etiquetadas'
    },
    create: 'Crear',
    on: 'Activar',
    in: 'En',
    close: 'Salir de la selección',
    placed: {
      one: '{count} copia activada',
      many: '{count} copias activadas'
    },
    skipped: '; {count} omitidas (no gestionadas)',
    removeFailed: 'No se pudo quitar {name} en {path}: {detail}'
  },
  ownSet: {
    folderExists: 'La carpeta de configuración propia ya existe: {path}',
    insideBase: 'No se puede enlazar dentro de una carpeta de configuración base: {path}',
    skippedEntry:
      'Se omitió {path}: un enlace que sale de su habilidad, no lleva a ningún sitio o forma un bucle, una entrada bloqueada, o algo que no es archivo ni carpeta',
    droppedSettings: 'Quedaron fuera del settings.json copiado: {keys}',
    settingsInvalid: 'No se pudo copiar {path}: no es un objeto JSON'
  },
  skills: {
    activity: 'Actividad',
    agentConfig: 'Configuración del agente',
    activityDescription:
      'Cada alta, actualización, activación, desactivación y eliminación, hecha por ti o por una sesión de agente.',
    activityEmpty: 'Aún no hay actividad de habilidades.',
    activityInvalid: 'El registro de actividad de habilidades no es un archivo normal.',
    activityReadFailed:
      'No se pudo leer el registro de actividad de habilidades. Revisa el archivo e inténtalo de nuevo.',
    activityWriteFailed:
      'La habilidad cambió, pero no se pudo registrar su actividad. Revisa el registro de actividad e inténtalo de nuevo.',
    activityAdded: 'Añadida a la biblioteca',
    activityUpdated: 'Actualizada',
    activityAutoUpdated: 'Actualizada automáticamente',
    activityOn: 'Activada',
    activityOff: 'Desactivada',
    activityPlaced: '{action} en {place} · {agent}',
    activityRemoved: 'Quitada',
    activityMoved: 'Movida a ~/.agents/skills',
    activityUser: 'Tú',
    activityMoly: 'Moly',
    activityTime: 'Hora',
    activitySkill: 'Habilidad',
    activityChange: 'Cambio',
    activityWho: 'Quién',
    updates: 'Actualizaciones',
    close: 'Cerrar',
    retry: 'Reintentar',
    updatesIntro:
      'Los orígenes git y de carpeta se comprueban al iniciar y cada 24 horas. Actualizar renueva a la vez la biblioteca y todas las copias sin editar.',
    checkNow: 'Comprobar ahora',
    checkForUpdates: 'Buscar actualizaciones',
    todayTime: 'Hoy {time}',
    tomorrowTime: 'Mañana {time}',
    versionChange: '{from} → {to}',
    manualUpdated: 'Se actualizó {name}; copias renovadas: {copies}',
    refreshedCopies: {
      one: '{count} copia',
      many: '{count} copias'
    },
    editedDecision: {
      one: ', {count} copia editada necesita una decisión',
      many: ', {count} copias editadas necesitan una decisión'
    },
    autoUpdated: {
      one: '{count} habilidad actualizada automáticamente',
      many: '{count} habilidades actualizadas automáticamente'
    },
    checking: 'Comprobando…',
    afterCheck: 'Tras cada comprobación',
    modeOff: 'Solo cuando lo pida',
    modeNotify: 'Avisarme',
    modeAuto: 'Actualizar automáticamente',
    checksOff: 'Solo comprueba cuando pulsas Comprobar ahora',
    checksDaily: 'Comprueba al iniciar y cada 24 h mientras Moly está abierta',
    lastCheck: 'última: {time}',
    nextCheck: 'próxima: {time}',
    autoWarning:
      'Las versiones nuevas cambian lo que se indica a los agentes. Las copias editadas nunca se tocan.',
    notChecked: 'Aún sin comprobar. Pulsa Comprobar ahora.',
    upToDate: 'Todo está al día.',
    upstream: 'Versiones nuevas en el origen',
    folderChanged: 'Cambiadas en su carpeta de origen',
    folderChangedHint: 'La editaste en su propia carpeta después de añadirla',
    changes: 'Cambios',
    update: 'Actualizar',
    reimport: 'Volver a importar',
    updateDiff: '{name} · cambios en SKILL.md',
    noMarkdownChanges: 'SKILL.md no cambió. Cambiaron otros archivos en el origen.',
    editedCopies: 'Copias editadas que necesitan una decisión',
    editedCopiesHint: 'Las actualizaciones se saltan las copias que alguien cambió a mano.',
    outdatedCopies: 'Copias desactualizadas',
    placementMissing:
      'La copia gestionada en {path} no está disponible. Restaura su proyecto o carpeta y pulsa Reintentar.',
    adoptRunDropFailed: 'No se pudo terminar el escaneo de Añadir todas',
    stagingCleanupFailed: 'No se pudieron limpiar las copias de habilidades interrumpidas',
    legacyMoveFailed: 'No se pudieron mover las copias de habilidades de Codex a ~/.agents/skills',
    updatesFailed:
      'No se pudieron completar las actualizaciones de habilidades. Vuelve a comprobar.',
    updateSourceMissing: 'Falta la carpeta de origen {path}. Restáurala y vuelve a comprobar.',
    updateSkipped:
      'El origen contiene enlaces o archivos que no se pueden copiar de forma segura: {paths}. Corrige el origen y vuelve a comprobar.',
    updateAction: '{action} · {name}',
    updatePlacementAction: '{action} · {name} · {scope} · {vendor}',
    updateRollback:
      'La actualización no pudo restaurar la biblioteca. Su copia anterior se conserva en {path}: {reason}',
    updateStageUnknown:
      'No se puede identificar la habilidad de la actualización interrumpida en {path}. Sus archivos se conservaron.',
    updateNameChanged: 'La habilidad de origen tiene otro nombre. Añádela como habilidad nueva.',
    updateSourceChanged:
      'El origen cambió desde la comprobación. Vuelve a comprobar antes de actualizar.',
    adopt: 'Añadir a la biblioteca',
    adoptUnavailable:
      'Esta habilidad ya no se puede añadir a la biblioteca. Actualiza la pantalla de habilidades y elige una carpeta de habilidad normal.',
    adoptChanged:
      'La habilidad en {path} cambió mientras se añadía a la biblioteca. Se dejó como estaba.',
    adoptFailed: 'No se pudo añadir esta habilidad a la biblioteca.',
    adoptBroken: 'Esta habilidad no se puede añadir: su SKILL.md no tiene un front matter válido.',
    adopted: {
      zero: '{name} ya está en la biblioteca',
      one: '{name} ya está en la biblioteca y {count} copia se gestiona aquí',
      many: '{name} ya está en la biblioteca; se gestionan {count} copias'
    },
    sameSkillPlaces: 'La misma habilidad está en {count} sitios',
    adoptDifferent: 'Mismo nombre con otro contenido, se dejaron como estaban: {paths}',
    adoptIssues: 'No se pudieron gestionar estas copias: {paths}',
    adoptAll: 'Añadir todas a la biblioteca',
    adoptAllTitle: {
      one: '¿Añadir {count} habilidad a la biblioteca?',
      many: '¿Añadir {count} habilidades a la biblioteca?'
    },
    adoptAllBody:
      'Cada habilidad se copia en la biblioteca y su carpeta original pasa a ser una copia gestionada. La misma habilidad con el mismo contenido en otro sitio también pasa a ser una copia.',
    adoptAllSkipping: 'No añadidas:',
    adoptAllConfirm: 'Añadir {count}',
    adoptAllProgress: 'Añadiendo {done} de {total}',
    adoptAllStopping: 'Deteniendo tras la habilidad actual',
    adoptAllResultAdded: {
      one: '{count} habilidad añadida',
      many: '{count} habilidades añadidas'
    },
    adoptAllResultSkipped: 'Omitidas',
    adoptAllResultFailed: 'Fallidas',
    adoptAllCancelled: {
      one: 'Detenido: {count} habilidad sin añadir',
      many: 'Detenido: {count} habilidades sin añadir'
    },
    adoptSkipLink: {
      one: '{count} enlace a una carpeta de otro sitio',
      many: '{count} enlaces a carpetas de otro sitio'
    },
    adoptSkipSuite: {
      one: '{count} suite que se actualiza sola',
      many: '{count} suites que se actualizan solas'
    },
    adoptSkipSynced: {
      one: '{count} habilidad sincronizada',
      many: '{count} habilidades sincronizadas'
    },
    adoptSkipUnreadable: {
      one: '{count} habilidad con un SKILL.md ilegible',
      many: '{count} habilidades con un SKILL.md ilegible'
    },
    adoptSkipLarge: {
      one: '{count} carpeta de más de {mb} MB',
      many: '{count} carpetas de más de {mb} MB'
    },
    adoptSkipInLibrary: {
      one: '{count} ya en la biblioteca',
      many: '{count} ya en la biblioteca'
    },
    adoptSkipConflict: {
      one: '{count} nombre con otro contenido; añade una a mano',
      many: '{count} nombres con otro contenido; añade una a mano'
    },
    newSkill: 'Nueva habilidad encontrada: {name}',
    newSkills: {
      one: '{count} habilidad nueva encontrada',
      many: '{count} habilidades nuevas encontradas'
    },
    seeThem: 'Verlas',
    addToMoly: 'Añadir a Moly',
    addAllToMoly: 'Añadir todas',
    later: 'Más tarde',
    sameSkill: {
      one: 'misma habilidad en {count} sitio más',
      many: 'misma habilidad en {count} sitios más'
    },
    details: 'Detalles de la habilidad',
    detailsFor: 'Detalles de {name}',
    closeDetails: 'Cerrar detalles de la habilidad',
    content: 'Contenido',
    use: 'Uso',
    whereOn: 'Activa en',
    turnOffIn: 'Desactivar {name} en {place}',
    removeFromLibrary: 'Quitar de la biblioteca',
    perAgent: 'Por agente',
    files: 'Archivos',
    source: 'Origen',
    version: 'Versión',
    added: 'Añadida',
    tags: 'Etiquetas',
    openEditor: 'Abrir carpeta en el editor',
    editorFailed:
      'No se pudo abrir la carpeta de la habilidad en Visual Studio Code. Comprueba que esté instalado e inténtalo de nuevo.',
    turnOn: 'Activar',
    on: 'Activa',
    turnOff: 'Desactivar',
    review: 'Revisar',
    replaceForeign: 'Reemplazar',
    actionLabel: '{action} · {scope} · {vendor}',
    foreignTitle: '¿Reemplazar la copia no gestionada de {name} en {scope} · {vendor}?',
    foreignBody:
      'Moly no gestiona esta carpeta. Al reemplazarla, la carpeta existente va a la papelera y aquí se pone la versión de la biblioteca.',
    cancel: 'Cancelar',
    unavailable: 'No disponible',
    perAgentNote:
      'Normalmente una habilidad está activa para todos los agentes. Desactívala aquí para dejarla en un solo agente.',
    petBase: 'Moly (mascota) usa Todos los espacios, así que sigue la fila Todos los espacios.',
    add: 'Añadir habilidad',
    sourcePlaceholder: 'Pega un enlace o suelta aquí una carpeta o un zip',
    sourceUnknown: 'Enlace de GitHub, o carpeta o archivo comprimido en este Mac',
    sourceGit: 'Repositorio git',
    sourceFolder: 'Carpeta en este Mac',
    sourceZip: 'Archivo comprimido',
    choose: 'Elegir…',
    chooseFolder: 'Carpeta…',
    chooseZip: 'Archivo comprimido…',
    chooseSource: 'Elige una carpeta o un archivo comprimido',
    find: 'Buscar habilidades',
    finding: 'Descargando… buscando carpetas con SKILL.md',
    found: {
      one: '{count} habilidad encontrada',
      many: '{count} habilidades encontradas'
    },
    alreadyInLibrary: 'Ya en la biblioteca',
    turnOnIn: 'Activar en',
    turnOnNote: 'Para todos los agentes de ahí.',
    nowhere: 'Aún en ningún sitio',
    addCount: {
      one: 'Añadir {count} habilidad',
      many: 'Añadir {count} habilidades'
    },
    adding: 'Añadiendo habilidades…',
    importFailed: 'No se pudieron añadir habilidades desde {source}: {reason}',
    importRollback: 'La importación falló y la limpieza no pudo terminar: {reason}',
    importUnknown: 'No se pudo leer el origen.',
    importEmpty: 'No se encontraron carpetas con SKILL.md.',
    importDuplicate:
      'La habilidad “{name}” ya está en la biblioteca o aparece más de una vez en este origen.',
    importSelection: 'Elige al menos una habilidad disponible.',
    importConflict: 'No se puede activar {name} en {path}: ya hay una habilidad ahí.',
    gitUrlInvalid:
      'Usa una URL git https o ssh con una ruta de carpeta válida y sin contraseña incrustada.',
    gitTreeRefMissing: 'La rama o etiqueta del enlace no está en este repositorio: {ref}.',
    gitHostKey:
      'El host SSH no está en tus hosts conocidos. Conéctate a él una vez con ssh o git en una terminal e inténtalo de nuevo.',
    gitAuth: 'Git no pudo acceder a este repositorio. Revisa tu acceso.',
    gitFailed: 'Git no pudo descargar este repositorio. Revisa la URL y los permisos de acceso.',
    gitTimeout: 'Git no terminó en 60 segundos.',
    zipInvalid: 'El archivo comprimido está dañado o usa un formato ZIP no compatible.',
    zipTooLarge: 'El archivo comprimido supera el límite total de 50 MB.',
    zipUnsafe:
      'La entrada {path} del archivo comprimido sale de su carpeta o tiene una ruta insegura.',
    zipLink:
      'La entrada {path} del archivo comprimido es un enlace o un archivo especial; solo se permiten archivos y carpetas.',
    library: 'Biblioteca',
    overview: 'Resumen',
    where: 'Dónde',
    sidebar: 'Barra lateral de habilidades',
    tidyUp: 'Ordenar',
    followsAll: '= Todos los espacios',
    ownSkills: '+ propias',
    placeCost: {
      one: 'Una sesión nueva aquí empieza con {count} habilidad, unos {tokens} tokens',
      many: 'Una sesión nueva aquí empieza con {count} habilidades, unos {tokens} tokens'
    },
    packsIn: 'Paquetes en {place}',
    addedIn: 'Añadidas en {place}',
    packUse: '{used} de {count} usadas en 30 días',
    packUsed: '{used}/{count}',
    pluginPerSpace:
      'Los plugins de Claude se activan y desactivan por espacio. Abre un espacio para cambiar este plugin ahí.',
    placePage: 'Con qué empieza una sesión nueva',
    whoBase: 'Cada espacio sin conjunto propio recibe exactamente esto.',
    whoFollows:
      'Sigue a Todos los espacios. Si cambias un paquete aquí, este espacio pasa a tener su conjunto propio, a partir de una copia.',
    whoSpace: 'Solo lo reciben las sesiones de este espacio.',
    whoProject:
      'Proyecto en {space}. Sus sesiones reciben todo lo de {space} más lo que se añada aquí.',
    placeLede: 'Una sesión nueva aquí empieza con {skills}, unos {tokens}.',
    layersLede: '{fromSpace} de {space} y {added} añadidas aquí.',
    layerSpace: 'de {space}',
    layerAdded: 'añadidas en este proyecto',
    layerWritten: 'escritas para este proyecto',
    layerPart: {
      space: '{name} · del espacio',
      added: '{name} · añadido aquí'
    },
    comesFrom: 'Viene de {space}',
    packAdded: '+{count}',
    tooBigTitle: '{name} es demasiado grande para un repositorio',
    tooBigBody:
      '{name} ocupa {size}. Las habilidades añadidas a un proyecto se copian en su repositorio y van en un commit. Mejor actívalo para {space} o elige habilidades sueltas de él.',
    tooBigSkillBody:
      '{name} ocupa {size}. Las habilidades añadidas a un proyecto se copian en su repositorio y van en un commit. Mejor actívala para {space}.',
    pickSingles: 'Elegir habilidades sueltas',
    turnOnInSpace: 'Activar en {space}',
    writtenTitle: 'Escritas para este proyecto',
    writtenWhere: 'En el repositorio: {claude} y {codex}, en commits junto con el código',
    writtenNone:
      'Aún no hay habilidades escritas para este proyecto. Un agente también puede escribir una: una carpeta con SKILL.md en el repositorio.',
    writtenFailed: 'No se pudieron leer las habilidades escritas para este proyecto.',
    onBranch: 'en la rama {branch}',
    onBranchTitle: 'Solo en la rama del worktree hasta que se fusione',
    byYou: 'Tú',
    byTask: '{agent} · worktree “{task}”',
    byAgent: 'Un agente',
    openSkillFile: 'Abrir {name}',
    newProjectSkill: 'Nueva habilidad para este proyecto',
    newSkillTitle: 'Nueva habilidad para {project}',
    newSkillName: 'Nombre',
    newSkillWhen: '¿Cuándo deben usarla los agentes?',
    newSkillCreates:
      'Moly crea {path} y lo mismo para Codex en el repositorio, y lo abre en tu editor.',
    newSkillCommitted: 'Va en un commit con el código, así que tu equipo también la recibe.',
    createAndOpen: 'Crear y abrir',
    createSkillFailed: 'No se pudo crear la habilidad. Inténtalo de nuevo.',
    placeSkills: {
      one: '{count} habilidad',
      many: '{count} habilidades'
    },
    placeTokens: '{tokens} tokens',
    budget: 'Costo en tokens por paquete',
    budgetPart: '{name} · {tokens} tokens',
    otherSkills: 'Otras habilidades',
    share: '{share}%',
    views: 'Vistas',
    viewPacks: 'Paquetes',
    viewTiles: 'Mosaico',
    viewMap: 'Mapa',
    mapHint:
      'Cada bloque es un paquete: su tamaño son los tokens por sesión y su color, el uso. Haz clic en uno para elegir sus habilidades; marca paquetes en la barra lateral.',
    blockUse: '{used}/{count} usadas · {tokens} tok',
    tileUsed: '{used}/{count} usadas',
    tileTokens: '{tokens} tok',
    backToMap: 'Volver al mapa',
    panelMeta: {
      one: '{kind} · {count} habilidad',
      many: '{kind} · {count} habilidades'
    },
    packKind: {
      plugin: 'Plugin de Claude',
      skillssh: 'skills.sh',
      suite: 'Suite git · se actualiza sola',
      synced: 'Sincronizado por Claude',
      family: 'Agrupado por nombre',
      single: 'Habilidades sueltas'
    },
    calls: '{count}×',
    unused: 'sin usar',
    pluginSkill:
      'Viene con el plugin {pack}; marca el paquete en la barra lateral para activarla o desactivarla.',
    fromSpace: 'Viene del espacio de este proyecto; desactívala en el espacio.',
    fixedWord: {
      plugin: 'plugin',
      space: 'espacio',
      unmanaged: 'no gestionada'
    },
    onIn: 'Se activó {name} en {place}',
    offIn: 'Se desactivó {name} en {place}',
    pluginsFailed: 'No se pudo leer qué plugins de Claude están activos.',
    tidyIntro: {
      one: 'Moly ordenó {count} paquete según lo que los agentes usaron de verdad en los últimos 30 días. Cada tarjeta trae una decisión sugerida; todo cambio se puede deshacer, y un paquete que elimines va a la Papelera.',
      many: 'Moly ordenó tus {count} paquetes según lo que los agentes usaron de verdad en los últimos 30 días. Cada tarjeta trae una decisión sugerida; todo cambio se puede deshacer, y un paquete que elimines va a la Papelera.'
    },
    tidyLearning:
      'Aún no hay historial suficiente. Moly sugiere cambios tras 7 días de uso de habilidades.',
    tidyPlace: 'Lugar que ordenar',
    tidyDecided: '{decided}/{count} decididos',
    tidyTokensNow: '{tokens} tokens por sesión ahora',
    tidyLane: {
      keep: 'Conservar',
      trim: 'Recortar',
      off: 'Desactivar'
    },
    tidyLaneHint: {
      keep: 'Se usa a menudo. Nada que hacer.',
      trim: 'Algunas habilidades se usan; la mayoría, no.',
      off: 'Sin uso en 30 días.'
    },
    tidyCardMeta: {
      one: '{kind} · {count} habilidad · {size}',
      many: '{kind} · {count} habilidades · {size}'
    },
    tidyWhyOff: 'Nada usado en 30 días.',
    tidyWhyTrim: '{unused} de {count} habilidades nunca usadas.',
    tidyWhyKeep: '{used} de {count} usadas.',
    tidyUnknown: 'Uso desconocido: aún no se cuentan las ejecuciones de {agents}',
    tidyNew: 'Nuevo',
    tidyCost: '{tokens} tokens en cada sesión.',
    tidyCostUnused: '{tokens} tokens en cada sesión; {unused} de ellos sin usar.',
    tidyOldVersions: '{size} son versiones antiguas',
    tidyFree: 'Liberarlas',
    tidyFreed: 'Versiones antiguas de {pack} movidas a la Papelera · {size} liberados',
    tidyFreedNone: 'No quedaban versiones antiguas de {pack} por liberar.',
    tidyFreeFailed: 'No se pudieron mover las versiones antiguas a la Papelera.',
    deletePack: 'Eliminar…',
    deleteTitle: '¿Eliminar {pack} de todas partes?',
    deleteHow: {
      plugin: 'Desinstala el plugin de Claude {pack} y quita sus versiones en caché.',
      skillssh:
        'Quita sus habilidades de ~/.agents/skills, sus enlaces en ~/.claude/skills y su entrada en el archivo de bloqueo de skills.sh.',
      suite: 'Quita la suite y las carpetas que enlazan a ella.',
      family: 'Quita estas carpetas de habilidades de todos los sitios donde están.',
      single: 'Quita estas carpetas de habilidades de todos los sitios donde están.'
    },
    deleteEffect: {
      one: 'Ningún espacio ni proyecto volverá a recibir la habilidad de este paquete ({count}). Los archivos van a la Papelera de macOS, así que aún puedes devolverlos desde ahí.',
      many: 'Ningún espacio ni proyecto volverá a recibir sus {count} habilidades. Los archivos van a la Papelera de macOS, así que aún puedes devolverlos desde ahí.'
    },
    deleteFolders: {
      one: '{dir} · {count} carpeta',
      many: '{dir} · {count} carpetas'
    },
    deleteLinks: {
      one: '{dir} · {count} enlace',
      many: '{dir} · {count} enlaces'
    },
    deleteNoSpace: '≈ 0 KB',
    deleteRepository: '{project} — en el repositorio',
    deleteCommit: 'requiere commit',
    deleteUsed: {
      one: '{count} de sus habilidades se usó en los últimos 30 días: {names}.',
      many: '{count} de sus habilidades se usaron en los últimos 30 días: {names}.'
    },
    deleteChecking: 'Comprobando qué se elimina…',
    deleteDo: 'Eliminar · {size} a la Papelera',
    deletePlanFailed: 'No se pudo comprobar qué quitaría Eliminar.',
    deleteFailed: 'No se pudo mover el paquete a la Papelera.',
    deleteSyncedNote: 'Claude lo sincroniza; solo se puede desactivar',
    inTrash: '{pack} está en la Papelera · {size} liberados',
    putBack: 'Devolver',
    putBackFailed: 'No se pudo devolver el paquete.',
    deleteSynced:
      'Claude sincroniza este paquete y lo vuelve a traer, así que solo se puede desactivar.',
    deleteOutside: '{path} no está en una carpeta de habilidades, así que Moly no lo elimina.',
    deleteNothing: 'No queda nada de este paquete por eliminar.',
    putBackSkipped:
      'Devuelto, salvo lo que pertenecía a {projects}: esa carpeta ya no existe, así que se omitieron esos enlaces, copias y ajustes.',
    putBackGone: 'No queda nada por devolver.',
    putBackTaken:
      'Hay algo nuevo en {path}, así que no se pudo devolver el paquete. Muévelo a otro sitio e inténtalo de nuevo.',
    putBackFileChanged:
      '{path} ya no tiene la sección donde estaba la entrada de este paquete, así que no se pudo devolver.',
    putBackNoTrash:
      'Falta la carpeta de la Papelera {path}, así que no se pudo devolver el paquete.',
    putBackEmptied: '{path} ya no está en la Papelera, así que no se pudo devolver el paquete.',
    trashOtherDisk:
      '{path} está en otro disco, así que Moly no puede moverlo a la Papelera ni devolverlo.',
    heldOtherDisk:
      'No se pudo mover {path} a la carpeta de espera de Moly en su disco, así que Moly no puede borrarlo ni devolverlo.',
    heldNoFolder:
      'Moly no pudo crear su carpeta de espera {folder}, así que no puede borrar {path} ni devolverlo.',
    deleteStuck:
      'La eliminación se detuvo: {error} Moly no pudo devolver todo: {rollback} Lo que no volvió está en la Papelera.',
    tidyFreeInUse:
      'Una sesión de Claude iniciada antes de actualizar {pack} aún puede usar sus versiones antiguas. Ciérrala y luego libéralas.',
    tidyAlsoIn: {
      one: '{count} nombre de habilidad también en otro paquete',
      many: '{count} nombres de habilidad también en otro paquete'
    },
    tidyKeepAll: 'Conservar todas',
    tidyKeepUsed: {
      one: 'Conservar {count} usada',
      many: 'Conservar las {count} usadas'
    },
    tidyTurnOff: 'Desactivar',
    tidyTurnOffEverywhere: 'Desactivar en todas partes',
    tidyOnInNoSpace:
      'Ningún espacio tiene {name} activado. Elimínalo para que los espacios nuevos no lo reciban.',
    tidyKept: 'Conservado',
    tidyKeptUsed: {
      one: '{count} usada conservada',
      many: '{count} usadas conservadas'
    },
    tidyKeptHint: 'Cada paquete vuelve al tablero a los 30 días, o antes si gana una habilidad.',
    tidyKeptReadFailed: 'No se pudo leer qué paquetes conservaste: {error}',
    tidyKeepFailed:
      'No se pudo guardar «Conservar todas», así que el paquete sigue en el tablero: {error}',
    tidyUnkeepFailed: 'No se pudo devolver el paquete al tablero: {error}',
    tidyOffIn: 'Desactivado en {place}',
    tidyLeftOn: {
      one: '{count} sigue activa: editada o no colocada por Moly',
      many: '{count} siguen activas: editadas o no colocadas por Moly'
    },
    tidyOffInSpaces: {
      one: 'Desactivado en {count} espacio',
      many: 'Desactivado en {count} espacios'
    },
    tidySpacesStillOn: {
      one: 'sigue activo en {count} espacio',
      many: 'sigue activo en {count} espacios'
    },
    tidyPlaceFailed: 'No se pudo cambiar {place}: {error}',
    tidyNothingChanged:
      'Nada cambió en {pack}: sus copias se editaron o no las colocó Moly, así que siguen activas.',
    tidyUndo: 'Deshacer',
    tidyOff: 'Desactivar {pack}',
    tidyOffWhy: {
      one: 'Su habilidad ({count}) no se usó en 30 días.',
      many: 'Ninguna de sus {count} habilidades se usó en 30 días.'
    },
    tidyTrim: 'Conservar solo las habilidades usadas de {pack}',
    tidyTrimWhy: '{used} de {count} usadas en 30 días.',
    tidyClash: '{name} está en {packs}',
    tidyClashWhy:
      'El agente elige cualquiera de las copias. Conserva una para que la misma petición siga las mismas instrucciones.',
    tidySameTitle: 'El mismo nombre dos veces',
    tidySameIntro:
      'Dos paquetes traen una habilidad con el mismo nombre. El agente elige cualquiera de las copias cada vez, y el historial no dice cuál se ejecutó. Conserva una; la otra se desactiva en su paquete, no se elimina.',
    tidySameCalls: {
      one: '{count}× en 30 días — el historial no dice qué copia se ejecutó',
      many: '{count}× en 30 días — el historial no dice qué copia se ejecutó'
    },
    tidySameUnused: 'Sin uso en 30 días',
    tidyKeepThis: 'Conservar esta',
    tidyKeepBoth: 'Conservar ambas',
    tidyKeepingBoth: 'Se conservan ambas',
    tidyCopyOff: 'Desactivada',
    tidyRenameOne: 'Renombrar una…',
    tidyRenamed: 'Copia de {pack} renombrada a {name}; ambas siguen activas',
    tidySameName:
      'Ambas copias se llaman {name}, así que Moly no puede desactivar solo una. Mejor renombra una.',
    renameTitle: 'Renombrar una copia de',
    renameBody:
      'Ambas copias siguen activas, con nombres distintos, para que el agente pueda distinguirlas. Moly renombra la carpeta y el nombre dentro de su SKILL.md.',
    renameCan: 'Su copia se puede renombrar',
    renameWhy: {
      plugin: 'Las habilidades de plugins conservan los nombres de su plugin',
      synced: 'Claude conserva los nombres sincronizados',
      suite: 'La suite se actualiza sola y recuperaría el nombre',
      library: 'La copia propia de Moly de la biblioteca conserva su nombre'
    },
    renameNew: 'Nombre nuevo',
    renameDo: 'Renombrar',
    renameSkillsSh:
      'Una actualización de skills.sh puede recuperar el nombre antiguo; si pasa, Moly volverá a marcarlo.',
    renameNotAllowed:
      'Moly solo renombra habilidades instaladas a mano o con skills.sh; los nombres de plugins, sincronizados y de suites se mantienen.',
    renameLibraryCopy:
      'Aquí {name} es la copia propia de Moly de la biblioteca. Mejor renombra la otra copia.',
    renameTaken: 'Ya hay ahí una carpeta de habilidad llamada {name}.',
    renameLinksClash:
      'La copia y sus enlaces no cabrían todos bajo el nombre {name}, así que no se renombró nada. Quita primero el enlace sobrante.',
    renameNotWritable:
      'No se pudo escribir en {folder}. Haz que la carpeta admita escritura e inténtalo de nuevo.',
    renameFailed: 'No se pudo renombrar esta habilidad.',
    pluginUnknown: 'El plugin de Claude {id} no está instalado.',
    overviewTitle: 'Resumen de habilidades',
    overviewLedeBase:
      'Cada sesión nueva sigue leyendo todo lo activo en Todos los espacios ({skills}): unos {tokens} tokens antes del primer mensaje.',
    overviewNoSkills: 'Aún no hay habilidades instaladas.',
    overviewLedeUse:
      'Los agentes usaron {used} de {total} habilidades instaladas en los últimos 30 días.',
    overviewLearning:
      'Aún aprendiendo: Moly tiene menos de 7 días de uso de habilidades, así que muestra lo que tiene y aún no sugiere nada.',
    overviewCounted: 'Las ejecuciones se cuentan solo a partir del historial de Claude.',
    overviewDays: 'Llamadas a habilidades por día',
    overviewDaysHint: 'últimos 30 días · del historial de Claude en este Mac',
    overviewBar: {
      one: '{day}: {count} llamada',
      many: '{day}: {count} llamadas'
    },
    overviewToday: 'hoy',
    overviewSuggests: 'Moly sugiere',
    overviewSaved: '−{tokens}',
    overviewOpenTidy: 'Abrir Ordenar',
    overviewNothingToTidy: 'Nada que ordenar.',
    overviewMostUsed: 'Más usadas',
    overviewMostUsedHint: '30 días',
    overviewNoCalls: 'Aún no hay llamadas a habilidades.',
    overviewFading: 'En desuso',
    overviewFadingHint: 'usadas, pero no en la última semana',
    overviewNothingFading: 'Nada en desuso.',
    daysAgo: {
      one: 'hace {count} día',
      many: 'hace {count} días'
    },
    overviewNever: 'Nunca usadas',
    overviewNeverHint: {
      one: '{count} habilidad en {packs}',
      many: '{count} habilidades en {packs}'
    },
    overviewNeverPacks: {
      one: '{count} paquete',
      many: '{count} paquetes'
    },
    overviewNothingNever: 'Todos los paquetes se han usado.',
    overviewPlaces: 'Cada lugar, por sesión',
    overviewPlacesHint: 'habilidades y tokens con los que empieza una sesión nueva',
    libraryIntro:
      'Cada habilidad que gestiona Moly vive aquí una sola vez, en ~/molylab/skills. Actívala por espacio o proyecto.',
    nextSession:
      'Los cambios llegan a las sesiones iniciadas después. Las sesiones en curso mantienen lo que tenían al empezar.',
    search: 'Buscar habilidades',
    all: 'Todas',
    inUse: 'En uso',
    notInUse: 'Sin uso',
    libraryUsed: '{calls}× en 30 días · último uso hace {age}',
    libraryUnused: 'Sin uso en 30 días',
    libraryUsePending: 'Uso aún sin contar',
    libraryUnusedPending:
      'El uso aún no se ha contado, así que no se muestra ninguna habilidad sin uso.',
    libraryFilter: 'Filtrar habilidades',
    notUsed30: 'Sin uso en 30 días',
    librarySort: 'Ordenar habilidades',
    librarySortBy: {
      mostUsed: 'Más usadas',
      leastRecentlyUsed: 'Usadas hace más tiempo',
      name: 'Nombre',
      recentlyAdded: 'Añadidas recientemente'
    },
    noMatch: 'Ninguna habilidad coincide.',
    empty: 'Aún no hay habilidades en la biblioteca.',
    loading: 'Cargando habilidades…',
    loadFailed: 'No se pudieron cargar las habilidades. Inténtalo de nuevo.',
    updating: 'Actualizando…',
    updatingHint: 'se muestra lo que Moly vio la última vez',
    readingHistory: 'Leyendo el historial…',
    readingHistoryHint: 'el uso de habilidades se cuenta a partir del historial de Claude',
    historyFailed: 'No se pudo leer el historial de Claude.',
    detailFailed: 'No se pudo cargar esta habilidad. Inténtalo de nuevo.',
    filesFailed: 'No se pudo listar los archivos de esta habilidad. Inténtalo de nuevo.',
    markerMissing: 'No hay SKILL.md en {path}, o es un enlace en lugar de un archivo.',
    filesTruncated:
      'Aquí no se muestran todos los archivos. Abre la carpeta en el editor para verlos todos.',
    changeFailed: 'No se pudo cambiar esta habilidad. Inténtalo de nuevo.',
    shared: 'Configuración compartida',
    sharedIntro: '{name} sigue a Todos los espacios.',
    sharedBody:
      'Claude y Codex reciben todas las habilidades activadas en Todos los espacios. Para darles un conjunto aparte, cambia este espacio a su propia configuración en Ajustes del espacio. Las habilidades de Grok se gestionan aquí y aplican los cambios desde tu próximo mensaje; no hace falta reiniciar.',
    openBase: 'Abrir Todos los espacios',
    spaceSettings: 'Ajustes del espacio…',
    fromLibrary: 'De la biblioteca',
    notInLibrary: 'No está en la biblioteca',
    orphanChanged:
      'La copia de {name} en {path} cambió. Revisa la carpeta antes de quitarla; Moly no la sobrescribirá.',
    state: 'Estado',
    current: 'Al día',
    edited: 'Editada',
    outdated: 'Desactualizada',
    foreign: 'No gestionada por Moly',
    newSkillsSection: 'Habilidades nuevas',
    foreignNote: 'Instaladas de otra forma; Moly nunca las cambia.',
    linkedNote: '{vendor} enlazado a la copia de {target}',
    linkTo: 'Enlazar a',
    linkedFrom: '{vendor} usa esta copia mediante un enlace; primero desactiva {vendor} aquí.',
    suite: {
      one: '{count} habilidad · se actualiza sola',
      many: '{count} habilidades · se actualiza sola'
    },
    synced: 'Sincronizadas por Claude',
    singleSkills: 'Habilidades sueltas',
    syncedNote: 'Claude las mantiene al día con claude.ai; Moly las deja como están.',
    syncedCopies: {
      one: '{count} copia',
      many: '{count} copias'
    },
    grokNextMessage:
      'Claude y Codex aplican los cambios en sesiones nuevas. Grok los aplica desde tu próximo mensaje; no hace falta reiniciar.',
    switchLabel: '{name} · Activa aquí',
    vendorSwitchLabel: '{name} · {vendor}',
    onHere: 'Activa aquí',
    switchTitle: 'Activa para todos los agentes en {place}',
    reaches: 'Una habilidad activada aquí llega a todos los agentes, Claude y Codex, en {place}.',
    reachesBase:
      'Una habilidad activada aquí llega a todos los agentes, Claude y Codex, en cada espacio que usa Todos los espacios.',
    onlyOn: 'Solo {vendor}',
    editNameChanged:
      'No se puede guardar la habilidad “{name}” como versión de la biblioteca con el nombre “{editedName}”. Conserva el nombre “{name}” o añádela como habilidad nueva.',
    editChanged: 'Esta copia cambió. Cierra este diálogo y vuelve a revisarla.',
    editSkipped:
      'No se pudieron guardar estos archivos de forma segura: {paths}. La biblioteca no cambió.',
    diffLinesOmitted: {
      one: '{count} línea omitida.',
      many: '{count} líneas omitidas.'
    },
    diffTooLarge:
      'El archivo {path} es demasiado grande para la vista previa. {size} bytes; resumen: {hash}',
    diffLink: 'Enlace a {path}',
    diffBinary: 'Contenido binario (SHA-256: {hash})',
    saveLibrary: 'Guardar como versión de la biblioteca',
    diffHeading: 'biblioteca → {scope}',
    diffMadeExecutable: 'Ahora es ejecutable',
    diffNotExecutable: 'Ya no es ejecutable',
    replaceRollbackFailed: '{detail}. No se pudo devolver la copia anterior; sigue en {path}',
    replacedEdited: 'Reemplazada. Tu edición está en .molylab-trash',
    diffFailed: 'No se pudo comparar esta copia. Inténtalo de nuevo.',
    saveFailed: 'No se pudo guardar esta copia como versión de la biblioteca.',
    saveResult: {
      one: '{name} se guardó en la biblioteca desde esta copia: {count} copia renovada',
      many: '{name} se guardó en la biblioteca desde esta copia: {count} copias renovadas'
    },
    saveEdited: {
      one: '{count} copia editada necesita una decisión',
      many: '{count} copias editadas necesitan una decisión'
    },
    saveIssues: 'Copias que aún requieren atención: {paths}',
    editedTitle: '{name} se editó en {scope} · {vendor}',
    editedBody:
      'Alguien cambió esta copia después de que Moly la colocara. Las actualizaciones se la saltan hasta que decidas.',
    orphanEditedBody: 'Esta copia editada ya no está en la biblioteca. Muévela a ',
    trashFolder: '.molylab-trash',
    orphanEditedBodyEnd: ' para desactivarla, o conserva la edición.',
    moveToTrash: 'Mover a la papelera',
    keepEdit: 'Conservar la edición',
    replace: 'Reemplazar con la biblioteca',
    skipped: 'Entradas omitidas: {paths}',
    invalidName: 'Nombre de habilidad no válido.',
    formatRefused: '{name} no cumple el formato de SKILL.md: {reasons}',
    projectSkillExists: 'El repositorio ya tiene una carpeta de habilidad {name} en {path}.',
    projectSkillMissing: 'No hay SKILL.md para {name} en {path}.',
    format: {
      nameLength: 'El nombre debe tener de 1 a 64 caracteres; algunos agentes la omiten',
      nameCapitals: 'El nombre tiene mayúsculas; algunos agentes la omiten',
      nameCharacters:
        'El nombre solo puede tener minúsculas, dígitos y guiones; algunos agentes la omiten',
      nameHyphenEdge: 'El nombre empieza o termina con un guion; algunos agentes la omiten',
      nameDoubleHyphen: 'El nombre tiene dos guiones seguidos; algunos agentes la omiten',
      nameFolder: 'El nombre no coincide con el de su carpeta; algunos agentes la omiten',
      descriptionLength:
        'La descripción debe tener de 1 a 1024 caracteres; algunos agentes la omiten',
      compatibilityLength: 'La compatibilidad supera los 500 caracteres; algunos agentes la omiten'
    },
    formatWarning: 'No sigue el formato de SKILL.md',
    sessionCost: 'Cada sesión',
    runCost: 'Al ejecutarse',
    costTokens: '~{count} tokens',
    longHint: 'Larga: divide la referencia en archivos',
    invalidTarget: 'Este destino de habilidad ya no está disponible.',
    libraryMissing: 'La habilidad “{name}” ya no está en la biblioteca.',
    frontmatterAbsent: 'Falta el front matter de {path}',
    frontmatterBroken: 'El front matter de {path} no es YAML válido',
    frontmatterNoField: 'El front matter de {path} no tiene {field}',
    folderLinked: '{path} es un enlace, no una carpeta de habilidad',
    folderNotDirectory: '{path} es un archivo, no una carpeta de habilidad',
    indexInvalid:
      'El índice de habilidades {path} está dañado. Corrígelo o quítalo; Moly no lo sobrescribirá.',
    indexNotFile:
      'El índice de habilidades {path} es un enlace o una carpeta, no un archivo normal. Muévelo o quítalo; Moly no lo sobrescribirá.'
  },
  plugins: {
    title: 'Plugins',
    help: 'Solo sesiones de Claude. Los datos de los plugins se comparten con otros espacios.',
    baseOn: 'Predeterminado (activo)',
    baseOff: 'Predeterminado (inactivo)',
    on: 'Activo',
    off: 'Inactivo',
    missing: 'No instalado — Quitar',
    save: 'Guardar plugins',
    loading: 'Cargando plugins',
    empty: 'No hay plugins instalados',
    scopeTitle: '{name} · Plugins'
  },
  presets: {
    title: 'Preajustes',
    count: '{count}/{total}',
    new: 'Nuevo preajuste',
    name: 'Nombre',
    create: 'Crear',
    save: 'Guardar',
    rename: 'Renombrar',
    delete: 'Eliminar',
    add: 'Añadir habilidades',
    remove: 'Quitar del preajuste',
    applyTo: 'Aplicar a…',
    apply: 'Aplicar',
    off: 'Desactivar todas',
    to: 'A',
    cancel: 'Cancelar',
    intro:
      'Un preajuste activa sus habilidades con un clic. Se copia una sola vez: los cambios posteriores al preajuste no afectan a los espacios donde ya se aplicó.',
    inUse: 'En uso',
    unused: 'Aún no se aplicó en ningún sitio.',
    start: 'Empezar con preajuste',
    none: 'Ninguno',
    startNoteBefore:
      'Cuando un espacio pasa a su propia configuración, Ajustes del espacio ofrece ',
    startNoteAfter: ', para que un espacio nuevo empiece con tus habilidades de siempre.',
    startFailed:
      'El espacio pasó a su propia configuración, pero el preajuste no se aplicó. Aplícalo desde Habilidades. {detail}',
    reorderInvalid: 'La lista de preajustes cambió. Vuelve a cargarla e inténtalo de nuevo.',
    addEmpty: 'Todas las habilidades de la biblioteca ya están en este preajuste.',
    invalid: 'Escribe un nombre de preajuste de 1 a 80 caracteres.',
    nameExists: 'Ya existe un preajuste con este nombre.',
    missingSkill: 'Ya no está en la biblioteca',
    missing: 'Este preajuste ya no existe.',
    failed: 'No se pudo guardar ni aplicar el preajuste.',
    result:
      '{changed} cambiadas · {skipped} omitidas (no gestionadas) · {kept} copias editadas conservadas',
    alreadyOn: 'Ya activa',
    turnsOn: 'Se activa',
    skipped: 'Omitida: no gestionada',
    moveUp: 'Subir',
    moveDown: 'Bajar'
  },
  skillFlows: {
    title: 'Preajustes de verificación',
    intro:
      'Un preajuste de revisión es una lista ordenada de habilidades que revisa el trabajo terminado. Después, el agente corrige o rechaza cada observación. Las sesiones nuevas reciben una copia; los cambios posteriores no afectan a las sesiones que ya tienen una.',
    groups: {
      code: {
        title: 'Preajustes de revisión de código',
        tag: 'revisa código',
        line: 'Cuando un agente termina un trabajo, el preajuste lee el código paso a paso. Después, el agente corrige o rechaza cada observación.',
        new: 'Nuevo preajuste de revisión de código'
      },
      plan: {
        title: 'Preajustes de revisión del plan',
        tag: 'revisa el plan',
        line: 'Antes de que los agentes del orquestador empiecen a construir, el preajuste lee el plan. Después, el planificador lo corrige.',
        new: 'Nuevo preajuste de revisión del plan',
        empty:
          'No se revisa ningún plan hasta que crees un preajuste de revisión del plan y lo elijas como revisión del plan de un orquestador.'
      }
    },
    card: {
      name: 'Nombre del preajuste',
      noSteps: 'Aún no hay pasos. Añade una habilidad de la biblioteca.',
      addStep: 'Añadir paso',
      removeStep: 'Quitar paso',
      fixes: { code: 'El agente corrige el código', plan: 'El planificador corrige el plan' },
      fixesNote: 'Siempre al final: cada observación se corrige o se rechaza, con un motivo',
      usedIn: 'Se usa en: {places}',
      notUsed: 'Aún no se usa',
      newSessions: 'Sesiones nuevas',
      orchestrator: { plan: 'Orquestador de {name} ①', code: 'Orquestador de {name} ②' },
      delete: 'Eliminar {name}',
      deleteTitle: '¿Eliminar {name}?',
      deleteUsed: 'Se usa en: {places}. Esos lugares pasarán a Ninguno.',
      deleteUnused: 'Aún no se usa en ningún sitio.',
      deleting: 'Eliminando…'
    },
    sidebar: { code: 'Revisión de código', plan: 'Revisión del plan' },
    add: 'Añadir habilidad',
    remove: 'Quitar del preajuste de verificación',
    cancel: 'Cancelar',
    moveUp: 'Subir',
    moveDown: 'Bajar',
    missingSkill: 'Ya no está en la biblioteca',
    addEmpty: 'Todas las habilidades de la biblioteca ya están en este preajuste de verificación.',
    invalid: 'Escribe un nombre de preajuste de verificación de 1 a 80 caracteres.',
    nameExists: 'Ya existe un preajuste de verificación con este nombre.',
    failed: 'No se pudo guardar el preajuste de verificación.',
    forSession: 'Preajuste de verificación',
    none: 'Ninguno',
    fixesStep: 'correcciones',
    changeFailed: 'No se pudo cambiar el preajuste de verificación.',
    loadFailed: 'No se pudieron cargar los preajustes de verificación.',
    applyFailed:
      'Las sesiones nuevas ya usan este preajuste de verificación, pero sus habilidades no se activaron. Actívalas desde Habilidades. {detail}',
    places: {
      title: 'Dónde funciona cada preajuste',
      sessions: 'Tus sesiones',
      sessionsLine:
        'El preajuste con el que empieza cada sesión nueva. Un worktree nuevo puede elegir otro.',
      allNew: 'Todas las sesiones nuevas',
      allNewLine: 'Elegir un preajuste activa sus habilidades en todos los espacios.',
      gone: 'El preajuste de las sesiones nuevas ya no está en Skill Manager. Elige otro preajuste, o Ninguna.',
      followsAll: '= Todos los espacios',
      followsAllLabel: 'Sigue a Todos los espacios',
      ready: 'Listo',
      off: { one: '{skills} está desactivada aquí', many: '{skills} están desactivadas aquí' },
      missing: {
        one: '{skills} se eliminó de la biblioteca',
        many: '{skills} se eliminaron de la biblioteca'
      },
      turnOn: 'Activar',
      turnOnIn: 'Activar en {place}',
      turnOnFailed: 'No se pudieron activar las habilidades. {detail}',
      confirmTitle: '¿Activar en Todos los espacios?',
      confirmBody:
        '{space} sigue a Todos los espacios. {skills} se activará en cada espacio que comparte Todos los espacios.',
      turningOn: 'Activando…',
      orchestrator: 'Orquestador',
      orchestratorLine:
        'Verifica dos veces: el plan con un preajuste de plan y luego cada tarea construida con un preajuste de código.',
      orchestratorPlan: '① Verificación del plan',
      orchestratorTask: '② Verificación de la tarea',
      loading: 'Leyendo orquestadores…',
      noOrchestrators: 'Ningún proyecto tiene orquestador todavía.'
    },
    usage: {
      title: 'Qué tan útil ha sido cada habilidad',
      period: 'últimos 90 días',
      skill: 'Habilidad',
      items: 'Elementos de trabajo',
      remarks: 'Observaciones',
      fixed: 'Corregidas',
      none: 'Aún no hay elementos de trabajo terminados.',
      percent: '{percent}%',
      share: '{percent}% de las observaciones decididas, corregidas',
      noShare: 'No hay observaciones que corregir',
      loadFailed: 'No se pudo leer qué tan útiles han sido las habilidades ({code}).',
      saveFailed:
        'Moly no pudo guardar qué tan útiles han sido las habilidades. Inténtalo de nuevo.',
      failed: 'No se pudo cargar qué tan útiles han sido las habilidades.'
    }
  },
  skillTools: {
    exists: 'Esta habilidad ya está en la biblioteca. Pídela por su nombre sin un origen git.',
    targetUnavailable: 'Este destino de habilidad no está disponible en esta sesión.',
    changed:
      'La habilidad o el destino cambiaron. Vuelve a pedirla para revisar la versión actual.',
    conflict: 'Esta copia necesita una decisión en Habilidades antes de poder activarse.',
    missing: 'Esta habilidad no está disponible.',
    failed:
      'No se pudo completar la solicitud de habilidad. Revísala en Habilidades e inténtalo de nuevo.',
    requestMissing: 'Esta solicitud de habilidad ya no espera una decisión.',
    library: 'Biblioteca'
  },
  skillAccess: {
    allowedIn: 'está activa en {target}. Se carga en la próxima sesión; esta sigue sin ella.',
    title: 'Acceso de los agentes',
    description:
      'Los agentes de las sesiones de Moly pueden ver y pedir habilidades con las herramientas propias de Moly, en lugar de escribir en las carpetas de habilidades a tus espaldas.',
    off: 'Desactivado',
    offDescription: 'Los agentes no reciben herramientas de habilidades.',
    read: 'Solo ver',
    readDescription: 'Los agentes pueden listar habilidades y ver dónde está activa cada una.',
    ask: 'Preguntarme',
    askDescription:
      'Los agentes también pueden pedir añadir o activar una habilidad. Cada solicitud es una tarjeta en la sesión que tú apruebas o deniegas.',
    tools: 'Herramientas que reciben los agentes',
    list: 'Habilidades de la biblioteca con origen y etiquetas',
    status: 'Dónde está activa una habilidad y si una copia está editada o desactualizada',
    request: 'Añadir una habilidad desde git o la biblioteca y activarla aquí; antes te pregunta',
    failed: 'No se pudo guardar el acceso de los agentes.',
    wants: '{agent} quiere añadir una habilidad',
    skill: 'Habilidad',
    from: 'Desde',
    target: 'Activar en',
    readSkill: 'Leer SKILL.md',
    allow: 'Permitir',
    deny: 'Denegar',
    denied: 'Denegada. Al agente se le dijo que no y sigue trabajando.',
    failedRequest: 'No se pudo resolver esta solicitud de habilidad.'
  }
}
