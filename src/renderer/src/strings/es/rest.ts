import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const rest: Pick<Translation<'es'>, KeysOf<'rest'>> = {
  menu: {
    file: 'Archivo',
    close: 'Cerrar',
    safeReload: 'Recarga segura',
    label: 'Menú de Moly',
    whatsNew: 'Novedades',
    about: 'Acerca de Moly',
    hide: 'Ocultar Moly',
    quit: 'Salir de Moly'
  },
  diagnostics: {
    commands: {
      title: 'Comandos de Moly de hoy',
      loading: 'Cargando recuentos de comandos…',
      none: 'Hoy aún no se han llamado comandos de Moly.',
      failed: 'No se pudieron leer los recuentos de comandos.',
      command: 'Comando',
      plain: 'Llamadas normales',
      orchestrator: 'Llamadas del orquestador',
      planner: 'Llamadas del planificador',
      checker: 'Llamadas del revisor',
      errors: 'Errores',
      refusals: 'Rechazos',
      toolUnavailable: 'Herramienta no disponible'
    },
    export: 'Exportar diagnóstico',
    menu: 'Exportar diagnóstico…',
    show: 'Mostrar en la carpeta',
    help: 'Guarda un zip en Descargas: los registros de Moly, la compilación, datos de este equipo y los programas que encontró. Sin carpetas de cuentas ni chats; se eliminan los formatos de token conocidos. Revísalo antes de enviarlo.',
    saved: 'Guardado {file}.',
    failed: 'No se pudo guardar el diagnóstico en {folder}: {reason}',
    timedOut: 'se agotó el tiempo',
    readme: [
      'Diagnóstico de Moly',
      '',
      'Este zip ayuda a un ingeniero a ver por qué Moly falló en este equipo. Contiene:',
      '- build.json: la compilación de Moly y las versiones de Electron, Chrome y Node que lleva',
      '- system.json: la versión del sistema, el procesador, el idioma, la memoria, las pantallas y las carpetas propias de Moly',
      '- environment.json: las carpetas de PATH, algunas variables que indican dónde se buscan los programas y los nombres de las demás variables sin sus valores',
      '- programs.json: dónde encontró Moly claude, codex, grok, gh, git y Git Bash, sus versiones o por qué no los encontró',
      '- shims/: los archivos de arranque que escribe Moly y los nombres, tamaños y fechas de todo lo demás en esa carpeta',
      '- logs/: la última parte de exit.log, start.log y restart-problems.jsonl; listing.json indica cuáles faltaban o no se pudieron leer',
      '',
      'Nunca contiene carpetas de cuentas, chats, ajustes, proyectos ni claves guardadas. Los formatos de token conocidos se sustituyen por [redacted].',
      'Las rutas siguen mostrando tu nombre de usuario y los nombres de las carpetas.',
      '',
      'Revísalo antes de enviarlo.'
    ].join('\n')
  },
  app: {
    moly: 'Moly',
    name: 'Moly'
  },
  palette: {
    conversations: 'En las conversaciones',
    session: '{agent} · {task}',
    archived: 'Archivado',
    untitled: 'Chat sin título',
    placeholder: 'Busca o escribe > para acciones',
    recent: 'Sesiones recientes',
    sessions: 'Sesiones',
    spaces: 'Espacios',
    tasks: 'Worktrees',
    actions: 'Acciones',
    title: 'Paleta de comandos',
    search: 'Buscar espacios, proyectos, worktrees y sesiones',
    newTask: 'Nuevo worktree',
    newSession: 'Nueva sesión',
    settings: 'Ajustes',
    toggleSidebar: 'Mostrar u ocultar barra lateral',
    appearance: 'Apariencia',
    empty: 'Sin resultados'
  },
  common: {
    labelTag: '{label} · {tag}',
    edit: 'Editar',
    remove: 'Quitar',
    dismiss: 'Descartar',
    retry: 'Reintentar',
    cancel: 'Cancelar',
    close: 'Cerrar',
    moreFiles: '{files} y {count} más'
  },
  project: {
    openFolder: 'Abrir una carpeta',
    openFolderHint: 'Trabaja con código que ya está en este equipo',
    createNew: 'Crear un proyecto nuevo',
    createNewHint: 'Empieza con una carpeta vacía y un repositorio git nuevo',
    name: 'Nombre del proyecto',
    shownName: 'Nombre',
    shownNameLine: 'Solo se ve en Moly; la carpeta conserva su nombre.',
    renameInvalid: 'El nombre del proyecto debe tener entre 1 y {max} caracteres',
    renameUnreadable:
      'El nombre del proyecto necesita un carácter visible y ningún control de dirección del texto',
    location: 'Crear en',
    choose: 'Elegir…',
    create: 'Crear',
    reservedName:
      'Este nombre está reservado para los metadatos de Git. Elige otro nombre de proyecto.',
    invalidName:
      'Usa un nombre de carpeta sin /, \\, :, *, ?, ", <, >, | ni caracteres de control; evita nombres hechos solo de puntos, espacios al inicio o al final y un punto final.',
    nameTooLong: 'El nombre de la carpeta es demasiado largo.',
    folderExists: 'Ya existe una carpeta o un archivo con este nombre. Elige otro nombre.',
    folderCheckFailed: 'No se puede comprobar esta ubicación. Elige una carpeta accesible.',
    folderCreateFailed:
      'No se puede crear la carpeta del proyecto. Elige una ubicación con permiso de escritura.',
    unsupportedPath:
      'Moly no puede usar esta carpeta. Las rutas que empiezan por \\\\?\\ o \\\\.\\ no son compatibles; elige la carpeta por su ruta habitual.',
    createRepositoryHint: 'Se creará un repositorio en esta carpeta.',
    createRepository: 'Crear repositorio y añadir proyecto',
    commitTitle: 'Nombre en los commits',
    commitOptional: 'opcional',
    commitName: 'Nombre',
    commitEmail: 'Email',
    commitFromSpace:
      'De los ajustes del espacio {space}. Un cambio aquí se aplica a todos sus proyectos.',
    commitFromGit:
      'Si lo dejas vacío, los commits usan el nombre de tus ajustes de Git. Un nombre escrito aquí se guarda en el espacio {space}.',
    commitFallback:
      'Si lo dejas vacío, el primer commit lo firma {name}. Un nombre escrito aquí se guarda en el espacio {space}.'
  },
  sidebar: {
    devServer: 'Servidor de desarrollo en el puerto {port}',
    failed: {
      title: 'No se pudo mostrar la barra lateral',
      body: 'El resto de Moly sigue funcionando.'
    },
    resize: 'Cambiar el ancho de la barra lateral',
    boardAll: 'Tablero · Todos los espacios',
    boardAndSpaces: 'Tablero y espacios',
    work: 'Tablero y chats',
    createSpace: 'Crear espacio…',
    search: 'Buscar',
    placeNeedsYou: '{name}, te necesita',
    reorderRefused: 'Solo se pueden reordenar elementos de la misma lista.',
    archive: 'Archivar',
    previousSessions: 'Sesiones archivadas · {count}',
    clearPrevious: 'Vaciar sesiones archivadas',
    clearPreviousTitle: 'Eliminar sesiones archivadas',
    deletePrevious: 'Eliminar',
    deletingPrevious: 'Eliminando…',
    clearPreviousConfirm: {
      one: '¿Eliminar {count} sesión archivada de este worktree? No se puede deshacer.',
      many: '¿Eliminar {count} sesiones archivadas de este worktree? No se puede deshacer.'
    },
    deletedIn: {
      one: 'Se elimina en {count} día',
      many: 'Se elimina en {count} días'
    },
    deletedToday: 'Se elimina hoy',
    archived: 'Archivada',
    continuedTo: '→ {name}',
    restore: 'Restaurar',
    sessionMenu: 'Menú de {name}',
    removeSession: 'Quitar…',
    removeBusy: 'Detén el turno para quitar esta sesión.',
    forgetTask: 'Olvidar worktree',
    taskMenu: 'Menú de {task}',
    copyBranch: 'Copiar rama',
    copyFolderPath: 'Copiar ruta de la carpeta',
    label: 'Barra lateral',
    rail: 'Barra lateral contraída',
    board: 'Tablero',
    waiting: 'Te esperan: {count}',
    projects: 'Proyectos',
    noProjects: 'Aún no hay proyectos.',
    addProject: 'Añadir proyecto',
    pickProject: 'Elige una carpeta de proyecto',
    addTask: 'Nuevo worktree en {project}',
    addSession: 'Nueva sesión en {task}',
    projectState: '{project} · {state}',
    collapse: 'Contraer barra lateral',
    expand: 'Expandir barra lateral'
  },
  date: {
    months: 'ene feb mar abr may jun jul ago sep oct nov dic',
    day: '{day} {month}. {year}'
  },
  age: {
    now: 'ahora',
    seconds: '{count} s',
    minutes: '{count} min',
    hours: '{count} h',
    days: '{count} d'
  },
  newTask: {
    source: 'Empezar desde',
    fresh: 'Nueva rama',
    existing: 'Desde existente',
    pickExisting: 'Worktree o rama',
    chooseExisting: 'Elige un worktree o una rama',
    loadingExisting: 'Cargando worktrees y ramas…',
    noExisting: 'No hay worktrees ni ramas disponibles',
    worktreeOption: '{branch} — {folder}',
    branchOption: '{branch} — rama local',
    usesWorktree: 'Usa la carpeta existente',
    createsWorktree: 'Crea un worktree para',
    createsBranch: 'Crea una rama desde',
    title: 'Nuevo worktree',
    titleLabel: 'Título (opcional)',
    account: 'Cuenta',
    best: 'Mejor',
    remaining: '{percent}% restante',
    left: 'restante',
    accountWindow: '{window}: {percent} · se renueva {reset}',
    noAccount: 'Añade una cuenta de {agent} en los ajustes del espacio',
    otherAccounts: 'Otras cuentas de {agent}',
    titlePlaceholder: 'Corregir la redirección al entrar',
    project: 'Proyecto',
    projectInSpace: '{project} · {space}',
    agent: 'Agente',
    presetDefault: 'predeterminado',
    presetDisabled: 'no disponible',
    presetNone: 'Sin comprobaciones tras el trabajo',
    presetOff: {
      one: '{skills} está desactivada en {space} · Moly la activa al empezar el trabajo',
      many: '{skills} están desactivadas en {space} · Moly las activa al empezar el trabajo'
    },
    presetMissing: {
      one: '{skills} se eliminó de la biblioteca · no puede ejecutarse',
      many: '{skills} se eliminaron de la biblioteca · no pueden ejecutarse'
    },
    create: 'Crear worktree',
    creating: 'Creando…'
  },
  quit: {
    title: 'Aún hay trabajo en curso',
    restart: 'Reinicio suave',
    soft: 'Salida suave (recomendada)',
    now: 'Salir ahora',
    cancel: 'Cancelar',
    turn: 'Turno en curso',
    background: 'Trabajo en segundo plano',
    queued: {
      one: '{count} mensaje en cola',
      many: '{count} mensajes en cola'
    },
    checkFailed: 'No se pudo comprobar la versión instalada de Moly.'
  },
  tray: {
    open: 'Abrir Moly',
    quit: 'Salir de Moly',
    waiting: {
      one: 'Moly · {count} sesión te necesita',
      many: 'Moly · {count} sesiones te necesitan'
    }
  },
  star: {
    give: 'Dar una estrella',
    given: 'Estrella dada',
    send: 'Enviar',
    sent: 'Enviada',
    later: 'Ahora no',
    close: 'Cerrar',
    from: 'de @{login}',
    accounts: 'Qué cuenta la da',
    unexpected: 'No se pudo completar la acción. Inténtalo de nuevo.',
    failed:
      'GitHub no aceptó la estrella de @{login}. Comprueba que la cuenta tenga la sesión iniciada e inténtalo de nuevo.',
    medal: {
      title: '¿Quién es una buena perrita?',
      body: 'Dale a Moly una estrella en GitHub para que otros la encuentren.',
      thanks: '¡Moly es una buena perrita!',
      thanksBody: 'Gracias, la estrella ya está en GitHub.'
    },
    catch: {
      title: 'Moly no alcanza la estrella',
      body: 'Ayúdala: dale a Moly una estrella en GitHub.',
      thanks: '¡La atrapó!',
      thanksBody: 'Gracias, la estrella ya está en GitHub.'
    },
    sky: {
      title: 'Falta una estrella',
      body: 'Ponla en GitHub y más gente encontrará a Moly.',
      thanks: 'Ya están todas las estrellas',
      thanksBody: 'Gracias, la tuya ya está en GitHub.'
    },
    peek: {
      title: '¿Te gusta Moly?',
      body: 'Una estrella en GitHub ayuda a que otros la encuentren.',
      thanks: '¡Gracias!',
      thanksBody: 'La estrella ya está en GitHub.'
    },
    fall: {
      title: 'Atrapamos una estrella para Moly',
      body: '¿La enviamos a GitHub?',
      thanks: '¡Va camino a GitHub!',
      thanksBody: 'Gracias por la estrella.'
    },
    corner: {
      title: '¡Guau! ¿Me das una estrella?',
      body: 'En GitHub, con un clic.',
      thanks: '¡Guau! ¡Gracias!',
      thanksBody: 'La estrella ya está en GitHub.'
    }
  },
  quitOffer: {
    stopped: {
      one: 'El trabajo se detuvo en {count} sesión al cerrarse Moly',
      many: 'El trabajo se detuvo en {count} sesiones al cerrarse Moly'
    },
    resumeAll: 'Reanudar todo',
    notNow: 'Ahora no',
    session: 'El trabajo se detuvo aquí al cerrarse Moly',
    resume: 'Reanudar'
  },
  restart: {
    problems: 'Moly se reinició con problemas',
    problemsSaveFailed: 'Moly no pudo guardar estos problemas del reinicio para el próximo inicio',
    problemsReadFailed: 'Moly no pudo leer ni borrar los problemas de su último reinicio',
    title: 'Reiniciando Moly',
    quitTitle: 'Cerrando Moly',
    turns: {
      one: 'Esperando a que termine {count} turno en curso (hasta {seconds} s)',
      many: 'Esperando a que terminen {count} turnos en curso (hasta {seconds} s)'
    },
    turnsEnded: 'Se esperó a los turnos en curso',
    background: 'Deteniendo el trabajo en segundo plano',
    saving: 'Guardando tus sesiones',
    restarting: 'Reiniciando…',
    quitting: 'Cerrando…',
    skipped: '{step} (omitido)',
    now: 'Reiniciar ahora',
    cancel: 'Cancelar'
  },
  size: {
    kb: '{count} KB',
    mb: '{count} MB',
    gb: '{count} GB'
  },
  tokens: {
    thousands: '{count} k',
    millions: '{count} M',
    billions: '{count} mil M'
  },
  inspector: {
    title: 'Inspector de la marca {n}',
    edit: 'Editar marca {n}',
    none: '—',
    noValues: 'No hay valores del tema para {category}',
    applied: 'Escrito en {file}',
    apply: 'Aplicar',
    undo: 'Deshacer',
    cancel: 'Cancelar',
    sendToAgent: 'Enviar al agente',
    textHint: 'Pulsa Enter para ver la vista previa',
    property: {
      text: 'Texto',
      color: 'Color del texto',
      backgroundColor: 'Fondo',
      padding: 'Relleno',
      paddingX: 'Relleno X',
      paddingY: 'Relleno Y',
      margin: 'Margen',
      marginX: 'Margen X',
      marginY: 'Margen Y',
      gap: 'Separación',
      fontSize: 'Tamaño de fuente',
      fontWeight: 'Grosor de fuente',
      borderWidth: 'Ancho del borde',
      borderColor: 'Color del borde',
      radius: 'Radio',
      shadow: 'Sombra'
    },
    category: {
      color: 'colores',
      spacing: 'espaciado',
      fontSize: 'tamaños de fuente',
      fontWeight: 'grosores de fuente',
      radius: 'radios',
      shadow: 'sombras',
      borderWidth: 'anchos de borde'
    }
  }
}
