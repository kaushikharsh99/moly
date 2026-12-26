import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const accountsAndSettings: Pick<Translation<'es'>, KeysOf<'accounts-and-settings'>> = {
  apps: {
    title: 'Apps en este Mac',
    enable: 'Permitir que las apps de este Mac usen Moly',
    description:
      'Las apps conectadas pueden leer y modificar el trabajo del espacio elegido mientras Moly está en ejecución.',
    on: 'Activado',
    off: 'Desactivado',
    claude: 'App de Claude',
    chatgpt: 'ChatGPT',
    connectClaude: 'Conectar la app de Claude',
    connectChatgpt: 'Conectar ChatGPT',
    space: 'Espacio',
    noSpaces: 'Crea un espacio antes de conectar una app.',
    connections: 'Apps conectadas',
    empty: 'Aún no hay apps conectadas.',
    never: 'Sin llamadas aún',
    lastCalled: 'Última llamada: {time}',
    disconnectedSpace: 'El espacio ya no existe',
    disconnect: 'Desconectar',
    ready: 'Listo para pegar',
    claudeInstructions:
      'En la app de Claude, abre Ajustes → Desarrollador → Editar configuración. Añade la entrada moly a mcpServers en claude_desktop_config.json y reinicia la app de Claude.',
    chatgptInstructions:
      'En ChatGPT, abre Ajustes → Servidores MCP → Añadir servidor → STDIO. Usa los campos command, args y env de abajo.',
    once: 'Este bloque contiene tu token y solo se muestra una vez. Guárdalo ahora. Si lo pierdes, desconecta la app y vuelve a conectarla.',
    copy: 'Copiar bloque de configuración',
    copied: 'Copiado',
    dismiss: 'Listo',
    saveFailed: 'No se pudo guardar el acceso de las apps. Inténtalo de nuevo.',
    connectFailed: 'No se pudo conectar la app. Inténtalo de nuevo.',
    disconnectFailed: 'No se pudo guardar la desconexión. Inténtalo de nuevo.',
    copyFailed: 'No se pudo copiar el bloque de configuración. Selecciónalo y cópialo manualmente.',
    disabledError: 'Activa el acceso de las apps en este Mac antes de conectar una app.',
    spaceMissing: 'Este espacio ya no existe. Elige otro.',
    working: 'Guardando…'
  },

  outsideApps: {
    bridgeOpenMoly:
      'Abre Moly en este Mac y activa las aplicaciones conectadas en Ajustes, luego vuelve a intentarlo.',
    bridgeReconnect:
      'Vuelve a conectar esta aplicación en los ajustes de Moly y copia su nuevo token.',
    bridgeTimeout: 'Moly tardó demasiado en responder. Prueba con un script más corto.',
    bridgeConfiguration:
      'Copia la configuración de conexión completa de los ajustes de Moly, luego vuelve a intentarlo.',
    bridgeParseError: 'La aplicación envió JSON no válido.',
    bridgeInvalidRequest: 'La aplicación envió una solicitud MCP no válida.',
    addressFailed:
      'Las apps conectadas no encuentran Moly: no se pudo guardar su dirección ({error}). Desactiva y vuelve a activar Apps en Ajustes.'
  },
  limits: {
    startWindow: 'Inicio automático del límite de 5 horas',
    autoStartSummary:
      'Cuando el límite de 5 horas se reinicia, Moly envía un mensaje mínimo con el modelo más barato para que las 5 horas siguientes empiecen a contar mientras nadie trabaja. Puedes desactivarlo por cuenta abajo.',
    cadence:
      'El uso se lee cada {read} min; si una lectura falla, otra vez a los {retries} min y luego cada {read} min. El acceso se comprueba cada {check} min.',
    andJoin: '{list} y {last}',
    startWindowForNewAccounts: 'Activado para cuentas nuevas',
    nextStart: 'Próximo inicio a las {time}',
    nextStartNow: 'Próximo inicio: ahora',
    nextStartUnreadable: 'Próximo inicio cuando se pueda leer el uso',
    percentOnly: '{percent}%',
    staleRow: '{text} · {asOf}',
    failureNextTry: '{why} {nextTry}.',
    autoStartStatus: '· {text}',
    usedResets: '{percent}% · se reinicia {time}',
    notStarted: '{percent}% · sin iniciar',
    readAgo: 'leído hace {age}',
    readNow: 'leído ahora mismo',
    nextTry: 'Próximo intento en {time}',
    tryingNow: 'Intentando ahora',
    minutes: '{count} min',
    windowStarted: 'Iniciado {started} · se reinicia {reset}',
    windowStartFailed:
      'No se pudo iniciar el límite de 5 horas. Apaga y enciende el interruptor para reintentar.',
    button: 'Límites',
    hint: {
      allRoom: 'todas las cuentas tienen margen',
      rests: '{account} descansa hasta {time}, Moly usa {inUse}',
      restsUndated: '{account} descansa, Moly usa {inUse}',
      lastRoom: 'última cuenta con margen',
      allPastLow: 'todas las cuentas con margen están al {percent}% o más',
      lowPercent: '{agent} con poco margen: {why} ({account}, {percent}%)',
      low: '{agent} con poco margen: {why} ({account})',
      blocked: '{agent} bloqueado hasta {time}: no quedan cuentas',
      blockedUndated: '{agent} bloqueado: no quedan cuentas'
    },
    popoverTitle: 'Límites en {space}',
    openSettings: 'Ajustes →',
    noAccounts: 'No hay cuentas en este espacio.',
    rowMenu: 'Acciones de {account}',
    moveSessions: 'Mover sesiones',
    noSessionsToMove: 'No hay sesiones en curso para mover',
    openClaudeUsage: 'Abrir el uso de Claude',
    grokSpend: '{cost} esta semana',
    shortWindow: {
      fiveHour: '5 horas',
      weekly: 'Semana'
    },
    noPercent: '—',
    reachedReset: 'Límite alcanzado · se reinicia {time}',
    resetAt: 'Reinicio {time} · sin iniciar',
    windowLine: '{window}: {state}',
    unavailable: 'Uso no disponible',
    noFiveHour: 'Codex no tiene ventana de 5 horas',
    cost: '${amount}',
    fiveHour: '5 h: {percent}% usado',
    weekly: 'semana: {percent}% usado',
    resets: 'se reinicia {time}',
    asOf: 'datos de las {time}',
    switch: 'Cambiar de cuenta',
    switchTo: 'Cambiar a',
    summary: '(sigue desde un resumen)',
    noAlternate: 'No hay otra cuenta de {vendor} a la que cambiar',
    addToProject: 'Añade una cuenta de {vendor} a este proyecto para poder cambiar',
    addToSpace: 'Añade una cuenta de {vendor} a este espacio para poder cambiar',
    reached: 'Límite alcanzado',
    hit: '{agent} alcanzó su {window}. Se reinicia {time}.',
    estimated: ' (estimado)',
    window: {
      fiveHour: 'límite de 5 horas',
      weekly: 'límite semanal',
      usage: 'límite de uso'
    },
    modelWeeklyLimit: 'límite semanal de {model}',
    continue: 'Seguir ahora',
    handoff: 'Traspasar a otro agente',
    handoffTo: 'Traspasar a {agent}',
    autoContinue: 'Seguir automáticamente cuando se reinicien los límites',
    pausedContinue: 'En pausa: sigue {time}',
    pausedReset: 'En pausa: el límite se reinicia {time}',
    table: {
      label: 'Límites de todas las cuentas',
      account: 'Cuenta',
      reset: 'Reinicio',
      spaces: 'Espacios',
      meter: '{account} · {window}',
      resetsIn: 'se reinicia en {time}',
      empty: '—',
      none: 'Aún no hay cuentas de agentes.'
    },
    cell: {
      countdown: 'en {time}',
      back: '⏸ vuelve {time}'
    },
    model: { fable: 'Fable', opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku' },
    modelWeekly: '{model} · semana',
    tone: { room: 'Margen', near: 'Casi', full: 'Agotado' },
    frozenTag: {
      until: '❄ hasta {time}',
      plain: '❄ congelada'
    },
    freeze: {
      action: 'Congelar',
      unfreeze: 'Descongelar',
      periodLabel: 'Congelar hasta',
      scopeLabel: 'Congelar en',
      untilReset: 'Hasta el reinicio semanal · {time}',
      untilUnfrozen: 'Hasta que la descongele',
      thisSpace: 'Este espacio',
      allSpaces: 'Todos los espacios',
      confirm: 'Congelar cuenta',
      frozen: 'Congelada',
      accountFrozen: 'Cuenta {label} congelada',
      allFrozen: 'Todas las cuentas de {agent} de este espacio están congeladas',
      moveTitle: 'Mover sesiones en curso',
      moveQuestion: {
        one: '¿Mover {count} sesión a {label} (queda {percent}%)?',
        many: '¿Mover {count} sesiones a {label} (queda {percent}%)?'
      },
      moveUnknownLeft: {
        one: '¿Mover {count} sesión a {label}?',
        many: '¿Mover {count} sesiones a {label}?'
      },
      move: 'Mover',
      chooseAnother: 'Elegir otra',
      keep: 'Dejarlas',
      moveTo: 'Mover a {label}',
      noOther: 'No hay otra cuenta de {vendor} a la que mover las sesiones. Se quedan en esta.',
      moveFailed: 'No se pudieron mover todas las sesiones: {message}'
    },
    historyReadFailed:
      'No se pudo leer el historial de límites guardado ({code}). Las lecturas nuevas se conservan solo hasta que Moly se reinicie; el archivo guardado se deja como está.',
    historyWriteFailed:
      'No se pudo guardar el historial de límites ({code}). Se volverá a intentar.',
    history: {
      summary: {
        one: '{account}: uso de límites en el último {count} día. {lines}',
        many: '{account}: uso de límites en los últimos {count} días. {lines}'
      },
      empty: {
        one: 'Aún no hay lecturas del último {count} día.',
        many: 'Aún no hay lecturas de los últimos {count} días.'
      },
      daysAgo: { one: 'hace {count} día', many: 'hace {count} días' },
      line: '{label} {value}',
      modelWeek: 'Semana · {model}',
      end: 'ahora',
      noValue: '–',
      readFailed: 'No se pudo leer el historial de límites: {message}'
    },
    short: {
      fiveHour: '5 h',
      weekly: 'Semana'
    },
    account: '{vendor} ({label})',
    pace: 'Ventana transcurrida: {percent}%',
    used: '{percent}% usado'
  },
  isolation: {
    launcherPathUnsupported:
      'Moly no puede escribir sus protecciones de comandos: los archivos de comandos de Windows no pueden contener la ruta {path}. Instala Moly en la misma unidad que tu carpeta de usuario, en una carpeta cuya ruta tenga solo letras latinas sin acentos, dígitos, espacios y signos de puntuación comunes, y ninguna comilla.',
    installFailed: 'No se pudieron instalar las protecciones de la sesión: {message}'
  },
  strict: {
    linkInvalid: 'Escribe una ruta dentro de tu carpeta personal, como .nvm o .config/mise',
    folderUnreadable:
      'Moly no puede leer {path}, así que no puede comprobar si tiene enlaces a carpetas privadas',
    linkMolylab: 'La carpeta de Moly nunca se comparte en modo estricto',
    linkLibrary:
      'Comparte una carpeta dentro de Library, como Library/Keychains, no Library entera',
    linkStartupFile: 'Los archivos de inicio de la shell nunca se comparten en modo estricto',
    homeImport:
      '{file} importa {path}, que las sesiones estrictas no pueden ver; usa una ruta absoluta',
    probeFailed: 'No se pudieron comprobar las herramientas en {shell}: {message}'
  },
  config: {
    title: 'Habilidades',
    vendors: 'Agente',
    scopes: 'Ámbitos de configuración',
    loading: 'Cargando configuración…',
    loadFailed: 'No se pudo cargar la configuración del agente. Inténtalo de nuevo.',
    enabled: 'Activado',
    disabled: 'Desactivado',
    empty: 'No hay nada que mostrar en este ámbito.',
    pluginNote:
      'Los plugins no se copian en v1. Sus datos se comparten salvo que el espacio tenga su propia configuración.',
    groups: {
      skill: 'Habilidades',
      agent: 'Agentes',
      command: 'Comandos',
      plugin: 'Plugins',
      hook: 'Hooks',
      mcp: 'Servidores MCP',
      setting: 'Ajustes',
      claudemd: 'CLAUDE.md',
      agentsmd: 'AGENTS.md'
    },
    baseLabel: 'Todos los espacios',
    unknownScope: 'Este ámbito de configuración ya no existe',
    notFile: '{path} no es un archivo normal',
    tooLarge: '{path} ocupa más de {limit}',
    unreadable: 'No se pudo leer {path} ({code})',
    notObject: '{path} no es un objeto JSON',
    malformed: 'No se pudo interpretar {path}',
    badFrontmatter: 'El front matter de {path} no es YAML válido',
    badServer: 'El servidor MCP {name} de {path} no es un objeto',
    badHooks: 'Los hooks de {name} en {path} no tienen la forma esperada'
  },
  isolatedSpace: {
    accountShared:
      'La cuenta {label} también la usa el espacio {space}. Los espacios estrictos o con configuración propia necesitan cuentas que no use ningún otro espacio: vuelve a añadir la suscripción como cuenta nueva.',
    foreignHistory:
      'La cuenta {label} ya guarda historial de otros espacios. Añade una cuenta nueva para este espacio.',
    noAccount:
      'Los espacios estrictos o con configuración propia necesitan su propia cuenta de {vendor}. Añádela en los ajustes del espacio.',
    accountBusy:
      'La cuenta {label} tiene sesiones en curso con la configuración anterior; reinícialas primero.',
    noOwnSet:
      'La carpeta de configuración propia de este espacio no está preparada. Vuelve a elegir “Conjunto propio” en los ajustes del espacio.'
  },
  spaceIsolation: {
    title: 'Aislamiento',
    lead: 'Carpeta personal propia y, si quieres, habilidades, plugins y hooks propios. No es un sandbox.',
    strictToggle: 'Modo estricto',
    strictHelp:
      'Carpeta personal propia para los agentes; no se comparten los archivos de inicio de la shell, las claves SSH ni los accesos a registros. Necesita cuentas creadas para este espacio.',
    probing: 'Comprobando herramientas en la carpeta personal estricta…',
    probeClean:
      'Todas las herramientas comprobadas están disponibles en la carpeta personal estricta.',
    missingTool: '{bin} no está disponible en la carpeta personal estricta',
    share: 'Compartir {hint}',
    noHint: 'Su carpeta está fuera de tu carpeta personal y no se puede compartir.',
    skippedLink: 'No se compartió {rel} ({reason})',
    skipped: {
      missing: 'no encontrado',
      'never-shared': 'nunca se comparte',
      invalid: 'no permitido',
      loop: 'lleva a la carpeta de Moly'
    },
    failed: 'No se pudo cambiar el aislamiento de este espacio. Inténtalo de nuevo.',
    configTitle: 'Habilidades, plugins y hooks',
    configShared: 'Compartidos',
    configOwn: 'Conjunto propio',
    configSharedNote: 'Compartidos: vienen de ~/.claude y ~/.codex.',
    configOwnNote: 'Propio: este espacio guarda su propio conjunto.',
    startFrom: 'Empezar desde',
    fromBase: 'Copia de la base',
    fromEmpty: 'Vacío',
    linksTitle: 'Carpetas de herramientas compartidas en modo estricto',
    linksHelp:
      'Carpetas de tu carpeta personal a las que enlazan las carpetas personales estrictas, como .nvm o .config/mise. Se aplica a las sesiones que empiecen después del cambio.',
    linkAdd: 'Añadir carpeta',
    linkLabel: 'Carpeta dentro de tu carpeta personal',
    remove: 'Quitar',
    linkRemove: 'Quitar {path}',
    strictNotOnWindows:
      'El modo estricto (una carpeta de inicio propia para los agentes) aún no está disponible en Windows: se construye con archivos de inicio de shell de macOS y enlaces. Las cuentas y los accesos siguen separados por espacio.',
    strictTurnOff: 'Desactivar'
  },
  spaceAccounts: {
    title: 'Cuentas',
    lead: 'Las sesiones de este espacio usan solo estas cuentas y empiezan en la que más margen tiene. Moly rechaza los comandos habituales que las cambian, pero los agentes se ejecutan con tu usuario del Mac, así que no puede impedir que uno lea los accesos de tus otros espacios.',
    left: 'queda {percent}%',
    notRead: 'aún sin leer',
    remove: 'Quitar {name} de este espacio',
    add: 'Añadir',
    addTo: 'Añadir una cuenta de {agent}',
    signIn: 'Entrar con una cuenta nueva…',
    unknown: 'Cuenta desconocida',
    grok: 'Grok',
    github: 'GitHub',
    linear: 'Linear',
    jira: 'Jira',
    higgsfield: 'Higgsfield'
  },
  spaceCommits: {
    title: 'Commits',
    fromMac: 'Desde tu Mac',
    sshKey: 'Clave SSH',
    choose: 'Elegir…'
  },
  spaceTools: {
    title: 'Activo en este espacio',
    pluginsLine: 'Solo Claude · {on} de {total} activos',
    pluginsNone: 'Solo Claude · ninguno instalado',
    pluginsFailed: 'No se pudieron leer los plugins: {error}',
    manage: 'Gestionar',
    connected: 'Conectado · {account}',
    notConnected: 'No conectado',
    prompts: 'Prompts',
    setUp: 'Configurar'
  },
  limitPause: {
    exhausted: 'Límite de uso alcanzado.',
    signIn: '{label} necesita volver a entrar (Cuentas).',
    signInSwitched: '{from} necesita volver a entrar · siguiendo en {to}',
    signInWaiting:
      '{label} necesita volver a entrar. El prompt se enviará de nuevo cuando se haya entrado.',
    hitContinue: '{agent} alcanzó su {window}. Sigue {time}.',
    hitReset: '{agent} alcanzó su {window}. Se reinicia {time}.',
    resetNotice: 'Límite reiniciado; seguimos.',
    resumed: '{agent} sigue tras el reinicio del límite'
  },
  switching: {
    otherSessions: {
      one: '{count} sesión más de este espacio está en {account}.',
      many: '{count} sesiones más de este espacio están en {account}.'
    },
    switchThemToo: 'Cambiarlas también',
    onlyThisOne: 'Solo esta',
    peersFailed: 'No se pudieron cambiar todas las sesiones: {message}',
    codexFallback:
      'Codex no pudo seguir este chat en la cuenta nueva. Siguió en una sesión nueva con un traspaso; los mensajes en cola se conservaron.',
    codexHistoryUnavailable:
      'No se pudo preparar con seguridad el historial del hilo de Codex para otro intento.',
    thresholdError: 'Escribe un valor de 0 a 100.',
    offer: '{from} lleva {percent} usado. ¿Seguir en {to}?',
    switch: 'Cambiar',
    notNow: 'Ahora no',
    thresholdLabel: 'Pasar una sesión a otra cuenta cuando quede esto',
    remaining: '% restante',
    automatic: 'Cambiar de cuenta automáticamente (mismo proveedor)',
    threshold: 'Se cambió a {to} ({from} al {percent}% de uso).',
    exhausted: 'Se cambió a {to} ({from} se agotó).',
    defaultLogin: '{vendor} (acceso predeterminado)',
    alreadyOn: 'Ya está en {label}.',
    notAssigned: 'La cuenta {label} no está asignada a este espacio',
    switched: 'Ahora en {label}.',
    continuing: 'Ahora en {label} · siguiendo',
    notification: 'Se cambió a {label}',
    cancelled: 'Cambio cancelado: {message}',
    handedOff: 'Siguió en una sesión nueva en {label}.',
    noTarget:
      '{agent} no puede ejecutarse en este espacio. Primero añade una cuenta de {agent} en los ajustes del espacio.',
    summaryUnfinished: 'El turno del resumen para el traspaso no terminó',
    stoppedAgent: 'El agente no se detuvo, así que Moly detuvo su proceso.',
    stopFailed: 'No se pudo detener el trabajo actual: {message}. El cambio espera a que termine.',
    workingTitle: 'Esta sesión está trabajando',
    workingQuestion: '¿Detener el trabajo actual y seguir en {label}?',
    notSwitched: {
      autoOff: 'Sin cambio: el cambio automático está desactivado (Ajustes).',
      noOther: 'Sin cambio: no hay otra cuenta de {agent} en este espacio.',
      allExhausted: 'Sin cambio: las demás cuentas de {agent} también están en su límite.',
      frozen: 'Sin cambio: una cuenta de {agent} con margen está congelada.',
      needSignIn:
        'Sin cambio: una cuenta de {agent} con margen debe iniciar sesión de nuevo (Cuentas).',
      failedRecently: 'Sin cambio: falló el cambio a otra cuenta de {agent}.',
      compareLimit:
        'Sin cambio: la comparación ya usa tantas cuentas como permites (Ajustes › Comparar agentes).'
    }
  },
  identity: {
    title: 'Identidad',
    source: 'Origen de {field}',
    claudeAccountIds: 'Cuentas de Claude',
    codexAccountIds: 'Cuentas de Codex',
    grokAccountId: 'Cuenta de Grok',
    grokNone: 'Ninguna',
    githubAccountId: 'Cuenta de GitHub',
    commitName: 'Nombre en commits',
    commitEmail: 'Email en commits',
    sshKeyPath: 'Clave privada SSH',
    pickKey: 'Elegir clave privada',
    inherit: 'Heredar ({value})',
    override: 'Usar un valor',
    default: 'Acceso predeterminado',
    unset: 'Sin definir',
    addAccount: 'Añadir cuenta',
    up: 'Subir {name}',
    remove: 'Quitar {name}',
    save: 'Guardar identidad',
    primary: 'Principal',
    alternate: 'Alternativa',
    sshPlaceholder: 'Opcional, para remotos git@'
  },
  space: {
    noLiveSessions: 'No hay sesiones activas en este espacio',
    icon: 'Icono',
    color: 'Color',
    preview: 'Vista previa del marco',
    icons: {
      briefcase: 'Maletín',
      paw: 'Huella',
      rocket: 'Cohete',
      flask: 'Matraz',
      leaf: 'Hoja',
      star: 'Estrella',
      heart: 'Corazón',
      home: 'Casa',
      code: 'Código',
      book: 'Libro',
      music: 'Música',
      camera: 'Cámara',
      globe: 'Globo',
      bolt: 'Rayo',
      coffee: 'Café',
      game: 'Juego',
      palette: 'Paleta',
      shield: 'Escudo',
      cloud: 'Nube',
      moon: 'Luna',
      sun: 'Sol',
      diamond: 'Diamante',
      anchor: 'Ancla',
      flag: 'Bandera'
    },
    colors: {
      '0': 'Azul',
      '1': 'Índigo',
      '2': 'Morado',
      '3': 'Rosa',
      '4': 'Rojo',
      '5': 'Naranja',
      '6': 'Arena',
      '7': 'Verde',
      '8': 'Verde azulado',
      '9': 'Pizarra'
    },
    defaultName: 'Predeterminado',
    name: 'Nombre del espacio',
    rename: 'Editar nombre, icono y color…',
    edit: 'Editar espacio',
    new: 'Nuevo espacio',
    create: 'Crear espacio',
    save: 'Guardar',
    picker: 'Espacio',
    menu: 'Menú de {name}',
    move: 'Mover a espacio',
    invalidName: 'El nombre del espacio debe tener de 1 a 40 caracteres',
    unreadableName:
      'El nombre del espacio necesita un carácter visible y ningún control de dirección del texto',
    duplicateName: 'Ya existe un espacio con este nombre',
    moveRefused: 'Solo un proyecto sin worktrees puede pasar a otro espacio'
  },
  switcher: {
    title: 'Sesiones recientes',
    next: 'siguiente',
    back: 'atrás',
    open: 'suelta para abrir',
    cancel: 'cancelar'
  },
  notifications: {
    waitingTitle: '{session} te espera',
    waitingBody: '{task} · {request}',
    finishedTitle: '{session} terminó',
    stoppedTitle: '{session} se detuvo con un error',
    ellipsis: '…',
    errorBody: '{task} · {error}'
  },
  schedules: {
    startedTitle: 'Ejecución programada iniciada en {task}',
    pausedTitle: 'Programación pausada en {task}',
    pausedBody:
      '{count} ejecuciones seguidas fallaron o no se abrieron. Reanúdala desde el menú del worktree.',
    invalid: 'Una programación necesita un prompt, al menos un día y una hora',
    orchestratorWorktree: 'El worktree del orquestador no puede ejecutarse con programación',
    notFound: 'Este worktree no tiene programación',
    menu: 'Ejecutar con programación…',
    title: 'Ejecutar con programación · {task}',
    prompt: 'Prompt',
    promptPlaceholder: 'Revisa los pull requests abiertos y resume lo que necesita mi atención',
    agent: 'Agente',
    noAgent: 'Este espacio no ofrece ningún agente para ejecutar.',
    days: 'Días',
    time: 'Hora',
    awake:
      'Las ejecuciones solo ocurren mientras el Mac está despierto y Moly abierta. Una ejecución perdida mientras tanto se salta.',
    next: 'Próxima ejecución {when}',
    pausedWord: 'En pausa',
    pausedHint:
      'Programación en pausa: {count} ejecuciones seguidas fallaron o no se abrieron. Abre Ejecutar con programación para reanudarla.',
    paused: 'En pausa desde {when}: {count} ejecuciones seguidas fallaron o no se abrieron.',
    resume: 'Reanudar',
    save: 'Guardar',
    remove: 'Eliminar programación',
    runNow: 'Ejecutar ahora',
    runNowUnsaved: 'Guarda los cambios antes de ejecutar',
    runStarted: 'Ejecución iniciada.',
    runRefused: {
      working: 'No iniciada: la última ejecución sigue trabajando.',
      cap: 'No iniciada: esta programación ya se ejecutó {count} veces hoy, su límite diario.',
      'no-account': 'No iniciada: ahora no hay ninguna cuenta de {agent} libre.',
      failed:
        'La ejecución no pudo iniciarse. Inténtalo de nuevo o revisa el agente de este worktree.'
    },
    recent: 'Ejecuciones recientes',
    noRuns: 'Aún no hay ejecuciones.',
    outcome: {
      started: 'Iniciada',
      unopened: 'Sin abrir',
      failed: 'Falló',
      missed: 'Saltada: el Mac estaba en reposo o Moly cerrada',
      working: 'Saltada: la última ejecución seguía trabajando',
      cap: 'Saltada: límite diario alcanzado',
      'no-account': 'Saltada: no había cuenta libre'
    }
  },
  shortcuts: {
    chatTextIncrease: 'Aumentar el texto del chat',
    chatTextDecrease: 'Reducir el texto del chat',
    chatTextReset: 'Restablecer el texto del chat',
    keys: {
      arrowleft: '←',
      arrowright: '→',
      arrowup: '↑',
      arrowdown: '↓',
      space: 'Espacio',
      escape: 'Esc',
      enter: 'Intro',
      tab: 'Tab',
      backspace: 'Retroceso',
      delete: 'Suprimir',
      home: 'Inicio',
      end: 'Fin',
      pageup: 'Re Pág',
      pagedown: 'Av Pág'
    },
    modifiers: { control: 'Ctrl', alt: 'Alt', shift: 'Shift' },
    title: 'Atajos',
    help: 'Elige un atajo y pulsa una combinación nueva con Command, Control u Option.',
    reset: 'Restablecer valores predeterminados',
    recording: 'Pulsa una combinación…',
    invalid:
      'Usa una combinación única con Command, Control u Option y una tecla de carácter, navegación o función.',
    typesText:
      'Ctrl+Alt escribe caracteres en muchos teclados. Elige una combinación sin estas teclas.',
    conflict: 'Esa combinación ya la usa {owner}.',
    nativeMenu: 'el menú de la aplicación',
    nameKey: '{name} · {key}',
    space: 'Espacio {number}',
    board: 'Abrir tablero',
    palette: 'Buscar sesiones',
    find: 'Buscar en el chat',
    sidebar: 'Mostrar u ocultar barra lateral',
    background: 'Mostrar u ocultar trabajo en segundo plano',
    back: 'Atrás en Ajustes',
    sessionSwitch: 'Ir a la última sesión vista',
    sessionSwitchShift:
      'El cambio de sesión usa Shift para volver atrás; elige una combinación sin Shift.'
  },
  settings: {
    idleReaperMinutes: 'Detener un agente inactivo tras',
    minutesUnit: 'min',
    idleReaperHelp:
      'Detiene los agentes tras un tiempo sin actividad para liberar memoria. Sus chats siguen disponibles y los agentes se reconectan al abrirlos.',
    idleReaperInvalid: 'Escribe un número entero de minutos mayor que cero.',
    keepAgentsUpdated: 'Mantener Claude Code y Codex al día',
    keepAgentsUpdatedHelp:
      'Moly comprueba una vez al día. Si está activado, también actualiza una CLI por su cuenta mientras ninguna de sus sesiones esté trabajando. Si no, una tarjeta abajo a la derecha ofrece la actualización: las sesiones que trabajan se reinician con la nueva versión y continúan.',
    cliUpdates: {
      versions: 'Instalada: {installed} · Última: {latest}',
      notFound: 'no encontrada',
      unreadable: 'no se pudo leer la versión',
      notChecked: 'aún sin comprobar',
      notReported: 'su instalador no la indica',
      checking: 'Comprobando…',
      updated: 'Actualizada: {time}',
      neverUpdated: 'Moly aún no la ha actualizado',
      failed: 'Error al actualizar: {reason}',
      checkNow: 'Comprobar ahora'
    },
    tasksOnThisMac: 'Tareas a la vez en este Mac',
    machineStatus: {
      one: 'Este Mac: {cores} núcleo, {memoryGB} GB · ocupado ahora al {busyPct}%',
      many: 'Este Mac: {cores} núcleos, {memoryGB} GB · ocupado ahora al {busyPct}%'
    },
    machineAutoChoice: {
      one: ' · Auto: {count} tarea · una por núcleo, hasta el 90% de los núcleos de este equipo',
      many: ' · Auto: {count} tareas · una por núcleo, hasta el 90% de los núcleos de este equipo'
    },
    tasksOnThisMacHelp:
      'Cada orquestador construye a la vez hasta su propio número de tareas; entre todos nunca construyen más que esto.',
    mergePolicyHelp: 'Cada proyecto sigue esta política, salvo que su propia página elija otra.',
    back: 'Atrás',
    title: 'Ajustes',
    scopeTitle: '{name} · Ajustes',
    permissions: 'Permisos',
    permissionsHelp:
      'Se aplica a la vez a todas las sesiones de este espacio. Un turno de Codex que ya está en curso termina con el modo anterior.',
    permissionsAgentLine: '{agent}: {line}',
    appearance: 'Apariencia',
    light: 'Claro',
    aurora: 'Aurora',
    mono: 'Mono',
    languages: 'Idiomas',
    behavior: 'Comportamiento',
    dark: 'Oscuro',
    system: 'Sistema',
    notifications: 'Notificaciones',
    waiting: 'Te espera',
    limits: 'Límites',
    spawned: 'Sesiones lanzadas',
    scheduled: 'Ejecuciones programadas',
    finished: 'Terminadas',
    offerClipboardScreenshots: 'Ofrecer capturas de pantalla del portapapeles',
    keepAwake: 'Mantener el equipo despierto',
    on: 'Activado',
    agent: 'Con agentes trabajando',
    off: 'Desactivado',
    awakeHelp: 'Evita la suspensión por inactividad. Lo que hace cerrar la tapa se elige abajo.',
    macSleepPermissionPrompt:
      'Moly quiere cambiar si puede apagar y encender el reposo del Mac mientras trabajan los agentes.',
    lid: {
      title: 'Con la tapa cerrada',
      menuNote:
        'Mientras Moly mantiene el equipo despierto. Cuando termina el trabajo, Moly vuelve a activar el reposo del Mac.',
      sleep: 'Reposo',
      adapter: 'Seguir trabajando con el cargador',
      battery: 'Seguir trabajando, también con batería',
      sleepLine: 'Cerrar la tapa pone el Mac en reposo.',
      sleepRow:
        'Cerrar la tapa pone el Mac en reposo. Elige otra opción para seguir trabajando con la tapa cerrada.',
      adapterLine:
        'El reposo del Mac se desactiva mientras dura el trabajo. Con batería el Mac entra en reposo igualmente.',
      batteryLine: 'Dentro de una bolsa cerrada el Mac puede calentarse y agotar la batería.',
      adapterRow: 'Con batería el Mac entra en reposo igualmente.',
      off: 'Solo funciona mientras Moly mantiene el equipo despierto. Actívalo primero.',
      holding:
        'Ahora cerrar la tapa no hace nada {where}, hasta que termine el trabajo. Tu ajuste: {setting}.',
      putBack: 'Restablecer ahora',
      restored: 'La acción de la tapa vuelve a ser {setting}.',
      restoredAgain:
        'La acción de la tapa vuelve a ser {setting}. Moly la cambia de nuevo con el próximo trabajo.',
      refused:
        'Windows rechazó el cambio {where}: puede que tu organización gestione este ajuste. Cerrar la tapa sigue haciendo lo que Windows tiene configurado.',
      summary: 'Tapa cerrada: sigue trabajando {where}',
      notice:
        'Moly restableció la acción de la tapa de Windows a {setting}. Quedó cambiada cuando Moly se cerró de forma inesperada.',
      dismissNotice: 'Cerrar el aviso de la tapa',
      where: { ac: 'con el cargador', dc: 'con batería', both: 'con el cargador y con batería' },
      split: '{ac} con el cargador, {dc} con batería',
      action: {
        nothing: 'No hacer nada',
        sleep: 'Suspender',
        hibernate: 'Hibernar',
        shutDown: 'Apagar',
        other: 'opción de Windows {index}'
      },
      mac: {
        holding:
          'Ahora el reposo del Mac está desactivado hasta que acabe el trabajo; cerrar la tapa no lo detiene.',
        restored: 'El reposo del Mac vuelve a estar activado.',
        restoredAgain:
          'El reposo del Mac vuelve a estar activado. Moly lo desactivará de nuevo con el próximo trabajo.',
        needsPermission:
          'Moly necesita tu permiso, una sola vez, para desactivar el reposo del Mac; por eso cerrar la tapa aún pone el Mac en reposo.',
        refused:
          'sudo no dejó que Moly desactivara el reposo del Mac; por eso cerrar la tapa aún pone el Mac en reposo.',
        usersOwn: 'Desactivaste el reposo del Mac tú mismo, así que Moly no lo toca.',
        notice:
          'Moly volvió a activar el reposo del Mac. Se quedó desactivado cuando Moly se cerró de forma inesperada.',
        allowOnce:
          'Para seguir trabajando con la tapa cerrada, macOS te pedirá la contraseña una sola vez. Después, Moly podrá desactivar el reposo del Mac mientras trabajan los agentes y volver a activarlo al terminar, y nada más.',
        allow: 'Permitir…',
        allowAgain: 'Permitir de nuevo',
        permission: 'Moly puede desactivar y activar el reposo del Mac',
        permissionLine: 'Permitido una vez con tu contraseña. Quitar retira el permiso.',
        remove: 'Quitar…'
      }
    },
    languageSystem: 'Sistema — {language}',
    languageSystemMissing: 'Moly aún no está en el idioma de tu Mac, así que se muestra en inglés.',
    summaryLanguage: 'Idioma de los resúmenes y del orquestador',
    summarySameAsMoly: 'Igual que Moly — {language}',
    summaryLanguageHelp:
      'Los resúmenes de objetivos, las notas de “hecho” y las respuestas del orquestador se escriben en este idioma.',
    about: 'Acerca de',
    build: 'Moly {version} · compilada {builtAt}',
    updatesFromReleases:
      'Las actualizaciones llegan de las versiones publicadas de Moly en GitHub.',
    releaseUpdate: {
      checkNow: 'Comprobar ahora',
      checking: 'Buscando actualizaciones…',
      upToDate: 'Moly está al día.',
      downloading: 'Descargando Moly {version}…',
      downloaded: 'Moly {version} está descargada.',
      checkFailed: 'No se pudieron buscar actualizaciones: {reason}',
      downloadFailed: 'No se pudo descargar Moly {version}: {reason}',
      installFailed: 'No se pudo instalar Moly {version}: {reason}',
      log: 'Moly no pudo buscar, descargar o instalar una versión: {detail}',
      reason: {
        badAnswer: 'el servidor de actualizaciones dio una respuesta inesperada.',
        unexpected: 'un error inesperado ({code}).',
        unreachable: 'no se pudo conectar con el servidor de actualizaciones ({code}).',
        noFile: 'la última versión no tiene un archivo de actualización para este sistema.',
        damaged: 'el archivo descargado está dañado.',
        foreignSignature: 'el archivo descargado no está firmado por el editor de Moly.',
        signatureUnread: 'no se pudo comprobar la firma del archivo descargado.',
        systemRefused: 'macOS no la aceptó. {detail}',
        systemSilent: 'macOS no respondió a tiempo.',
        notFinished: 'la instalación no terminó.',
        installerNotStarted: 'no se pudo iniciar el instalador ({code}).',
        notThisComputer: 'MOLY_UPDATE_FEED debe ser una dirección http con puerto en este equipo.'
      }
    },
    changelog: 'Novedades',
    help: 'Ayuda',
    accounts: 'Cuentas',
    sidebar: 'Páginas de ajustes',
    close: 'Cerrar Ajustes',
    app: 'Aplicación',
    spaces: 'Espacios',
    projects: 'Proyectos',
    general: 'General',
    language: 'Idioma',
    agents: 'Agentes',
    switchingRules: 'Cuando una cuenta se agota',
    accountsToSignIn: {
      one: '{count} cuenta necesita volver a entrar',
      many: '{count} cuentas necesitan volver a entrar'
    },
    mcpSecretsMissing: {
      one: '{count} servidor MCP sin secreto',
      many: '{count} servidores MCP sin secreto'
    },
    version: 'v{version}',
    aboutVersion: 'Acerca de Moly {version}',
    cliMissing: 'no instalado',
    openChangelog: 'Abrir',
    changeGroups: { new: 'Novedades', improved: 'Mejoras', fixed: 'Correcciones' }
  },
  accounts: {
    lead: 'Al añadir una cuenta se abre el acceso oficial en tu navegador.',
    github: 'GitHub',
    none: 'Aún no hay cuentas.',
    add: 'Añadir cuenta',
    labelPlaceholder: 'Etiqueta (opcional)',
    defaultLabel: '{vendor} {n}',
    rename: 'Renombrar cuenta',
    nameField: 'Nombre de la cuenta',
    signedIn: 'Conectada',
    signedOut: 'Desconectada',
    folderMissing: 'Falta la carpeta',
    unknown: 'Estado desconocido',
    checking: 'Comprobando…',
    signInAgain: 'Volver a entrar',
    usageNotRead: 'El uso no se lee mientras esta cuenta esté desconectada',
    signedOutSince: 'detectado a las {time}',
    signingIn: 'Entrando…',
    starting: 'Abriendo el acceso…',
    waiting: 'Termina de entrar en tu navegador.',
    sameEmail: 'Mismo email que {label}: se añadió como perfil aparte',
    remove: 'Quitar',
    removeConfirm: 'Quita la cuenta de Moly y elimina su carpeta.',
    ghConnect: 'Conectar {login}',
    ghConnectHint:
      'Ya tiene la sesión iniciada en gh en este ordenador. No hace falta el navegador.',
    disconnect: 'Desconectar',
    disconnectConfirm:
      'Desconecta la cuenta de todos los espacios y elimina su carpeta en Moly. gh sigue conectado en tu terminal.',
    codeCopied: 'Código copiado. Pégalo en la página de GitHub que se abrió.',
    copyCode: 'Copiar código',
    openGithub: 'Abrir GitHub',
    browserDidNotOpen: '¿No se abrió el navegador? Abre la página de acceso',
    pastedCode: 'Código de la página de acceso',
    continue: 'Continuar',
    unownedFolder: 'La carpeta de la cuenta no tiene dueño: {path}',
    folderLeftBehind: 'Acceso cancelado, pero no se pudo quitar su carpeta',
    defaultLogin: 'Acceso predeterminado',
    defaultLoginUse: 'Lo usan los espacios sin cuenta de {vendor}',
    defaultLoginDetail:
      'Es el acceso a {vendor} que ya tiene este ordenador, el mismo que usa tu terminal. Un espacio sin cuenta de {vendor} funciona con él. Una cuenta que añadas aquí inicia sesión por separado, así que solo la pueden usar los espacios a los que se la asignes.',
    defaultSignedOut: 'Inicia sesión en {vendor} en tu terminal para usarlo aquí.'
  },
  vendor: {
    claude: 'Claude',
    codex: 'Codex',
    grok: 'Grok'
  },
  accountsPage: {
    lead: 'Cuánto se usó de cada plan y cuándo se reinicia.',
    account: 'Cuenta',
    fiveHour: '5 horas · reinicio',
    week: 'Semana · reinicio',
    noSpaces: 'Ningún espacio la usa',
    grokTurns: {
      one: '{count} turno esta semana · este plan no indica límite',
      many: '{count} turnos esta semana · este plan no indica límite'
    },
    vendor: {
      claude: 'Claude Code',
      codex: 'Codex',
      grok: 'Grok'
    },
    settings: 'Renombrar, quitar, elegir espacios y cuentas de GitHub o Linear:',
    openSettings: 'Ajustes'
  },
  projectSecrets: {
    badName:
      'Un nombre de secreto usa letras, dígitos y guiones bajos, hasta 128, y no empieza por un dígito.',
    reservedName:
      'Moly define o protege {name} en cada sesión, así que no puede ser el nombre de un secreto. Elige otro nombre.',
    nameTaken:
      'Este proyecto ya tiene un secreto llamado {name}. Usa ese nombre para cambiar su valor.',
    emptyValue: 'Escribe un valor para el secreto.',
    multilineValue:
      'El valor de un secreto debe ser una sola línea, sin saltos de línea ni caracteres nulos.',
    longValue: 'Este valor es más largo de lo que cabe en una variable de entorno.',
    unknown: 'Este proyecto no tiene ningún secreto llamado {name}.',
    saveFailed: 'No se pudo guardar el secreto {name}: {reason}',
    removeFailed: 'No se pudo eliminar el secreto {name}: {reason}. Sigue en el proyecto.',
    requestMissing: 'Esta solicitud de secreto ya no espera respuesta.',
    notAsked: 'Esta solicitud no pedía {name}.',
    valueRefused: '{name}: {reason}',
    card: {
      wants: { one: '{agent} pide {count} secreto', many: '{agent} pide {count} secretos' },
      waiting: { one: 'Esperando el valor', many: 'Esperando los valores' },
      show: 'Mostrar {name}',
      decline: 'Rechazar',
      keep: 'Una línea por valor, hasta {max} caracteres. El agente sabe el nombre y si se guardó, nunca el valor.',
      saved: {
        one: '{names} guardado. Las sesiones nuevas de este proyecto lo reciben; reinicia esta sesión para pasárselo.',
        many: '{names} guardados. Las sesiones nuevas de este proyecto los reciben; reinicia esta sesión para pasárselos.'
      },
      declined: 'Rechazado. Al agente se le dijo que no para {names} y sigue adelante.',
      failed: 'No se pudo responder a esta solicitud de secreto.'
    },
    title: 'Secretos',
    lead: 'Los valores se quedan en tu Llavero. Cada sesión nueva de este proyecto recibe cada uno como variable de entorno con ese nombre. Moly nunca muestra un valor, y a los agentes nunca se les da uno en el resultado de una herramienta.',
    empty: 'Aún no hay secretos. Añade uno para que lo reciba cada sesión nueva de este proyecto.',
    add: 'Añadir secreto',
    test: 'Probar',
    testing: 'Probando…',
    notTested: 'Sin probar',
    tested: 'Probado ahora mismo. Los valores se comprueban, nunca se muestran.',
    name: 'Nombre',
    value: 'Valor',
    valueHint:
      'Una sola línea, hasta {max} caracteres. Se guarda una vez y no se vuelve a mostrar.',
    newValueFor: 'Nuevo valor de {name}',
    replace: 'Reemplazar',
    replaceName: 'Reemplazar {name}',
    setValue: 'Definir valor',
    setValueFor: 'Definir el valor de {name}',
    removeName: 'Quitar {name}',
    removeAsk: '¿Quitar {name}? Las sesiones nuevas no lo recibirán.',
    restart: 'Las sesiones en curso conservan el conjunto anterior hasta que se reinicien.',
    save: 'Guardar',
    testFailed: 'No se pudieron comprobar los secretos: {reason}'
  }
}
