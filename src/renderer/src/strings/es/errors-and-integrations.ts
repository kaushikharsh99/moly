import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const errorsAndIntegrations: Pick<Translation<'es'>, KeysOf<'errors-and-integrations'>> = {
  higgsfield: {
    title: 'Higgsfield',
    unknown: 'Esta conexión de Higgsfield ya no existe.',
    empty: 'Aún no hay conexiones.',
    connected: 'Conectado',
    signedOut: 'Sin acceso',
    unreachable: 'Higgsfield no responde',
    add: 'Añadir conexión',
    none: 'Ninguna',
    removeConfirm: '¿Quitar esta conexión y desconectarla de todos los espacios que la usan?',
    waiting: 'Esperando el acceso en tu navegador…',
    cancelled: 'Se canceló el acceso a Higgsfield.',
    timedOut: 'Se agotó el tiempo para entrar en Higgsfield. Inténtalo de nuevo.',
    callbackFailed: 'No se pudo entrar en Higgsfield. Vuelve a Moly e inténtalo de nuevo.',
    returnToApp: 'Ya puedes volver a Moly.',
    signInFailed: 'No se pudo entrar en Higgsfield. Inténtalo de nuevo.',
    storageFailed: 'No se pudo guardar el acceso a Higgsfield en el Llavero. Vuelve a entrar.',
    disconnectFailed: 'No se pudo desconectar Higgsfield. Inténtalo de nuevo.',
    notConnected: 'Higgsfield no está conectado en este espacio.',
    signedOutError: 'El acceso a Higgsfield caducó. Vuelve a entrar en Ajustes.',
    unreachableError: 'No se puede contactar con Higgsfield. Inténtalo de nuevo.'
  },
  tickets: {
    jira: 'Jira',
    jiraRejected:
      'Jira rechazó el correo o el token de API de {site}. Vuelve a conectar el sitio en Cuentas.',
    jiraRefused: 'Jira no aceptó el filtro: {message}',
    jiraFailed: 'No se pudieron cargar los tickets de Jira. Revisa el sitio de Jira y la conexión.',
    fromTicket: 'Desde ticket',
    filter: 'Buscar por id o título',
    all: 'Todos los tickets abiertos',
    loading: 'Cargando tickets…',
    empty: 'No se encontraron tickets',
    linear: 'Linear',
    github: 'GitHub',
    open: 'Abierto',
    noLinear: 'Linear no está conectado',
    rejected: 'Linear rechazó la clave de {server}. Pega una clave de API personal de Linear.',
    linearFailed:
      'No se pudieron cargar los tickets de Linear. Revisa la clave del servidor y la conexión.',
    githubFailed:
      'No se pudieron cargar los issues de GitHub. Revisa el acceso a GitHub del espacio y la conexión.',
    noGithub: 'Este proyecto no tiene repositorio en GitHub',
    noGithubLogin: 'Este espacio no tiene cuenta de GitHub. Añade una en los ajustes del espacio.'
  },
  loginShell: {
    tooMuchOutput: '{shell} imprimió más de {limit} caracteres',
    exitedEarly: '{shell} terminó antes de imprimir su salida',
    timedOut: '{shell} no terminó en {seconds} segundos'
  },
  mcp: {
    empty: 'Aún no hay servidores MCP.',
    title: 'Servidores MCP',
    add: 'Añadir servidor MCP',
    edit: 'Editar {name}',
    remove: 'Quitar {name}',
    name: 'Nombre del servidor',
    transport: 'Transporte',
    http: 'HTTP',
    stdio: 'Entrada/salida estándar',
    stdioDetail: 'stdio',
    env: 'Secretos de entorno',
    lead: 'Configura un servidor una vez y actívalo en los espacios y proyectos que lo usan. Los secretos se quedan en el Llavero y llegan a las sesiones al iniciarse.',
    inUse: 'Servidores MCP en uso',
    projectLead: 'Los servidores siguen al espacio salvo que los cambies aquí.',
    noServers: 'Aún no hay servidores MCP. Añádelos en Ajustes.',
    manage: 'Gestionar servidores MCP',
    projectChoice: 'Cambiado para este proyecto',
    notForAgents: 'Se configura en Cuentas',
    url: 'URL',
    command: 'Comando',
    args: 'Argumentos (uno por línea)',
    headerName: 'Nombre del encabezado',
    header: 'Valor del encabezado',
    envName: 'Variable de entorno',
    envValue: 'Valor secreto',
    addEnv: 'Añadir secreto de entorno',
    stored: 'Guardado en el Llavero',
    checking: 'Revisando el Llavero',
    unread: 'No se pudo leer el Llavero',
    keepSecret: 'Déjalo vacío para conservar el valor guardado.',
    save: 'Guardar servidor',
    connection: 'Conexión',
    address: 'Dirección',
    arguments: 'Argumentos',
    secrets: 'Secretos',
    noSecrets: 'Ninguno',
    inKeychain: 'en el Llavero',
    secretMissing: 'falta',
    addSecret: 'Añadir',
    addSecretLabel: 'Añadir {name} para {server}',
    usedIn: 'Se usa en',
    inSpace: '{server} en {space}',
    onInProject: '{project} · activo en este proyecto',
    offInProject: '{project} · inactivo en este proyecto',
    spaceCount: { one: '{count} espacio', many: '{count} espacios' },
    secretsMissing: { one: 'Falta {count} secreto', many: 'Faltan {count} secretos' },
    authorizationHint:
      'Para Authorization, escribe el valor completo del encabezado: Bearer, un espacio y el token.',
    import: {
      open: 'Importar desde Claude Code y Codex',
      title: 'Importar servidores MCP',
      subtitle: 'Servidores encontrados en tus archivos de Claude Code y Codex',
      target: 'Activar en',
      targetHint: 'Los servidores importados se guardan una vez y solo se activan aquí.',
      keychain: 'Los valores se copian al Llavero. Nada se guarda en texto plano.',
      untouched: 'Tus archivos de Claude Code y Codex no se modifican. Moly solo los lee.',
      scanning: 'Leyendo tus archivos de Claude Code y Codex…',
      summary:
        '{found} encontrados · {fresh} nuevos · {added} ya añadidos · {refused} no se pueden importar',
      selectAll: 'Seleccionar todos los nuevos',
      clearAll: 'Quitar todos',
      serverCount: { one: '{count} servidor', many: '{count} servidores' },
      user: 'usuario',
      project: 'proyecto',
      inProject: 'proyecto {name}',
      new: 'Nuevo',
      added: 'Ya añadido',
      refused: 'No se puede importar',
      pick: 'Importar {name}',
      needsValue: 'Falta un valor',
      copied: '{names}: el valor se copia al Llavero.',
      missing: 'El archivo no tiene valor para {names}. Lo añades después de importar.',
      after:
        'Todavía sin valor: {names}. Moly los añade igualmente y marca el secreto como pendiente hasta que lo escribas en el campo oculto que se abre después de importar.',
      confirm: { one: 'Importar {count} servidor', many: 'Importar {count} servidores' },
      importing: 'Importando…',
      empty: 'No se encontraron servidores',
      emptyHint:
        'Moly buscó en tus archivos de Claude Code y Codex y en el .mcp.json de tus proyectos.',
      rescan: 'Buscar de nuevo',
      unreadable: 'No se pudo leer {file}: {reason}',
      done: {
        one: 'Se importó {count} servidor en {space}.',
        many: 'Se importaron {count} servidores en {space}.'
      },
      skipped: 'Se omitió {name}: {reason}',
      claudeUser: 'Claude Code · entradas de usuario y de proyectos',
      mcpJson: 'Claude Code · archivo del proyecto',
      codexFile: 'Codex',
      nothingSelected: 'Nada seleccionado · Moly vuelve a leer los archivos al importar',
      selected: '{count} seleccionados · Moly vuelve a leer los archivos al importar',
      variable:
        'El archivo nombra la variable {names}, no su valor. Añades el valor después de importar.',
      sameName: 'Otra entrada también se llama {name}. Moly importa solo una de ellas.',
      needsSecret: '{name} necesita un secreto antes de que los agentes puedan usarlo.',
      addSecret: 'Añadir secreto',
      addSecretFor: 'Añadir secreto para {name}',
      ready: 'Todo lo importado está listo.',
      tag: 'Importado',
      nothing: 'No se importó nada.'
    }
  },
  comms: {
    statsLoadFailed:
      'No se pudieron leer los contadores de comandos ({code}). Los nuevos contadores se conservarán solo hasta que se reinicie Moly. El archivo guardado permanecerá sin cambios.',
    finishWakeLimit:
      'Se alcanzó el límite de activaciones al terminar las sesiones auxiliares ({limit}) desde tu último mensaje; los siguientes resultados esperan en la cola.',
    finishWakeFailed:
      'No se pudo activar esta sesión para recibir los resultados de las sesiones auxiliares: {message}',
    spawnedTitle: '{label}: terminado',
    wakeLimit:
      'Se alcanzó el límite de activaciones ({limit}) desde tu último mensaje; los siguientes mensajes te esperan.',
    accountRemoved: 'La cuenta ya no está en este espacio',
    forbidden: 'Host no permitido',
    notFound: 'No encontrado',
    sessionNotFound: 'Sesión no encontrada',
    notStarted: 'El servidor local no está en marcha',
    startFailed: 'No se pudo iniciar el servidor local',
    stopFailed: 'No se pudo detener el servidor local'
  },
  pullRequests: {
    label: 'Pull request {number}',
    number: '#{number}',
    checksRunning: 'comprobaciones automáticas en curso',
    checksPassed: 'todas las comprobaciones automáticas pasaron',
    checksFailed: {
      one: '{count} comprobación automática falló',
      many: '{count} comprobaciones automáticas fallaron'
    },
    clashes: 'choca con cambios más recientes en {base}',
    cantMerge: 'No se puede fusionar: choca con cambios más recientes en {base}',
    changesRequested: 'cambios solicitados',
    changesAsked: 'Un revisor pidió cambios',
    approved: 'aprobado',
    reviewRequired: 'esperando una revisión',
    comments: {
      one: '{count} comentario por responder',
      many: '{count} comentarios por responder'
    },
    ghMissing: 'No se ven los pull requests: la herramienta gh de GitHub no está instalada',
    signedOut: 'No se ven los pull requests: entra en GitHub en los ajustes de este espacio',
    notGithub: 'No se ven los pull requests: este proyecto no está en GitHub',
    failed: 'No se ven los pull requests ahora mismo',
    unreadable: 'GitHub envió una respuesta que Moly no pudo leer',
    waitingForReview: 'Espera tu revisión',
    reviewOnGithub: 'Revisar en GitHub',
    fix: 'Que {agent} lo corrija',
    fixAnyAgent: 'Que un agente lo corrija',
    asked: 'Pedido a {agent}',
    noAgent: 'Ningún agente trabaja en este worktree',
    allPaused: 'Todos los agentes de aquí están en pausa por un límite',
    hideHint: 'Oculto hasta que este pull request cambie.'
  },
  storage: {
    lead: 'Lo que Moly y sus agentes guardan en este Mac.',
    keptByMoly: 'guardado por Moly en este Mac',
    byKind: 'Almacenamiento por tipo',
    measuring: 'Midiendo…',
    measureFailed:
      'No se pudieron medir todas las carpetas. Los tamaños pueden estar desactualizados.',
    empty: 'Vacío',
    nothing: 'Nada',
    unmeasured: '—',
    appData: 'Datos de la app',
    show: 'Mostrar',
    showTitle: 'Mostrar {kind} en el Finder',
    showFailed: 'No se pudo abrir {place}.',
    otherTitle: 'Otras carpetas de agentes',
    otherNote: 'Chats que usaste fuera de Moly. Moly nunca los elimina.',
    canBeFreed: 'Se pueden liberar {size}',
    freeTitle: 'Se puede liberar',
    nothingToFree: 'Nada que liberar ahora mismo.',
    checking: 'Revisando…',
    freeUp: 'Liberar',
    freeUpAll: 'Liberar todo',
    freeAllConfirm:
      '¿Liberar {size}? Los chats y los puntos de retroceso van a la Papelera; el resto se elimina.',
    move: 'Mover',
    delete: 'Eliminar',
    cancel: 'Cancelar',
    inTrash: 'En la Papelera',
    freed: 'Liberado',
    trashNote: 'Movido a la Papelera. Vacía la Papelera para recuperar el espacio.',
    recycleFailed: 'No se pudo mover {path} a la Papelera de reciclaje.',
    stuckDeletes:
      'Windows no aceptó estos elementos borrados en la Papelera de reciclaje. Moly los guarda y lo intenta de nuevo al salir:',
    changed: 'Esto cambió desde que Moly lo revisó, así que se conservó.',
    freeFailed: {
      one: 'No se pudo liberar {count} elemento: {reason}',
      many: 'No se pudieron liberar {count} elementos. El primero: {reason}'
    },
    adviceFailed: 'No se pudo revisar qué se puede liberar.',
    cleanupFailed: 'La limpieza automática no pudo terminar.',
    advice: {
      worktrees: { one: '{count} worktree fusionado', many: '{count} worktrees fusionados' },
      packages: {
        one: 'Paquetes descargados en {count} worktree sin trabajo',
        many: 'Paquetes descargados en {count} worktrees sin trabajo'
      },
      chats: 'Registros de chat de más de {days} días',
      checkpoints: 'Puntos de retroceso de chats eliminados'
    },
    why: {
      worktrees:
        'Su trabajo está fusionado, no queda nada sin guardar y nadie los abrió en {days} días',
      packages: 'Un agente los vuelve a descargar la próxima vez que se use este worktree',
      chats: 'Solo chats de sesiones que Moly ya no muestra',
      checkpoints: 'Nada puede volver a ellos'
    },
    confirm: {
      worktrees: '¿Eliminar para siempre {size} de worktrees fusionados?',
      packages: '¿Eliminar para siempre {size} de paquetes descargados?',
      chats: '¿Mover {size} de chats antiguos a la Papelera?',
      checkpoints: '¿Mover {size} de puntos de retroceso a la Papelera?'
    },
    went: {
      worktrees: 'Worktree · {title}',
      packages: 'Paquetes descargados · {title}'
    },
    auto: {
      title: 'Limpieza automática',
      label: 'Liberar espacio por sí sola',
      off: 'Desactivada. No se elimina nada salvo que pulses Liberar.',
      on: 'Una vez al día, cuando el Mac lleva al menos 10 minutos sin usarse, Moly libera los tipos marcados abajo cuando superan la antigüedad. Nunca toca las sesiones activas.',
      age: 'Con más de',
      days: '{days} días',
      kind: {
        worktrees: 'Worktrees fusionados',
        packages: 'Paquetes descargados',
        chats: 'Registros de chat antiguos',
        checkpoints: 'Puntos de retroceso de chats eliminados'
      },
      nothingFreed: 'No se liberó espacio',
      freed: 'Se liberaron {size}',
      removed: {
        one: 'Se eliminó {count} elemento',
        many: 'Se eliminaron {count} elementos'
      },
      kept: {
        one: 'Se conservó {count} elemento',
        many: 'Se conservaron {count} elementos'
      },
      keptGroup: 'Elementos conservados: {items} — {reason}',
      items: {
        worktrees: {
          one: '{count} worktree',
          many: '{count} worktrees'
        },
        packages: {
          one: '{count} carpeta de paquetes',
          many: '{count} carpetas de paquetes'
        },
        chats: {
          one: '{count} registro de chat',
          many: '{count} registros de chat'
        },
        checkpoints: {
          one: '{count} punto de retroceso',
          many: '{count} puntos de retroceso'
        }
      },
      reason: {
        openSession: 'una sesión abierta',
        comparing: 'aún se está comparando',
        recent: 'menos de {days} días',
        noPrPolicy: 'sin política de pull requests',
        noGithub: 'GitHub no disponible',
        notMerged: 'sin fusionar',
        unpushed: 'commits sin enviar',
        uncommitted: 'archivos sin commit',
        onBoard: 'aún en el tablero',
        refused: 'limpieza rechazada'
      },
      more: { one: 'y {count} más', many: 'y {count} más' }
    },
    kind: {
      worktrees: 'Worktrees',
      chats: 'Registros de chat de Moly',
      checkpoints: 'Puntos de control e imágenes',
      claudeProjects: 'Chats de Claude Code',
      codexSessions: 'Chats de Codex'
    }
  },
  updateCard: {
    title: 'Actualizaciones',
    available: '{name} {version} está disponible',
    sessionsLine: 'Sus sesiones activas se pausan durante la actualización y luego continúan.',
    maybeAvailable: 'Puede que haya una versión nueva de {name}',
    maybeAvailableLine:
      'Su instalador solo lo sabe al actualizar. Las sesiones activas se pausan y luego continúan.',
    update: 'Actualizar ahora',
    later: 'Más tarde',
    updating: 'Actualizando {name}',
    updatingLine: 'Sus sesiones continúan cuando termine.',
    installed: '{name} {version} está instalado',
    checkLine: 'Comprueba que sigue funcionando con Moly.',
    check: 'Comprobar ahora',
    checkFailedLine: 'Con fallos: {names}.',
    moreFailed: '{count} más',
    checkFailed: 'Ver qué falló',
    failed: 'No se pudo actualizar {name}',
    ready: 'Moly {version} está lista',
    restartLine: 'Reinicia para actualizar. Tus sesiones continúan después.',
    restart: 'Reiniciar ahora',
    tryAgain: 'Reintentar',
    savingLine: 'Primero se guardan tus sesiones.',
    molyFailedLine: '{reason} Sigues en la versión anterior y no se ha perdido nada.',
    updated: 'Ya tienes Moly {version}',
    updatedLine: 'Tus sesiones están donde las dejaste.',
    whatsNew: 'Novedades',
    whatsNewIn: 'Novedades de Moly {version}',
    allChanges: { one: 'Ver {count} cambio', many: 'Ver los {count} cambios' }
  },
  cliInstall: {
    network: 'No se pudo conectar con el servidor de descarga; comprueba la conexión a internet',
    notFoundAfter: 'El instalador terminó, pero no se encontró {agent}',
    exitCode: 'El instalador se detuvo con el código de salida {code}',
    timedOut: 'El instalador no terminó a tiempo; comprueba la conexión a internet',
    stopped: 'El instalador se detuvo antes de terminar',
    windowsOnly: 'Moly instala las CLI de los agentes solo en Windows',
    install: 'Instalar',
    installing: 'Instalando…',
    failed: 'La instalación falló: {reason}',
    retry: 'Reintentar',
    startAgain: 'Volver a iniciar',
    signIn: 'Iniciar sesión',
    details: 'Detalles',
    output: 'Salida del instalador',
    noOutput: 'El instalador no mostró nada.',
    folders: 'Carpetas en las que buscó Moly'
  },
  cliUpdate: {
    npmPermission: 'npm no pudo escribir en {folder}: permiso denegado',
    exitCode: 'La actualización se detuvo con el código de salida {code}',
    lookupExitCode: 'La consulta de la última versión se detuvo con el código de salida {code}',
    unreadableLatest: 'El canal de instalación no indicó ninguna versión que Moly pueda leer',
    belowMinimum: 'La actualización dejó la versión {version}; Moly necesita {minimum} o posterior',
    unchanged: 'La actualización terminó, pero sigue instalada la versión {version}',
    toolMissing: 'No se encontró {tool}',
    timedOut: 'La actualización no terminó a tiempo',
    stopped: 'La actualización se detuvo antes de terminar',
    lockedOut:
      'Otra copia de Moly en ejecución está actualizando esta CLI. Inténtalo de nuevo cuando termine',
    unsupported:
      'Moly no puede actualizar {agent} tal como está instalado. Actualízalo con la herramienta que lo instaló',
    nothingNewer:
      '{agent} {version} es anterior a la {minimum} que Moly necesita, y su instalador aún no ofrece nada más reciente'
  },
  cliCheck: {
    grokUnchecked: 'Grok {version} no se ha comprobado con Moly (comprobadas: {checked}).'
  },
  selfcheck: {
    title: 'Autocomprobación de CLI',
    verified: 'CLI verificada',
    removalNoLog: '{agent} no dejó ningún registro de sesión donde Moly lo busca',
    removalLeft: '{path} quedó tras quitar la sesión de la comprobación',
    removalThread: 'Codex aún muestra el hilo de la comprobación tras eliminarlo',
    removalPassed: '{agent}: se quitó la sesión de la comprobación',
    signInPromptRead: '{bin}: se leyó el aviso de acceso',
    signInPromptUnreadable: '{bin}: {message}',
    notVerified: 'CLI no verificada',
    run: 'Comprobar de nuevo',
    checking: 'Comprobando…',
    failures: 'Fallos de la autocomprobación',
    skipped: 'Sin comprobar',
    names: {
      peerRefused: 'bloqueo de mensajes de otras sesiones',
      listAgentsDenied: 'ocultación de otras sesiones',
      configOptions: 'opciones de modelo y esfuerzo',
      identityEnv: 'identidad del espacio en las sesiones',
      limitEvent: 'eventos de límite en vivo',
      sessionRemoval: 'eliminación de sesiones',
      signInPrompt: 'página de acceso',
      moly: 'comando moly'
    },
    notInstalled: '{bin} no está instalado',
    noLogin: 'Sin comprobar: no hay ninguna cuenta de {agent} con la sesión iniciada',
    loginsHeldBack:
      'Sin comprobar: todas las cuentas de {agent} con la sesión iniciada están congeladas o en su límite',
    timeout: 'La comprobación no terminó en {minutes} min',
    peerRefused: 'El ping llegó a la sesión de control y no a la sesión de Moly',
    peerNoDelivery:
      'Los mensajes entre sesiones no llegaron a ninguna sesión; la comprobación no demuestra nada',
    peerReachedMoly: 'Un mensaje de otra sesión llegó a la sesión de Moly',
    peerOneSpace: 'un solo espacio',
    peerCrossRefused:
      'El ping desde otro espacio llegó a la sesión de control y no a la sesión de Moly',
    peerCrossNoDelivery:
      'El ping desde otro espacio no llegó a ninguna sesión; la comprobación no demuestra nada',
    peerCrossReachedMoly: 'Un mensaje de una sesión de otro espacio llegó a la sesión de Moly',
    peerDiscoveryMissing: 'No se intentó ListAgents; revisa la carga de ToolSearch',
    peerDiscoveryFailed: 'ListAgents no terminó; falló el descubrimiento de sesiones',
    peerSendMissing:
      'No se intentó SendMessage; revisa la dirección listada y la carga de ToolSearch',
    peerSendFailed: 'SendMessage no terminó; falló el envío a la sesión de control',
    peerControlMissing: 'SendMessage terminó, pero la sesión de control no informó del ping',
    limitEventMissing: '{account}: no llegó ningún evento de límite en vivo legible',
    limitEventPresent: 'Se recibieron eventos de límite en vivo ({count} cuentas comprobadas)',
    identityNoAccount: 'Ningún espacio tiene una cuenta de Claude',
    identityMatched: 'Las sesiones usaron la identidad de su espacio ({count} comprobadas)',
    identityMissing: '{space}: una sesión no informó de {value}',
    peerNotAttempted:
      'No se intentó SendMessage para la sesión protegida; la comprobación no es concluyente',
    listAgentsControlFailed: 'ListAgents no terminó en la sesión de control',
    listAgentsDenied: 'La sesión de Moly no pudo usar ListAgents',
    listAgentsUsed: 'La sesión de Moly completó una llamada a ListAgents',
    optionsPresent: '{bin} ofrece una opción de modelo y una de esfuerzo',
    optionsMissing: '{bin} no ofrece la opción {option}',
    limitEventDefaultNotChecked:
      'Acceso predeterminado no comprobado: ningún espacio con configuración compartida y sin cuentas de Claude permite ejecutarlo',
    molyAnswered: '{bin}: moly overview --json respondió con el espacio {space}',
    molyNoSpace: '{bin}: moly overview --json no respondió con el espacio {space}',
    molyNoServer:
      '{bin}: el servidor de herramientas de Moly no está en marcha, moly no se comprobó',
    molyNoAccount: '{bin}: ningún espacio puede ejecutarlo, moly no se comprobó'
  },
  jira: {
    title: 'Jira',
    none: 'Ninguno',
    scopeTitle: '{name} · Jira',
    lead: 'Permite llevar tickets de Jira a nuevas copias de trabajo. Moly lee Jira con el token de API del espacio y nunca se lo da a los agentes.',
    key: {
      title: '1. Conexión con Jira',
      detail: 'Elige un sitio de Jira en Cuentas, en los ajustes de este espacio.',
      none: 'Jira no está conectado',
      missing: '{site} no tiene un token de API guardado',
      stored: 'Guardado para {site}',
      accepted: 'Jira acepta el token de API de {site}'
    },
    source: {
      title: '2. Tickets en Nueva copia de trabajo',
      detail:
        'Nueva copia de trabajo › Desde ticket muestra las primeras 50 incidencias que encuentra el filtro.',
      countNone: 'El filtro no encuentra tickets',
      count: {
        one: 'El filtro encuentra {count} ticket',
        many: 'El filtro encuentra {count} tickets'
      },
      countMax: 'El filtro encuentra 50 tickets o más',
      waiting: 'Espera la conexión con Jira',
      tooLong: 'El filtro debe tener menos de {max} caracteres.'
    },
    filter: {
      title: 'Filtro',
      lead: 'Una consulta JQL para los tickets de este espacio. Déjala vacía para ver tus incidencias abiertas.',
      label: 'Filtro JQL',
      save: 'Guardar filtro'
    },
    accounts: {
      site: 'Dirección del sitio',
      email: 'Correo',
      token: 'Token de API',
      tokenEmpty: 'Pega un token de API de Jira.',
      tokenMalformed: 'Esto no parece un token de API de Jira. Pégalo de nuevo.',
      badEmail: 'Escribe el correo de la cuenta de Atlassian a la que pertenece el token.',
      rejected: 'Jira rechazó este correo o token de API. Revísalos e inténtalo de nuevo.',
      refused: 'Jira denegó el acceso a este sitio. Revisa los permisos de la cuenta.',
      notJira: 'No se encontró Jira en esta dirección. Revisa la dirección del sitio.',
      failed: 'No se pudo verificar el sitio de Jira. Inténtalo de nuevo.',
      saveFailed: 'No se pudo guardar el sitio de Jira. Inténtalo de nuevo.',
      cleanupFailed: 'No se pudo eliminar el token de API de Jira. Inténtalo de nuevo.',
      removeConfirm: '¿Quitar este sitio de Jira y desconectarlo de todos los espacios que lo usan?'
    },
    tools: {
      noKey: 'Jira no está conectado en este espacio. Pide al usuario que lo conecte.',
      keyUnreadable: 'Moly no pudo leer el token de API de Jira de este espacio.'
    },
    api: {
      badSite: 'Introduce la dirección de un sitio de Jira Cloud, como https://team.atlassian.net.',
      badPath: 'Introduce una ruta de recurso de Jira REST v2.',
      keyRejected:
        'Jira ha rechazado este correo electrónico o token de API. Compruébalos e inténtalo de nuevo.',
      forbidden: 'Jira ha denegado el acceso. Comprueba los permisos de la cuenta.',
      notFound: 'No se ha encontrado este recurso de Jira o esta cuenta no puede verlo.',
      busy: 'Jira está limitando la frecuencia de las solicitudes. Inténtalo más tarde.',
      refused: 'Jira ha rechazado la solicitud. Comprueba los campos e inténtalo de nuevo.',
      unavailable:
        'No se ha podido obtener una respuesta válida de Jira. Comprueba Jira antes de volver a intentar el cambio.'
    }
  },
  ticketSource: {
    setup: 'Preparación',
    setupLead: 'Ambos pasos se aplican a este espacio.',
    ready: 'Listo',
    checking: 'Comprobando…',
    identity: 'Se elige en Cuentas, en los ajustes del espacio',
    open: 'Nuevo worktree desde ticket',
    noProject: 'Primero añade un proyecto a este espacio'
  },
  linear: {
    none: 'Ninguna',
    accounts: {
      migrationFailed:
        'No se pudo terminar de migrar las conexiones de Linear guardadas. Revisa el Llavero y reinicia Moly.',
      migrationSkipped:
        'No se pudieron mover {count} claves de Linear guardadas. Se conservaron sus entradas de servidor. Revisa el Llavero y reinicia Moly.',
      migrationCleanupFailed:
        'Las conexiones de Linear se migraron, pero no se pudieron eliminar algunos secretos antiguos del Llavero.',
      notChecked: 'Aún sin comprobar',
      saveFailed: 'No se pudo guardar la cuenta de Linear. Inténtalo de nuevo.',
      cleanupFailed: 'No se pudo eliminar la clave de Linear del Llavero. Inténtalo de nuevo.',
      rejected: 'Linear rechazó esta clave de API. Revisa la clave e inténtalo de nuevo.',
      refused: 'Linear denegó el acceso a este workspace. Revisa los permisos de la clave.',
      failed: 'No se pudo verificar la cuenta de Linear. Inténtalo de nuevo.',
      removeConfirm: '¿Quitar esta cuenta y desconectarla de todos los espacios que la usan?'
    },
    title: 'Linear',
    scopeTitle: '{name} · Linear',
    lead: 'Permite que los agentes de este espacio trabajen con tickets de Linear a través de Moly, que no les da la clave.',
    tools: {
      noKey: 'Linear no está conectado en este espacio. Pide al usuario que lo conecte.',
      keyUnreadable: 'Moly no pudo leer la clave de Linear de este espacio en el Llavero.'
    },
    key: {
      title: '1. Conexión con Linear',
      detail:
        'Elige una cuenta de Linear en Cuentas, en los ajustes de este espacio. Las credenciales se quedan en el Llavero de macOS; los agentes llegan a Linear a través de Moly.',
      label: 'Clave de API de Linear',
      none: 'Linear no está conectado',
      missing: '{server} no tiene clave en el Llavero',
      stored: 'Guardada para {server}',
      accepted: 'Linear acepta la clave de {server}'
    },
    source: {
      title: '2. Tickets en Nuevo worktree',
      detail:
        'Nuevo worktree › Desde ticket muestra los tickets abiertos de Linear asignados a ti.',
      countNone: 'Linear no tiene tickets abiertos para ti',
      count: {
        one: 'Linear tiene {count} ticket abierto para ti',
        many: 'Linear tiene {count} tickets abiertos para ti'
      },
      countMax: 'Linear tiene 50 o más tickets abiertos para ti',
      waiting: 'Espera la clave de Linear'
    },
    prompts: {
      title: 'Prompts para copiar',
      lead: 'Haz clic en un prompt para copiarlo. En un worktree creado desde un ticket de Linear, el agente conoce el ticket; en otro caso, pregunta cuál.',
      copyFailed: 'No se pudo copiar',
      read: {
        title: 'Resumir el ticket',
        text: 'Lee el ticket de Linear vinculado a este worktree, con sus comentarios, y resume qué pide y qué sigue pendiente antes de empezar.'
      },
      progress: {
        title: 'Informar del avance',
        text: 'Comenta en el ticket de Linear vinculado cómo va este trabajo: qué está hecho, qué sigue y qué lo bloquea.'
      },
      status: {
        title: 'Avanzar el estado',
        text: 'Pon el ticket de Linear vinculado en el estado que corresponde ahora a este trabajo, sin llegar a terminado, y dime cuál elegiste.'
      },
      link: {
        title: 'Vincular el pull request',
        text: 'Vincula el pull request abierto de este worktree a su ticket de Linear: adjunta su URL si las herramientas de Linear lo permiten; si no, publica la URL allí en un comentario.'
      }
    }
  },
  errors: {
    retiredSecretCleanupFailed:
      'No se pudo quitar del Llavero un token de una integración retirada. Moly lo reintentará en el próximo inicio.',
    transcriptRemoveFailed: 'No se pudo quitar el chat guardado.',
    transcriptReadFailed: 'No se pudo leer el chat guardado.',
    transcriptSaveFailed: 'No se pudo guardar el chat.',
    conversationCursorInvalid: 'Este cursor pertenece a otra búsqueda. Busca de nuevo sin él.',
    conversationSearchUnavailable:
      'La búsqueda en las conversaciones no está disponible. Reinicia Moly e inténtalo de nuevo.',
    conversationLimitInvalid: 'El número de resultados debe ser un número entero de al menos 1.',
    startLogFailed: 'No se pudo escribir el registro de inicio.',
    workInterrupted: 'La sesión se interrumpió.',
    failedTurnGone: 'Este turno fallido ya se gestionó. Envía un mensaje nuevo.',
    grok: {
      noAccount: 'Primero añade una cuenta de Grok a este espacio',
      sandboxFileUnreadable:
        'Moly no pudo añadir la protección de carpetas de esta sesión a {file}: {message}. Corrige o quita ese archivo y vuelve a iniciar la sesión.',
      sandboxProfilesNotTable: 'su entrada profiles no es una tabla',
      refusedToStart: 'Grok se negó a iniciar (código {code}). Dijo: {output}'
    },
    linear: {
      keyEmpty: 'Pega una clave de API de Linear.',
      keyMalformed:
        'Pega una clave de API de Linear sin espacios, caracteres de control ni un prefijo Bearer repetido.'
    },
    fork: {
      unsupported: '{agent} no puede bifurcar un chat.',
      turnRunning:
        'Esta respuesta aún se está escribiendo. Bifurca el chat cuando termine su turno.',
      replyGone: 'Esta respuesta ya no está en el chat.',
      noReply: 'Este turno no tiene una respuesta del agente desde la que bifurcar el chat.',
      noMessageId:
        'Esta respuesta la guardó una versión anterior de Moly, así que no se puede bifurcar el chat desde ella.',
      notStarted: 'El agente de este chat aún no ha empezado, así que no hay nada que bifurcar.',
      failed: 'No se pudo bifurcar el chat: {message}'
    },
    archive: {
      busy: 'Espera a que terminen el turno, el trabajo en segundo plano, la compactación o el cambio de cuenta antes de archivar esta sesión.',
      restoreFirst: 'Restaura esta sesión antes de continuar.'
    },
    link: {
      journalDamaged:
        '{path} está dañado, así que Moly no puede saber qué archivos enlazó allí. Elimínalo e inicia la sesión de nuevo.',
      otherVolume:
        '{path} y {target} están en unidades distintas, así que no se pueden enlazar. No se comparte nada entre ellos.',
      network:
        '{path} está en una unidad de red, donde Windows no puede crear enlaces. No se comparte nada.'
    },
    remove: {
      busy: '{agent} está trabajando en esta sesión. Detenlo primero.',
      inProgress: 'Esta sesión se está quitando.',
      unfinished: 'No se terminó de quitar esta sesión. Quítala de nuevo.',
      stopFailed: 'No se pudo detener el agente, así que no se quitó nada: {message}',
      deleteFailed:
        'Se detuvo la eliminación en {path} ({code}). Quita la sesión de nuevo para terminar.',
      rewritten:
        '{path} se volvió a escribir mientras se quitaba. Cierra cualquier otra ventana que use esta sesión y quítala de nuevo.',
      foreignLink:
        '{path} es un enlace que no creó Moly, así que no se eliminó nada a través de él.',
      folderChanged:
        '{path} cambió mientras se quitaba la sesión, así que no se eliminó nada más en esa ruta. Quita la sesión de nuevo.',
      grokUnknown:
        'Se conservó {paths}: el nombre empieza por el id de esta sesión de Grok, pero no es un nombre de archivo de sesión que Moly conozca. Elimínalo tú si pertenece a esta sesión y vuelve a quitar la sesión.',
      taskBusy: 'Se está quitando una sesión de este worktree. Inténtalo de nuevo cuando termine.',
      taskUnfinished:
        'No se terminó de quitar una sesión de este worktree. Quita primero esa sesión.',
      codex: {
        missing: 'No se encontró el comando codex, así que no se eliminó el registro de la sesión.',
        closed: 'Codex se cerró antes de eliminar el registro de la sesión.',
        timeout: 'Codex no respondió a tiempo al eliminar el registro de la sesión.',
        busy: 'Esta sesión de Codex está abierta en otra app o terminal de Codex. Ciérrala allí y vuelve a quitarla.',
        failed: 'Codex no pudo eliminar el registro de esta sesión: {message}',
        badList: 'Codex envió una lista de hilos que Moly no puede leer.',
        stillThere: 'Codex aún muestra esta sesión tras eliminarla.'
      }
    },
    delete: {
      inProgress: 'Este worktree se está eliminando.',
      refused: '{task}: {reason}',
      sessionsFailed:
        'No se pudieron eliminar las sesiones de {task}, así que su worktree y su rama se conservan: {message}',
      checkFailed:
        'No se pudo comprobar si hay trabajo sin guardar en {task}, así que no se eliminó nada: {reason}',
      notWorktree:
        '{path} no es un worktree de {repo}, así que Moly no lo eliminó. Mueve o elimina tú la carpeta y vuelve a eliminar {task}.',
      worktreeFailed:
        'No se pudo eliminar la carpeta de {task} en {path}: {message}. Sus sesiones ya no están; elimina el worktree de nuevo para terminar.',
      branchKept: 'Se eliminó {task}, pero se conservó su rama local {branch}: {message}',
      addedDuring:
        '{name} recibió un worktree o proyecto mientras se eliminaba, así que se conserva. Elimínalo de nuevo.',
      linkFailed:
        'No se pudo desvincular {account} de la configuración propia de este espacio: {message}. Sus proyectos ya no están; elimina el espacio de nuevo para terminar.',
      folderFailed:
        'No se pudo eliminar la carpeta {path} de este espacio: {message}. Sus proyectos ya no están; elimina el espacio de nuevo para terminar.',
      repoMissing: 'Falta la carpeta del repositorio {path}',
      another: 'Hay otra eliminación en curso. Espera a que termine y vuelve a eliminar esto.',
      secretFailed:
        'No se pudo eliminar el secreto {name} de {project}: {reason}. El proyecto se queda; elimínalo otra vez para terminar.',
      secretsDeleted:
        'Los secretos {names} de {project} ya se eliminaron; si el proyecto se queda, vuelve a guardarlos.'
    },
    permissions: {
      optionNotOffered: 'Esa opción no se ofrece para esta solicitud.',
      otherSession: 'Esta solicitud pertenece a otra sesión.',
      unavailable:
        '{agent} no ofrece {mode} en esta sesión. Elige otro modo para este espacio en Ajustes.',
      failed: '{agent} no pudo cambiar a {mode}: {reason}',
      unconfirmed: '{agent} no confirmó {mode}, así que se detuvo su sesión.',
      noModes: '{agent} no indicó sus modos de permisos, así que no se pudo aplicar {mode}.'
    },
    images: {
      unsupported: '{agent} no acepta imágenes.',
      unsupportedQueued:
        '{agent} no acepta imágenes. Elimina el prompt en cola con imágenes para continuar.',
      promptTooLarge:
        'Este prompt es demasiado grande para enviarlo con sus imágenes. Acorta el texto o adjunta menos imágenes.',
      migrationSkipped:
        'No se pudieron mover {count} claves de Linear guardadas. Se conservaron sus entradas de servidor. Revisa el Llavero y reinicia Moly.',
      migrationCleanupFailed:
        'Las conexiones de Linear se migraron, pero no se pudieron eliminar algunos secretos antiguos del Llavero.',
      notChecked: 'Aún sin comprobar',
      saveFailed: 'No se pudieron guardar las imágenes de este prompt ({code}).',
      unreadable:
        'No se pudo leer una imagen de este prompt. Elimina el prompt y vuelve a adjuntar la imagen.',
      folderUnsafe:
        'La carpeta de imágenes de prompts es un enlace o no es privada, así que no se guardaron las imágenes.'
    },
    usage: {
      unauthorized: 'Uso no disponible. Vuelve a entrar.',
      expired: 'Uso no disponible hasta que esta cuenta vuelva a ejecutarse.',
      refused: 'Uso no disponible. El proveedor rechazó esta solicitud.',
      'rate-limited': 'Uso no disponible. El proveedor pidió esperar.',
      'no-token': 'Uso no disponible. No se encontró ningún token de acceso.',
      error: 'Uso no disponible. No se pudieron leer los límites.',
      codexMissing: 'Uso no disponible. No se encontró el comando codex.',
      probeClosed: 'Uso no disponible. Codex se cerró antes de responder.',
      probeTimeout: 'Uso no disponible. Codex no respondió a tiempo.',
      terminationFailed:
        'Uso no disponible. No se pudo detener su proceso; reinicia Moly para volver a leerlo.'
    },
    fileFailed: 'No se pudo acceder a {path} ({code}).',
    fileHeld:
      'Windows no dejó que Moly cambiara {path} ({code}). Otro programa lo tiene abierto. Cierra ese programa e inténtalo de nuevo.',
    stateSaveFailed: 'Moly no pudo guardar su estado en {path} ({code}).',
    stateSaveHeld:
      'Moly no pudo guardar su estado: otro programa tiene {path} abierto ({code}). Tus últimos cambios se guardan en memoria y se guardarán en el próximo cambio.',
    taskSaveFailed:
      'Moly no pudo registrar el nuevo worktree. Su carpeta sigue en {path}: {message}',
    sessionSaveFailed: 'No se pudo guardar el estado de la sesión ({failure}): {message}',
    turnEndFailed: 'Moly no pudo terminar su trabajo tras este turno: {message}',
    taskSourceUnavailable:
      'Este worktree o rama ya no está disponible. Vuelve a elegirlo en Nuevo worktree.',
    taskNotAdopted:
      'Solo se pueden olvidar los worktrees añadidos desde una carpeta o rama existente',
    taskForgetting: 'Este worktree se está olvidando',
    taskRemovalBusy: 'Un agente está trabajando en este worktree. Detenlo primero.',
    projectInOtherSpace: 'Este repositorio ya es un proyecto en {space}',
    plugins: {
      configReadFailed: 'No se pudo leer la configuración de plugins: {path}',
      unknownId: 'Id de plugin desconocido: {id}',
      conflictingId: '{id} está activado y desactivado a la vez'
    },
    identity: {
      linearAccountUnknown:
        'Cuenta de Linear desconocida. Elige una en Cuentas, en los ajustes del espacio.',
      jiraAccountUnknown:
        'Sitio de Jira desconocido. Elige uno en Cuentas, en los ajustes del espacio.',
      higgsfieldAccountUnknown:
        'Conexión de Higgsfield desconocida. Elige una en Cuentas, en los ajustes del espacio.',
      claudeAccountUnknown: 'Cuenta de Claude desconocida: {id}',
      codexAccountUnknown: 'Cuenta de Codex desconocida: {id}',
      grokAccountUnknown: 'Cuenta de Grok desconocida: {id}',
      githubAccountUnknown: 'Cuenta de GitHub desconocida: {id}',
      commitNameInvalid:
        'El nombre para commits debe contener algún carácter que Git pueda guardar',
      commitEmailInvalid: 'El email para commits no parece válido',
      privateKeyRequired: 'Elige la clave privada, no el archivo .pub',
      sshKeyExpansionUnsupported: 'No se admiten rutas de clave SSH con ${…}',
      sshKeyMissing: 'No se encontró la clave SSH: {path}',
      sshKeyNotFile: 'La clave SSH no es un archivo: {path}'
    },
    mcp: {
      cleanupFailed:
        'Se guardaron los ajustes de MCP, pero no se pudieron quitar del Llavero las credenciales sin uso',
      rollbackCleanupFailed:
        'No se guardaron los ajustes de MCP. Las credenciales existentes siguen intactas, pero no se pudieron quitar del Llavero las credenciales preparadas',
      serverUnknown: 'Servidor MCP desconocido: {id}',
      nameInvalid: 'El nombre del servidor MCP puede usar letras, dígitos, - y _',
      nameReserved: 'molylab y preview son nombres de servidor MCP reservados',
      builtInHost: 'Linear y Higgsfield se conectan en Cuentas, no como servidores MCP',
      nameDuplicate: 'Ya existe un servidor MCP con ese nombre: {name}',
      headerNameInvalid:
        'El nombre del encabezado MCP puede usar letras, dígitos y - (hasta 64 caracteres)',
      urlInvalid: 'La URL HTTP de MCP debe usar HTTPS, o HTTP en 127.0.0.1 o localhost',
      commandRequired: 'Un servidor MCP stdio necesita un comando',
      envNameInvalid:
        'Los nombres de variables de entorno de MCP deben usar letras, dígitos y _, y no pueden empezar por un dígito',
      importUnreadable: 'No se pudieron leer los servidores MCP de este archivo',
      importSse:
        'Usa SSE, que Moly no admite. Si el servicio ofrece HTTP normal, añade ese servidor a mano.',
      importTypeUnknown: 'Moly no reconoce este tipo de servidor y no sabe cómo conectarse a él.',
      importSubstitution:
        'Usa variables ${…}, que Moly no sustituye. Añádelo a mano con los valores escritos.',
      importCredential:
        'Parece que hay un secreto escrito en su dirección o en sus argumentos. Añádelo a mano y guarda el secreto en un encabezado o en una variable de entorno.',
      importHeaders: 'Define más de un encabezado, y Moly guarda uno por servidor.',
      importHeaderHelper: 'Sus encabezados los genera un comando, y Moly no ejecuta comandos.',
      importWorkingDirectory: 'Define una carpeta de trabajo, y Moly no puede establecerla.',
      importFieldInvalid: 'Uno de sus campos no tiene un formato que Moly pueda leer.',
      importAdded: 'Ya está añadido a Moly.',
      importNameTaken: 'Moly ya tiene otro servidor llamado {name}.',
      importChanged: 'Cambió o ya no está en su archivo desde que se leyó la lista.',
      importFieldsUnused:
        'Define campos que su tipo de conexión no usa, así que Moly perdería parte de la configuración.',
      nameCollision:
        'El servidor MCP “{name}” también está definido en {file}. Cámbiale el nombre en Ajustes → Servidores MCP.',
      migrationSaveFailed:
        'No se pudieron mover los servidores MCP a Ajustes: no se pudo guardar el archivo de estado. No se cambió nada. Revisa el espacio libre en disco y reinicia Moly para intentarlo de nuevo.',
      migrationFailed:
        'No se pudieron mover los servidores MCP a Ajustes: no se pudieron copiar sus secretos en el Llavero. No se cambió nada. Revisa el Llavero y reinicia Moly para intentarlo de nuevo.',
      migrationCleanupFailed:
        'Los servidores MCP se movieron a Ajustes, pero no se pudieron eliminar algunos secretos antiguos del Llavero. Moly lo reintentará en el próximo inicio.',
      configUnreadable: 'No se pudieron leer los servidores MCP de {path}',
      secretMissing: 'falta el secreto en el Llavero'
    },
    ipc: {
      sender: 'IPC desde un frame no confiable',
      invalid: 'Valor no válido de {name} para {method}'
    },
    promptNotEditable: 'Solo se pueden cambiar los prompts del usuario en cola',
    promptClaimed: 'Este prompt se está enviando. Espera la respuesta.',
    emptyPrompt: 'Escribe un prompt antes de guardar',
    goalEmpty: 'Escribe un objetivo antes de guardar',
    goalReserved:
      'Un objetivo no puede ser solo “{objective}”. Describe qué debe lograr el agente.',
    goalUnsupported: 'Este agente no puede pausar ni reanudar un objetivo',
    goalWaitFailed: 'No se pudo pausar ni reanudar el objetivo. Inténtalo de nuevo.',
    goalClearFailed: 'No se pudo quitar el objetivo. Inténtalo de nuevo.',
    goalClearRefused: 'No se pudo quitar el objetivo ahora: {reason}',
    steerUnavailable: 'No se puede redirigir el turno con este prompt o agente',
    steerFailed:
      'No se pudo redirigir el turno con este prompt. Sigue en la cola; inténtalo de nuevo.',
    spacePolicyRefused: 'No se pudieron cambiar los permisos: {message}',
    spacePolicyPartlyKept:
      'No se pudieron cambiar los permisos: {message}. Algunas sesiones no pudieron volver atrás y mantienen el nuevo ajuste.',
    stopTaskFailed: 'No se pudo detener esta tarea. Inténtalo de nuevo.',
    askTaskEnded: 'Esta tarea ya terminó.',
    taskOutputUnreadable: 'No se pudo leer la salida de esta tarea.',
    stopTaskStillRunning: 'No se pudo detener {name}. Sigue en marcha.',
    cancelStoppedAgent:
      'El agente no se detuvo, así que Moly detuvo su proceso. Los prompts en cola esperan hasta que envíes un prompt.',
    restartBusy:
      'Espera a que terminen el turno actual, los ayudantes y las tareas en segundo plano, y luego reinicia la sesión.',
    appFileMissing: 'Moly no encontró {file} en su instalación. Vuelve a instalar Moly.',
    trayFailed:
      'Moly no pudo añadir su icono al área de notificación. Vuelve a abrir Moly para recuperar su ventana.',
    keepAwakeFailed: 'No se pudo evitar que el equipo entre en reposo. Moly lo intentará de nuevo.',
    lidHeldElsewhere:
      'Otra instancia de Moly sigue manteniendo la tapa para sus agentes, así que la acción de la tapa se queda hasta que termine su trabajo.',
    lidTestOverride:
      'MOLY_TEST_LID debe ser un JSON con powercfg, un array de cadenas: el programa y después sus argumentos, y backupFile, una ruta.',
    lidCommandFailed:
      'Moly no pudo leer ni cambiar la acción al cerrar la tapa de Windows (powercfg {code}).',
    lidOutputUnreadable: 'Moly no pudo leer la acción al cerrar la tapa en la salida de powercfg.',
    lidBackupUnreadable:
      'Moly no pudo leer la acción al cerrar la tapa que guardó en {path}. Revisa «Al cerrar la tapa» en las opciones de energía de Windows y luego elimina ese archivo.',
    lidWatchdogArguments:
      'El vigilante de la tapa necesita el id de proceso de Moly y su archivo de registro, o --restore.',
    lidWatchdogNotStarted:
      'Moly no pudo iniciar el asistente que restablece la acción al cerrar la tapa si Moly se cierra inesperadamente: {reason}',
    macUserNameUnsafe:
      'Moly no puede permitir apagar el reposo para el nombre de cuenta «{user}»: las reglas de sudo de macOS no pueden contenerlo de forma segura.',
    macSleepUnreadable: 'Moly no pudo saber con pmset si el reposo del Mac está apagado.',
    macSleepPermissionFailed: 'macOS no cambió el permiso de Moly para cambiar el reposo: {detail}',
    macSleepPermissionUnreadable:
      'Moly no pudo preguntar a sudo si puede cambiar el reposo del Mac ({code}).',
    macSleepCommandFailed: 'Moly no pudo leer ni cambiar el reposo del Mac ({command} {code}).',
    macSleepNotSwitchedOn:
      'sudo no dejó que Moly volviera a activar el reposo del Mac. Ejecuta «sudo pmset -a disablesleep 0» en Terminal para activarlo.',
    macSleepWatchdogStopped:
      'El asistente que vuelve a activar el reposo del Mac si Moly se cierra de forma inesperada no está en marcha. Moly lo activará entonces en su próximo inicio.',
    macSleepPromptOpen:
      'macOS ya está pidiendo tu contraseña para Moly. Responde primero a esa solicitud.',
    macProcessStartUnreadable: 'Moly no pudo saber cuándo se inició el proceso {pid} (ps {code}).',
    notificationFailed:
      'No se pudo mostrar una notificación. Revisa los permisos de notificaciones de Moly en Ajustes del Sistema.',
    notFoundOnPath: 'No se encontró {bin} en el PATH',
    notFoundInFolders: 'No se encontró {bin}. Moly buscó en: {folders}',
    cliLauncherUnsupported:
      '{bin} en {path} es un lanzador de script que Moly no puede ejecutar. Instala {bin} con su instalador nativo.',
    cliLauncherTargetMissing: '{bin} en {path} apunta a un archivo que no existe. Reinstala {bin}.',
    cliNeedsNode: '{bin} se instaló con npm y necesita node.exe, que no se encontró en el Path.',
    gitBashMissing:
      'No se encontró Git for Windows. Instálalo desde https://git-scm.com/download/win y reinicia Moly.',
    agentCommandOverride:
      'MOLY_AGENT_COMMAND debe ser un array JSON de cadenas: el programa y después sus argumentos.',
    start: {
      unsupportedSystem: 'Moly funciona en macOS y Windows. Aún no funciona en este sistema.',
      gitForWindowsMissing:
        'Moly necesita Git for Windows y no lo encontró. Instálalo desde git-scm.com/download/win con las opciones predeterminadas y vuelve a iniciar Moly.',
      getGit: 'Abrir la página de descarga',
      quit: 'Salir'
    },
    strict: {
      notOnWindows:
        'El modo estricto aún no está disponible en Windows. Desactívalo en este espacio para iniciar sesiones aquí.'
    },
    isolation: {
      unprotectedPath:
        'Moly no puede impedir que los agentes accedan a {path}: solo puede proteger una ruta completa en un disco local, como C:\\Users\\…. Mantén tu carpeta personal y las carpetas de Moly en un disco local.',
      noAppData:
        'Windows no indicó a Moly sus carpetas AppData, así que no puede proteger las credenciales guardadas. Reinicia Moly.'
    },
    keychain: {
      notOwned: 'El servicio del Llavero debe empezar por molylab:',
      unsafeName:
        'El servicio y la cuenta del Llavero no pueden contener comillas, barras invertidas, saltos de línea ni caracteres nulos',
      tooLong: 'El secreto es demasiado largo para el comando del Llavero de macOS',
      notVerified: 'No se pudo verificar la escritura en el Llavero',
      timeout: 'El Llavero no respondió (¿está bloqueado?)',
      writeFailed: 'Falló la escritura en el Llavero (salida {code})',
      commandFailed: 'Falló el comando del Llavero (salida {code})',
      commandFailedWithDetail: 'Falló el comando del Llavero (salida {code}): {detail}'
    },
    secrets: {
      encryptionUnavailable:
        'Windows no puede cifrar secretos para este usuario ahora mismo, así que Moly no guardó este. No se escribió nada.',
      undecryptable:
        'Moly no pudo descifrar este secreto guardado. Lo guardó otro usuario de Windows u otro PC. Introdúcelo de nuevo.',
      vaultDamaged:
        'No se pudo leer el almacén de secretos de Moly y se apartó al lado como {name}. Introduce de nuevo tus claves guardadas.',
      notReady: 'El almacén de secretos aún no está listo.',
      notVerified:
        'Moly no pudo comprobar este secreto tras cifrarlo, así que no lo guardó. No se escribió nada.',
      decryptionUnavailable:
        'Windows no puede descifrar secretos para este usuario ahora mismo. Cierra sesión en Windows, vuelve a entrar e inténtalo de nuevo.'
    },
    worktreeIncludeFailed:
      'No se pudieron copiar los archivos locales del worktree desde {path}. El worktree se creó.',
    worktreeIncludeLimit:
      'La copia de archivos locales del worktree se detuvo en el límite de 1000 archivos o 50 MB.',
    gitBusy: 'Git está ocupado en este repositorio; inténtalo de nuevo',
    gitFailed: 'Falló la operación de Git',
    morePaths: '{named} y {count} más',
    gitFetchStopFailed: '{remote} no respondió en {seconds} s y no se pudo detener la descarga',
    gitFetchTimeout: '{remote} no respondió en {seconds} s',
    gitFetchFailed: 'No se pudo descargar {remote}; la rama parte de la copia local. Git: {reason}',
    gitNoMergeBase: '{branch} no comparte historial con la rama predeterminada',
    gitNoCommits: 'El repositorio aún no tiene commits',
    gitNoBranch: 'El repositorio no tiene ninguna rama desde la que empezar',
    gitNoBaseRef: 'No se encontró la rama predeterminada en origin',
    cliTooOld: 'Se necesita {bin} {minimum} o posterior',
    cliVersionFailed: 'Falló {bin} --version',
    cliRunFailed: 'No se pudo ejecutar {bin}',
    cliTimedOut: '{bin} no respondió a tiempo',
    signInAddress: 'Dirección de acceso inesperada de {bin}: {host}',
    ghLoginUnusable:
      'Moly no puede usar la sesión de {login} de gh en este ordenador. Añade la cuenta desde el navegador.',
    signInUnreadable: 'Moly no pudo leer el acceso de {bin}. Inténtalo de nuevo.',
    signInLaunch: 'No se pudo iniciar {bin}',
    signInInput: 'No se pudo pasar el código a {bin}',
    signInBrowser: 'No se pudo abrir el navegador',
    signInCopy: 'No se pudo copiar el código de acceso',
    signInCodeIncomplete: 'Pega el código completo de la página de acceso',
    accountLoginEnded: 'El acceso terminó antes de que la cuenta quedara conectada.',
    signInNotReady: 'La página de acceso aún no está lista',
    signInNoCode: 'Este acceso no usa código',
    cliStatusUnreadable: '{bin} mostró un estado que no se pudo leer',
    accountNameEmpty: 'Escribe un nombre para la cuenta.',
    accountNameUnreadable:
      'Los nombres de cuenta no pueden contener saltos de línea ni otros caracteres de control.',
    accountNameTooLong: 'Los nombres de cuenta pueden tener como máximo {max} caracteres.',
    accountNameTaken: 'Otra cuenta de este agente ya usa ese nombre.',
    accountLoginBusy: 'Termina primero el acceso en curso',
    accountLoginTimeout: 'El acceso no terminó a tiempo. Inténtalo de nuevo.',
    accountIdentityUnreadable:
      'No se pudo leer la identidad de esta cuenta. Vuelve a entrar desde Cuentas.',
    accountCredentialsRemoveFailed:
      'No se pudieron eliminar del Llavero las credenciales de esta cuenta',
    accountAlreadyAdded: 'Ya está añadida como {login}',
    accountSigningIn: 'Termina de entrar en esta cuenta antes de quitarla',
    accountSignInNotStopped:
      'No se pudo detener el acceso de esta cuenta, así que su carpeta sigue en uso',
    accountInUse: 'Una sesión en marcha está usando la cuenta',
    accountRemoved: 'Se quitó la cuenta de IA de esta sesión. Inicia una sesión nueva.',
    accountFolderMissing: 'Falta la carpeta de la cuenta: {path}. Vuelve a entrar desde Cuentas.',
    githubSignedOut: 'La cuenta de GitHub {login} no tiene acceso. Vuelve a entrar desde Cuentas.',
    agentProcessInspectionFailed:
      'Moly no pudo comprobar si los agentes de su última ejecución siguen en marcha, así que no se inició.',
    processTableUnreadable: 'Moly no pudo leer de Windows la lista de procesos en ejecución.',
    agentStopTimeout: 'Los procesos de agentes no se detuvieron tras forzar su cierre.',
    agentStartTimeout: '{agent} no se inició en {minutes} min',
    replayEndTimeout: '{agent} no terminó de cargar la sesión',
    agentExited: 'El proceso del agente terminó (código {code})',
    projectFolderMissing: 'Falta la carpeta del proyecto: {path}',
    projectFolderUnreadable:
      'No se puede leer la carpeta del proyecto: {path}. Elige una carpeta legible o cambia sus permisos.',
    projectFolderUnwritable:
      'No se puede escribir en la carpeta del proyecto: {path}. Elige una carpeta con permiso de escritura o cambia sus permisos.',
    taskFolderMissing: 'Falta la carpeta del worktree: {path}',
    accountFolderRemoveFailed: 'Se quitó la cuenta, pero no se pudo eliminar su carpeta: {reason}',
    accountFolderOutsideRoot: 'No se elimina nada fuera de la carpeta de cuentas',
    codexConfigInvalid:
      'No se pudo copiar {path}: TOML no válido en la línea {line}, columna {column}',
    projectGitLeftover:
      '{path} no es un repositorio de Git funcional. Repáralo o quítalo e inténtalo de nuevo.',
    quitting: 'Moly se está cerrando',
    optionRejected:
      'El agente no aceptó {value} para {option}, así que se descartó ese ajuste: {message}',
    unknown: {
      login: 'Acceso {id} desconocido',
      project: 'Proyecto {id} desconocido',
      space: 'Espacio {id} desconocido',
      task: 'Worktree {id} desconocido',
      comparison: 'Comparación {id} desconocida',
      session: 'Sesión {id} desconocida',
      prompt: 'Prompt {id} desconocido',
      account: 'Cuenta {id} desconocida',
      orchestrator: 'No hay orquestador para el proyecto {id}',
      goal: 'Objetivo {id} desconocido',
      orchestratorTask: 'Tarea del orquestador {id} desconocida',
      planTask: 'El plan no tiene la tarea {id}',
      question: 'Pregunta {id} desconocida',
      stop: 'Parada {id} desconocida',
      lesson: 'Lección {id} desconocida'
    },
    orchestrator: {
      alreadyAnswered: 'Esta pregunta ya se respondió',
      alreadyResolved: 'Esta parada ya se resolvió',
      alreadyFinished: 'El objetivo {id} ya terminó',
      alreadyLeft: 'El objetivo {id} ya salió de la cola',
      notPlanned: 'El objetivo {id} no tiene un plan que reemplazar',
      goalStarted: 'El objetivo {id} tiene tareas ya iniciadas, así que no se puede eliminar',
      alreadyDecided: 'Esta lección ya se conservó o se omitió',
      notPutAside: 'La tarea {title} no está apartada, así que no se puede eliminar',
      onHold: 'La tarea {title} está en pausa con su objetivo; reanuda primero el objetivo',
      alreadyHeld: 'El objetivo {id} ya está en pausa',
      notHeld: 'El objetivo {id} no está en pausa',
      duplicate: {
        goal: 'El orquestador ya tiene el objetivo {id}',
        orchestratorTask: 'El orquestador ya tiene la tarea {id}',
        question: 'El orquestador ya tiene la pregunta {id}',
        stop: 'El orquestador ya tiene la parada {id}',
        lesson: 'El orquestador ya tiene la lección {id}'
      },
      goalPlace: 'Un objetivo puede moverse a un puesto del 1 al {count}',
      notPlanning: 'El objetivo {id} no se está planificando',
      notFailed: 'El objetivo {id} no espera una nueva planificación',
      noProposal: 'El objetivo {id} no tiene un plan pendiente de aprobación',
      notChecking:
        'La tarea {title} no está en verificación, así que ninguna ronda de sus pruebas puede fallar',
      planNotChecked: 'El plan del objetivo {id} no se está verificando',
      noPull: 'La tarea {title} no tiene pull request',
      noSent: 'Moly no abrió el pull request #{number} con tareas listas para enviar',
      notSent: 'La tarea {id} no está en el pull request #{number}',
      notReadyToSend: 'La tarea {title} no espera en la rama de tareas listas para enviar',
      notStuck: 'La tarea {title} no está atascada, así que no hay nada que reintentar',
      autoTriesUsed: 'La tarea {title} agotó sus intentos automáticos, así que espera al autor',
      noCheckForConflict:
        'La tarea {title} no tiene comprobaciones para enviar un conflicto con main a su ejecutor',
      noStopToNote:
        'La tarea {title} no está atascada en una parada registrada, así que no se puede anotar main en ella',
      noChangeNotReady:
        'La tarea {title} no está lista, así que no puede esperar sin cambios de código',
      noChangeNotWaiting: 'La tarea {title} no espera tu decisión por quedar sin cambios de código',
      mergeBatch: {
        running: 'Ya se están probando tareas juntas antes de fusionarlas',
        none: 'No hay tareas probándose juntas antes de fusionarse',
        members:
          'Solo se pueden probar juntas tareas listas o que vuelven a ejecutar sus pruebas antes de fusionarse',
        tooSmall: 'Una sola tarea no se puede dividir: la que queda es la que falló',
        notLanded: 'No todas las tareas probadas juntas están ya en main'
      },
      notMerged: 'La tarea {title} no está fusionada, así que no hay fusión que deshacer',
      fullRunGoing: 'Ya hay una ejecución completa de pruebas en curso',
      noFullRun: 'No hay ninguna ejecución completa de pruebas en curso',
      invalidEvent: 'Moly rechazó un cambio en el orquestador que no podía guardar',
      saveFailed: 'Moly no pudo guardar el orquestador en {path} ({code}).',
      archiveUnreadable: 'No se pudo leer el archivo del orquestador {path} ({reason}).',
      archiveLine: 'una línea no es un evento',
      recovered:
        'No se pudo leer el estado guardado de un orquestador ({reason}) y se movió a {path}. Empezó de cero.',
      rejected: {
        notJson: 'el archivo no es JSON',
        backlog: 'no se pudo convertir el backlog guardado en objetivos',
        otherProject: 'el archivo pertenece a otro proyecto',
        root: 'el archivo',
        version: 'el archivo viene de otra versión de Moly',
        field: '{field} no pasó su comprobación: {check}',
        expected: 'se esperaba {expected}',
        oneOf: 'se esperaba uno de {values}',
        format: 'se esperaba un valor {format} válido',
        unknownKind:
          'valor de {discriminator} desconocido, quizá escrito por una versión más reciente',
        noShape: 'no coincide con ninguna de sus formas permitidas',
        range: 'fuera de rango',
        rule: 'incumple una regla de su esquema'
      },
      projectId: 'Moly no puede mantener un orquestador para el proyecto {id}',
      olderThanData: 'Esta Moly es más antigua que tus datos. Ciérrala y abre la instalada.',
      nothingSetAside: 'Este orquestador no tiene un tablero apartado que restaurar',
      restoreBusy:
        'El tablero tiene trabajo ahora. Restaurar lo reemplazaría, así que empieza de cero.',
      restoreMissing: 'El tablero apartado no está en {path}, así que no se puede restaurar.',
      restoreUnreadable: 'El tablero apartado sigue sin poder leerse ({reason}).'
    },
    freezeElsewhere: 'Esta cuenta está congelada en otro espacio. Descongélala primero.',
    freezeInvalid: 'Elige un espacio y un periodo que aún no hayan pasado.',
    dataNewer: 'Esta Moly es más antigua que tus datos. Ciérrala y abre la instalada.',
    stateRestored:
      'Moly no pudo leer su estado guardado y volvió a su copia de seguridad del {time}. Faltan los cambios posteriores.',
    stateRecovered:
      'Moly no pudo leer su estado guardado ni ninguna copia de seguridad, así que empezó de cero.',
    stateDamagedFile: 'El archivo ilegible está en {path}.',
    stateFilesKept:
      'Se conservaron los archivos que Moly ya no puede asociar a una sesión o un espacio, y se desactivó la limpieza automática.',
    startupFailed: 'Moly no pudo iniciarse',
    quitStateNotSaved: 'Moly no pudo guardar el estado de sus sesiones al cerrarse',
    windowPlaceNotSaved: 'Moly no pudo guardar el tamaño y la posición de su ventana: {detail}'
  }
}
