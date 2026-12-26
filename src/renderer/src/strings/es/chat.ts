import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const chat: Pick<Translation<'es'>, KeysOf<'chat'>> = {
  resumeNotice: {
    continued: {
      one: '{count} sesión continuó {reason}',
      many: '{count} sesiones continuaron {reason}'
    },
    restart: 'tras un reinicio',
    connection: 'al volver la conexión',
    sleep: 'tras la suspensión',
    process: 'tras una interrupción del agente',
    view: 'Ver',
    hide: 'Ocultar',
    close: 'Descartar aviso de continuación'
  },
  preview: {
    desktop: 'Escritorio',
    tablet: 'Tableta',
    phone: 'Teléfono',
    devices: 'Tamaño del dispositivo',
    openInBrowser: 'Abrir en el navegador',
    moreActions: 'Más acciones de vista previa',
    scheme: 'Esquema de color de la página',
    schemeHint:
      'Sustituye las media queries de CSS. No cubre hojas de estilo de otros orígenes, iframes ni listeners de media queries creados antes del cambio.',
    schemeSystem: 'Sistema',
    schemeLight: 'Claro',
    schemeDark: 'Oscuro',
    schemeFailed: 'No se pudo aplicar el esquema de color a esta página',
    schemeUnreadable: 'La página respondió de forma inesperada al cambio de esquema de color',
    browserUrlRefused: 'En el navegador solo se abren páginas http y https',
    deviceClamped: '{device} necesita {width} px; ensancha el panel o usa Ventana completa',
    empty: 'Ninguna página abierta',
    emptyHint:
      'Cuando un agente inicie un servidor de desarrollo, su dirección aparecerá en la barra de arriba.',
    suggestHint: 'El servidor de desarrollo está en {url}.',
    title: 'Vista previa',
    url: 'URL de la vista previa',
    back: 'Atrás',
    forward: 'Adelante',
    reload: 'Recargar',
    close: 'Cerrar vista previa',
    full: 'Ventana completa',
    restore: 'Volver al panel',
    separate: 'Ventana aparte',
    detached: 'Abierta en una ventana aparte',
    dock: 'Traer de vuelta',
    driven: 'La controla {label}',
    openUrl: 'Abrir {url}',
    resize: 'Cambiar tamaño de la vista previa',
    invalidUrl: 'En la vista previa solo se abren páginas http, https y about:',
    captureFailed: 'Falló la captura de la vista previa: la página no generó ningún fotograma',
    loadFailed: 'No se pudo cargar la página de la vista previa',
    downloadBlocked: '{filename} es una descarga, y la vista previa no guarda archivos',
    hostUnavailable: 'La ventana de vista previa no está disponible',
    pageTimeout: 'La página no respondió a tiempo'
  },
  directEdit: {
    notFound: 'No se encontró el elemento en el código fuente',
    ambiguous: 'Más de un elemento del código fuente coincide con este',
    ambiguousClass: 'No se sabe qué clase define esta propiedad',
    unparsable: 'No se pudo analizar el archivo fuente',
    dynamic: 'El elemento tiene atributos o contenido dinámicos',
    shared: 'Componente compartido {component}, {places} lugares',
    sharedUnknown: 'No se pudo saber si {component} es compartido',
    notInTheme: 'El valor elegido está fuera del tema del proyecto',
    inlineOverride: 'Un estilo en línea sustituye esta propiedad',
    conflict: 'Una clase de un lado concreto choca con este cambio',
    summary: {
      one: 'Cambia {count} elemento generado por esta línea',
      many: 'Cambia {count} elementos generados por esta línea'
    },
    unavailable:
      'Elige un solo elemento con una línea de código verificada para editarlo directamente',
    pickAgain: 'La página cambió desde que elegiste el elemento. Elígelo de nuevo.',
    pinGone: 'Se quitó la marca. Marca el elemento de nuevo para editarlo.',
    stale: '{file} cambió desde que elegiste el elemento. Elígelo de nuevo.',
    undoChanged: '{file} cambió después de la edición, así que Deshacer lo sobrescribiría.',
    notText: '{file} no es texto UTF-8, así que no se puede editar directamente',
    noHotReload:
      'Aún no se ha visto una recarga en caliente. Recarga la vista previa para comprobar la edición.',
    nothingToApply: 'Primero elige un valor del tema para aplicarlo',
    nothingToSend: 'Solo se envía al agente una edición que no se puede escribir',
    nothingToUndo: 'No hay ninguna edición que deshacer'
  },
  compact: {
    alreadyCompacting: 'Esta sesión ya está compactando.',
    missingFile: 'No se encontró el archivo de traspaso',
    freshContext: 'Contexto nuevo · mismo worktree, misma cuenta',
    recoveredFresh: 'No se pudo cargar el historial de la sesión. Se continuó en una sesión nueva.',
    historyUnavailable: 'No se pudo cargar el historial de esta sesión: {message}',
    compacting: 'Compactando…',
    more: 'Otras formas de compactar',
    menuLabel: 'Liberar contexto · {agent} al',
    fresh: 'Traspaso a una sesión nueva',
    savedStopped: 'Compactación detenida. El traspaso está guardado en {file}.',
    nativeInterrupted: 'La compactación no terminó. Se continúa con el traspaso guardado.',
    nativeFailed: 'Falló la compactación: {message}. Se continúa con el traspaso guardado.',
    smartHint: '{agent} escribe un traspaso, compacta y continúa en la misma sesión.',
    freshHint:
      '{agent} escribe un archivo de traspaso y continúa en una sesión nueva en este worktree, con la misma cuenta',
    recommended: 'Recomendado',
    nativeHint: '{agent} resume dentro de la misma sesión; pueden perderse detalles.',
    contents:
      'Objetivo, decisiones, estado actual, archivos tocados, hecho y pendiente, próximos pasos, preguntas abiertas, cómo verificar',
    file: 'Archivo de traspaso',
    fileHelp: 'Lo escribe el agente antes de compactar o de pasar a una sesión nueva.',
    kept: 'Se guarda con la sesión.',
    openNext: 'Abrir la sesión más reciente',
    openHistory: 'Abrir sesión archivada de {agent}',
    fallback: 'No se pudo escribir un traspaso; se usó el /compact propio de {agent}.',
    recovered:
      'No se pudo cargar el historial de la sesión. Se continuó en una sesión nueva con el traspaso guardado.',
    invalidFile: 'No es un archivo de traspaso',
    readOnly: 'Esta sesión es historial de solo lectura.',
    native: '/compact propio del agente',
    handover: 'Traspaso del worktree',
    view: 'Ver',
    save: 'Guardar'
  },
  history: {
    mergePending:
      '{count} archivos del historial chocaron con el historial compartido; las copias de esta cuenta se guardan en las carpetas .moly-merge-pending de {path}',
    differentDisks: 'La carpeta de cuentas y el historial compartido están en discos distintos',
    wrongLink: '{dir} está enlazado a {target}, no a {sharedDir}',
    failed:
      'Falló el uso compartido del historial: {message}. Se cancelará el cambio a esta cuenta.',
    unshared: 'El historial de {label} no está compartido',
    notShareable: 'Windows no puede enlazar carpetas en una unidad de red ({path})'
  },
  permissionModes: {
    ask: {
      name: 'Pedir aprobación',
      description: 'Pregunta antes, salvo para leer y lo ya permitido',
      claude:
        'Pregunta antes de cada edición y de cada comando que sus reglas de permisos no permiten. Los comandos que sabe que solo leen, como ls, se ejecutan sin preguntar.',
      codex:
        'Ejecuta los comandos en un sandbox de solo lectura, así que leer no pide permiso, en cualquier parte del disco. Pregunta antes de cada edición, de cada comando que escribe, de los commits de git y del uso de la red.',
      grok: 'Pregunta antes de cada edición de archivo y de cada comando. Las lecturas se ejecutan sin preguntar: Grok no tiene ningún ajuste para pedirlas.'
    },
    'accept-edits': {
      name: 'Aceptar ediciones',
      description: 'Acepta ediciones sin preguntar; las demás acciones siguen sus reglas',
      claude:
        'Acepta sin preguntar las ediciones de archivos, y comandos de archivos como mkdir, mv y rm, en el worktree. Los demás comandos siguen sus reglas de permisos.',
      codex:
        'Ejecuta ediciones y comandos sin preguntar mientras solo escriban en el worktree o en carpetas temporales. Pregunta antes de escribir en otro sitio, commits de git incluidos, y antes de usar la red.',
      grok: 'Acepta sin preguntar las ediciones de archivos en la carpeta del worktree. Pregunta antes de cada comando. Las lecturas se ejecutan sin preguntar.'
    },
    'approve-for-me': {
      name: 'Aprobar por mí',
      description:
        'El revisor del agente decide la mayoría de solicitudes; Codex puede rendirse ante comandos de red bloqueados',
      claude:
        'El revisor de Claude aprueba o bloquea cada acción que pediría permiso, y te pregunta cuando no puede decidir. Donde Claude no puede revisar, la sesión funciona con Aceptar ediciones y explica por qué.',
      codex:
        'Ejecuta ediciones y comandos en el worktree y en carpetas temporales sin revisión. La revisión automática de Codex decide las solicitudes para ir más allá, como un commit; unas pocas aún pueden llegarte. Codex puede rendirse ante comandos que el sandbox bloquea, incluidos los de red, en lugar de enviarlos a revisión. Acceso total deja ejecutar comandos de red, en el mismo sandbox.',
      grok: 'Grok no tiene revisor, así que la sesión funciona con Aceptar ediciones.'
    },
    full: {
      name: 'Acceso total',
      description: 'Nunca pregunta antes de ediciones ni comandos',
      claude:
        'Ejecuta cada edición y cada comando sin preguntar. Moly también aprueba las pocas solicitudes de permiso que Claude aún plantea.',
      codex:
        'Nunca pregunta. Las ediciones y los comandos se ejecutan en un sandbox que solo escribe en el worktree y en carpetas temporales, con acceso a la red.',
      grok: 'Moly aprueba cada solicitud que plantea Grok: comandos y ediciones en cualquier parte del disco.'
    }
  },
  chatText: {
    notice: 'Texto del chat {size}%',
    invalid: 'El tamaño del texto del chat debe ir de {min}% a {max}% en pasos de {step}%.'
  },
  status: {
    agentWorking: 'Agente trabajando',
    backgroundTasks: {
      one: '{count} tarea en segundo plano en curso',
      many: '{count} tareas en segundo plano en curso'
    },
    waiting: 'Te necesita',
    error: 'Error',
    paused: 'En pausa',
    done: 'Hecho',
    running: 'En curso',
    queued: 'En cola',
    idle: 'Sin actividad',
    info: 'Información',
    warning: 'Advertencia',
    disconnected: 'Sin contacto'
  },
  newSession: {
    title: 'Nueva sesión en “{task}”',
    separator: '·'
  },
  queue: {
    title: 'En cola',
    label: 'Prompts en cola',
    edit: 'Editar prompt en cola',
    delete: 'Eliminar prompt en cola',
    up: 'Subir prompt',
    down: 'Bajar prompt',
    drag: 'Arrastra para reordenar el prompt',
    sendNow: 'Enviar ya',
    messageHint: 'Espera tu próximo mensaje',
    steer: 'Dirigir',
    steerHint:
      'Enviar al turno en curso. Claude actúa de inmediato: detiene su paso actual y pasa la herramienta en ejecución a segundo plano, salvo si hay una solicitud de permiso abierta.',
    save: 'Guardar',
    continue: 'Reanudar tras la interrupción',
    spawn: 'Worktree ayudante',
    handoff: 'Traspaso'
  },
  chat: {
    toolRawName: 'Herramienta',
    toolCommands: 'Comandos: {commands}',
    toolInput: 'Entrada',
    toolResult: 'Resultado',
    toolError: 'Error',
    toolSession: 'Sesión',
    toolCalls: 'Llamadas',
    toolLastCall: 'Última llamada de {count}',
    toolNoResult: 'Sin resultado',
    toolTitles: {
      list_sessions: 'Mostró sesiones',
      read_session: 'Leyó la sesión',
      send_message: 'Envió un mensaje a',
      create_task: 'Creó el árbol de trabajo',
      create_session: 'Creó la sesión',
      wait_for_session: 'Esperando a',
      list_skills: 'Mostró habilidades',
      skill_status: 'Leyó el estado de la habilidad',
      request_skill: 'Solicitó la habilidad',
      request_secret: 'Solicitó secretos',
      start_work: 'Inició el trabajo',
      work_built: 'Terminó la implementación',
      report_check: 'Informó de la revisión',
      report_fixes: 'Informó de las correcciones',
      work_status: 'Leyó el estado del trabajo',
      orchestrator_status: 'Leyó el estado del orquestador',
      add_goal: 'Añadió el objetivo',
      reprioritise: 'Cambió la prioridad del objetivo',
      hold_goals: 'Puso objetivos en pausa',
      resume_goals: 'Reanudó objetivos',
      put_aside_task: 'Apartó la tarea',
      cancel_goal: 'Canceló el objetivo',
      delete_goal: 'Eliminó el objetivo',
      resume_task: 'Reanudó la tarea',
      retry_task: 'Reintentó la tarea',
      stop_full_run: 'Detuvo todas las pruebas',
      run_full_run: 'Inició todas las pruebas',
      accept_task: 'Aceptó la tarea',
      explain_goal: 'Explicó el objetivo',
      explain_task: 'Explicó la tarea',
      change_plan: 'Cambió el plan',
      propose_pull_requests: 'Propuso solicitudes de cambios',
      open_pull_requests: 'Abrió solicitudes de cambios',
      merge_pull_request: 'Fusionó la solicitud de cambios',
      fix_pull_request: 'Comenzó a corregir la solicitud de cambios',
      change_setting: 'Cambió el ajuste',
      update_moly: 'Actualizó Moly',
      submit_plan: 'Envió el plan',
      give_to_orchestrator: 'Entregó al orquestador',
      linear_read_issue: 'leyó',
      linear_image: 'leyó la imagen',
      linear_team: 'leyó el equipo',
      linear_find_issues: 'buscó incidencias',
      linear_create_issue: 'creó',
      linear_update_issue: 'actualizó',
      linear_comment: 'comentó en',
      linear_edit_comment: 'editó el comentario',
      linear_delete_comment: 'eliminó el comentario',
      linear_relate: 'relacionó incidencias',
      linear_unrelate: 'eliminó la relación entre incidencias',
      linear_attach_link: 'adjuntó un enlace a',
      moly_search: 'Buscó comandos de Moly',
      moly_read: 'Leyó con un script',
      moly_run: 'Ejecutó un script',
      failed: 'falló'
    },
    find: {
      label: 'Buscar en el chat',
      count: '{current} de {total}',
      none: 'Sin coincidencias',
      previous: 'Coincidencia anterior',
      next: 'Coincidencia siguiente',
      close: 'Cerrar búsqueda'
    },
    fold: {
      earlier: { one: 'Antes · {count} mensaje', many: 'Antes · {count} mensajes' },
      fold: 'Plegar',
      clickToFold: 'Haz clic para plegar',
      range: '{from} – {to}',
      yesterday: 'Ayer',
      events: { one: '{count} evento', many: '{count} eventos' },
      messages: { one: '{count} mensaje', many: '{count} mensajes' },
      stuck: {
        one: '{count} se atascó en verificaciones',
        many: '{count} se atascaron en verificaciones'
      },
      days: { one: '{count} día', many: '{count} días' },
      busiest: 'Día más activo {day}: {count} fusionadas'
    },
    archivedBar: 'Esta sesión está archivada.',
    failed: {
      title: 'No se pudo mostrar este chat',
      body: 'El resto de Moly sigue funcionando. Moly no abrirá este chat por sí sola tras reiniciar.',
      close: 'Cerrar este chat'
    },
    waitingForConnection: 'Esperando conexión',
    connectionRestored: 'Conexión restablecida. El trabajo continuó automáticamente.',
    liveThinking: '{agent} está pensando…',
    liveWriting: 'Escribiendo una respuesta…',
    liveCompacting: 'Compactando…',
    liveSwitching: 'Cambiando a {account}…',
    liveTool: 'Ejecutando: {title}',
    retryRateLimited: 'Límite de uso · reintentando',
    retryBusy: 'Servidor ocupado · reintentando',
    retryReconnecting: 'Conexión con {agent} perdida · reintentando',
    retryCount: '({attempt}/{max})',
    retryTitle: '{label} {count}',
    retryWaited: 'transcurrido {time}',
    reconnecting: 'Reconectando…',
    starting: '{agent} se está iniciando…',
    openImage: 'Abrir imagen',
    image: 'Imagen',
    openVideo: 'Abrir video en grande',
    video: 'Video',
    audio: 'Audio',
    media: {
      kind: { image: 'la imagen', video: 'el video', audio: 'el clip de audio' },
      loading: 'Cargando {kind}…',
      failed: 'No se pudo descargar {kind}.',
      tooLarge: 'Moly no puede guardar {kind}: es demasiado grande.',
      refused: 'Moly solo descarga de Higgsfield, así que no cargó {kind}.',
      unplayable: 'Aquí no se puede mostrar {kind}.'
    },
    copyCode: 'Copiar código',
    copyCodeFailed: 'No se pudo copiar el código',
    highlightFailed: 'No se pudo resaltar el código',
    fileLinkMissing: 'El archivo enlazado no existe',
    openLinkFailed: 'No se pudo abrir el enlace en tu navegador',
    openedUncheckedInBuiltInBrowser:
      'Moly no pudo comprobar {app}, así que el enlace se abrió en {browser}',
    openedInBuiltInBrowser: 'Moly no abre enlaces en {app}, así que este se abrió en {browser}',
    permissionsFallback:
      '{agent} no puede usar {wanted}: {reason}. Esta sesión funciona con {mode}. {modeLine}',
    permissionsReasonModel: 'este modelo no lo admite',
    permissionsReasonUnlisted: 'no se ofrece en esta sesión',
    permissionsReasonGrok: 'no tiene revisor propio',
    permissionsNextTurn: '{agent} pasa a {mode} cuando termine el turno actual.',
    compactStopped: 'Compactación inteligente detenida',
    compactFailed: 'Falló la compactación inteligente',
    compactFallback: 'Compactación inteligente · ejecutando el /compact propio de {agent}…',
    handoverWriting: 'Compactación inteligente · escribiendo el traspaso…',
    handoverWritten: 'Traspaso escrito',
    openNewSession: 'Abrir la sesión nueva',
    continuedHereLine: 'Trabajo continuado en el worktree',
    addedContextLine: 'Moly añadió una nota a tu mensaje',
    continuedLine: 'Continuación de la sesión anterior',
    restartedLine: 'Moly se reinició y pidió continuar',
    reopenedLine: 'Moly se volvió a abrir y pidió continuar',
    switchedLine: 'Moly cambió de cuenta y pidió continuar',
    updatedLine: 'Moly detuvo el agente para una actualización y pidió continuar',
    limitResetLine: 'El límite se restableció y Moly pidió continuar',
    askedToContinueLine: 'Moly pidió continuar',
    waitMovedOnLine: 'Un elemento te espera, así que Moly pidió seguir adelante',
    handoffRequestedLine: 'Moly pidió un traspaso',
    transferRequestedLine: 'Moly pasó el trabajo a este agente',
    adapterNotice: '{title}: {description}',
    tasksStopped: {
      one: 'Detuviste {count} tarea en segundo plano',
      many: 'Detuviste {count} tareas en segundo plano'
    },
    tasksStoppedByAccountSwitch: {
      one: 'Moly detuvo {count} tarea en segundo plano para cambiar de cuenta',
      many: 'Moly detuvo {count} tareas en segundo plano para cambiar de cuenta'
    },
    tasksStoppedByRestart: {
      one: 'Moly se reinició y detuvo {count} tarea en segundo plano',
      many: 'Moly se reinició y detuvo {count} tareas en segundo plano'
    },
    tasksStoppedByUpdate: {
      one: 'Moly detuvo {count} tarea en segundo plano para una actualización',
      many: 'Moly detuvo {count} tareas en segundo plano para una actualización'
    },
    movedToUpdate: 'Esta sesión ahora usa {agent} {version}',
    backgroundStopped: 'Se detuvo: {work}',
    stoppedFromSession: 'Se detuvo desde la sesión “{name}”',
    viewHandover: 'Ver traspaso',
    compactingLine: '{agent} está compactando su contexto.',
    compactLine: 'Se pidió a {agent} un traspaso para que el trabajo continúe.',
    appPrompt: 'envió esto para continuar el trabajo en el worktree',
    handoffAppPrompt: 'envió esto para pedir un traspaso',
    transferAppPrompt: 'envió esto para pasar el trabajo a este agente',
    transcript: 'Conversación',
    copyReply: 'Copiar',
    giveToOrchestrator: 'Dar al orquestador',
    givenToOrchestrator: 'Entregado al orquestador',
    turnDuration: 'tardó {duration}',
    messageDate: '{day} {month}, {time}',
    you: 'Tú',
    askedAbout: 'Preguntaste por “{name}”',
    thinking: 'Pensando',
    fromSession: 'De',
    queuedMessage: '{label} · {text}',
    sessionPreview: '· {text}',
    railSender: 'De {sender}',
    railPlace: '{index} de {count}',
    toolInterrupted: 'Interrumpido',
    steps: { one: '{count} paso', many: '{count} pasos' },
    stepsSummary: '{steps} · {duration}',
    composerLabel: 'Mensaje',
    hiddenRemoved: {
      one: 'Se quitó {count} carácter oculto',
      many: 'Se quitaron {count} caracteres ocultos'
    },
    hiddenKinds: {
      tag: 'etiquetas Unicode',
      direction: 'controles de dirección del texto',
      'zero-width': 'caracteres de ancho cero',
      'variation-selector': 'selectores de variante sueltos',
      control: 'caracteres de control',
      other: 'rellenos invisibles'
    },
    hiddenDismiss: 'Descartar',
    skillMenu: 'Habilidades',
    skillMenuNone: 'Aquí no hay habilidades activadas.',
    skillMenuOpen: 'Abrir este lugar en Habilidades',
    placeholder: 'Responder a {agent}',
    denyPlaceholder: 'Escribe para decirle a {agent} por qué lo deniegas',
    send: 'Enviar',
    stop: 'Detener',
    anotherAgent:
      '{name} también trabaja en la carpeta de este worktree y puede cambiar los mismos archivos.',
    errorTitle: 'Sesión detenida',
    notStartedTitle: '{agent} no se inició',
    failedTurn: {
      resend: { title: 'No entregado a {agent}', action: 'Reenviar', busy: 'Reenviando…' },
      continue: { title: '{agent} se detuvo a mitad', action: 'Continuar', busy: 'Continuando…' }
    },
    copyPath: 'Copiar ruta',
    mcpSkipped: '{name}: {reason} — servidor no iniciado',
    secretMissing: 'Iniciado sin el secreto del proyecto {name}: {reason}',
    secretNoValue: 'no hay valor guardado',
    isolationRefused:
      'Se rechazó “{title}”: toca archivos de acceso o el Llavero, que esta sesión no puede usar',
    outputTruncated: '… salida anterior truncada',
    imagesHidden: '{count} sin mostrar (tipo no admitido o tamaño excesivo)'
  },
  session: {
    defaultName: 'Nueva sesión',
    rename: 'Renombrar sesión',
    nameField: 'Nombre de la sesión',
    clearName: 'Borrar nombre',
    nameTooLong: 'El nombre de una sesión puede tener como máximo {max} caracteres',
    nameUnreadable:
      'El nombre de una sesión no puede contener caracteres de control ni de dirección del texto'
  },
  header: {
    copied: 'Copiado',
    copyFailed: 'No se pudo copiar. Inténtalo de nuevo.',
    context: 'Contexto',
    noContext: '—',
    percent: '{percent}%',
    compact: 'Compactación inteligente',
    acpSession: 'Sesión ACP {id}',
    restart: 'Reiniciar sesión',
    restartTitle: 'Los ajustes cambiaron desde que empezó esta sesión',
    signInWait: 'Esperando el inicio de sesión'
  },
  permission: {
    label: 'Solicitud de permiso',
    title: '{agent} pide permiso',
    runTitle: '{agent} quiere ejecutar un comando',
    sessionAgent: '{session} ({agent})',
    helperTitle: 'El ayudante {helper} pide permiso',
    helperRunTitle: 'El ayudante {helper} quiere ejecutar un comando',
    prompt: '$',
    allow: 'Permitir',
    allowKey: 'A',
    alwaysAllow: {
      claude: 'Permitir siempre {title} en este proyecto',
      codex: 'Permitir siempre {title} en todas las sesiones de Codex',
      grok: 'Permitir siempre {title} en todas las sesiones de Grok'
    },
    alwaysAllowPlain: {
      claude: 'Permitir siempre en este proyecto',
      codex: 'Permitir siempre en todas las sesiones de Codex',
      grok: 'Permitir siempre en todas las sesiones de Grok'
    },
    deny: 'Denegar',
    denyKey: 'D',
    hint: 'o escribe para decirle a {agent} por qué',
    spaceMode: '{space} usa {mode}',
    spaceModeRunning: 'esta sesión funciona con {running}',
    change: 'Cambiar',
    thisSpace: 'Este espacio'
  },
  model: {
    label: 'Modelo y esfuerzo',
    search: 'Buscar modelos',
    noMatch: 'Ningún modelo coincide',
    effort: 'Esfuerzo',
    fast: 'Modo rápido',
    fastUnavailable: 'No disponible para {model}'
  },
  quickReplies: {
    secretRestart: 'El agente hizo una pregunta secreta que debe volver a hacerse.',
    elsewhere: '¿Otra cosa? Escríbela abajo',
    hint: '↑↓ para moverte · Esc para contraer',
    collapse: 'Contraer pregunta',
    summary: {
      one: '{agent} pregunta · {count} opción',
      many: '{agent} pregunta · {count} opciones'
    },
    preparing: 'Preparando respuestas',
    recommended: 'Recomendada',
    secretAnswer: 'Tu próximo mensaje responde a esta pregunta y no se guarda en el historial.',
    stale: 'Esta pregunta ya no espera respuesta.',
    submit: 'Enviar {count}',
    submitNone: 'Enviar'
  },
  images: {
    attach: 'Adjuntar imágenes',
    remove: 'Quitar imagen',
    thumbnail: 'Imagen adjunta',
    chip: 'Imagen #{number}',
    number: '#{number}',
    preparing: 'Preparando imagen',
    count: { one: '{count} imagen', many: '{count} imágenes' },
    answerSent: { one: '{count} imagen enviada', many: '{count} imágenes enviadas' },
    answerSentWhy: 'con tu respuesta',
    answerWaiting: { one: '{count} imagen en espera', many: '{count} imágenes en espera' },
    answerWaitingWhy: 'hasta que termine este turno',
    converting: 'Espera a que las imágenes estén listas y luego envía.',
    unsupportedType: 'Solo se pueden adjuntar imágenes PNG, JPEG, GIF y WebP.',
    unreadable: 'No se pudo leer esta imagen.',
    sourceTooLarge:
      'Esta imagen es demasiado grande para adjuntarla (más de 32 MB o 32 megapíxeles).',
    tooLarge:
      'Esta imagen sigue siendo demasiado grande tras reducirla. Recórtala y adjúntala de nuevo.',
    gifTooLarge:
      'Los GIF se envían sin cambios, así que deben medir como máximo 2000 px por lado y 3,75 MB.',
    tooMany: 'Un mensaje puede llevar como máximo 20 imágenes.',
    messageTooLarge: 'Estas imágenes suman más de 20 MB. Quita algunas y luego envía.',
    offer: {
      title: 'Captura de pantalla en el portapapeles',
      size: '{width} × {height} px',
      attach: 'Adjuntar',
      dismiss: 'No ofrecer esta captura'
    }
  },
  frontend: {
    toggle: 'Frontend',
    title: 'Marcas del frontend',
    select: 'Seleccionar',
    selectHint:
      'Un clic marca un elemento. Mayús+clic añade a la última marca, Mayús+arrastrar marca un área, ↑↓ eligen el padre o el hijo, Enter marca, Esc sale.',
    empty:
      'Aún no hay marcas. Activa Seleccionar para hacer clic en un elemento o Mayús+arrastrar un área, o marca la página entera.',
    pin: 'Marca {n}',
    removePin: 'Quitar marca {n}',
    clear: 'Borrar marcas',
    notOnPage: 'No está en esta página',
    unreadable: 'La página envió una selección que Moly no pudo leer',
    unreadableReply: 'La página envió una respuesta que Moly no pudo leer',
    pageChanged: 'La página cambió antes de responder. Inténtalo de nuevo.',
    pageStalled:
      'La página dejó de responder. Seleccionar volverá a funcionar cuando la página se recargue.',
    tooManyPins: 'Como máximo {max} marcas por worktree',
    tooManyElements: 'Una marca admite como máximo {max} elementos',
    noPreview: 'Primero abre una página en la vista previa',
    findingSource: 'Buscando el código fuente…',
    unverified: '(sin verificar)',
    noSource: 'No se encontró el código fuente. El agente recibe el selector.',
    servedElsewhere: 'Esta página se sirve desde {dir}, no desde este worktree.',
    ambiguousSource: 'Varios archivos coinciden con {path}. El agente recibe el selector.',
    noSourceMap: 'No hay source map en {url}',
    unreadableSourceMap: 'No se pudo leer el source map de {url}',
    sourceStale:
      'La página se recargó antes de encontrar su código fuente. Elige el elemento de nuevo.',
    sharedComponent: 'Componente compartido {component}, {places} lugares',
    sharedUnknown: 'Puede ser un componente compartido; no se pudieron contar sus lugares',
    producers: {
      one: '{count} elemento generado por esta línea',
      many: '{count} elementos generados por esta línea'
    },
    sourceOtherOrigin: 'Moly solo lee código fuente del propio origen de la vista previa',
    sourceTooLarge: '{url} ocupa más de {max} MiB',
    sourceStatus: '{url} respondió {status}',
    sourceTimeout: '{url} no respondió en {seconds} s',
    sourceUnreachable: 'No se pudo llegar a {url}',
    wholePage: 'Página entera',
    areaRow: '{element} · {summary}',
    pageRow: 'Página entera · {route} · {title}',
    pageComponent: 'Componente {component}',
    cropChip: 'Recorte',
    snapshotChip: 'Instantánea',
    cropFailed: 'No se pudo medir el área, así que no tiene recorte',
    cropResized:
      'La vista previa no dejó de cambiar de tamaño, así que el área no tiene recorte. Márcala de nuevo.',
    cropStale: 'La página se recargó antes de hacer el recorte. Márcala de nuevo.',
    captureMissing:
      'La marca {n} no tiene imagen porque falló su captura. Vuelve a marcarla o quítala.',
    freeze: 'Congelar',
    freezeHint:
      'Congela animaciones y estados hover. F lo activa o desactiva mientras Seleccionar o una herramienta de dibujo está activa.',
    notHeld: 'No se pudo congelar: {items}',
    skip: {
      crossOriginStylesheet: {
        one: '{count} hoja de estilo de otro origen',
        many: '{count} hojas de estilo de otros orígenes'
      },
      iframe: { one: '{count} iframe', many: '{count} iframes' },
      hoverRule: { one: '{count} regla hover', many: '{count} reglas hover' },
      timerDrivenAnimation: 'animación por temporizador'
    },
    drawArrow: 'Flecha',
    drawOutline: 'Contorno',
    drawHint: 'Arrastra para dibujar sobre la marca activa. Esc sale.',
    drawOnPin: 'Dibujar sobre la marca {n}',
    drawingsChip: 'Dibujos ×{count}',
    send: 'Enviar',
    sending: 'Enviando…',
    note: 'Nota para la marca {n}',
    notePlaceholder: '¿Qué debe cambiar? Pega o suelta imágenes.',
    tooManyBatchPins: 'Un lote admite hasta {max} marcas',
    tooManyBatchImages: 'Un lote admite hasta {max} imágenes ({count} ahora)',
    pinGone: 'Se quitó una marca antes de enviarla. Envía de nuevo.',
    pinChanged: 'Se editó una marca mientras se enviaba. Envía de nuevo.',
    editWhileSending: 'Las marcas no se pueden editar mientras se envían.',
    nothingToSend: 'Marca algo para enviarlo',
    pinSending: 'Estas marcas ya se están enviando',
    batchTooLarge:
      'Estas marcas describen demasiada parte de la página para un lote. Envía menos a la vez.',
    queuedCount: '{count} en cola',
    replies: 'Respuestas',
    files: { one: '{count} archivo', many: '{count} archivos' },
    revert: 'Revertir',
    revertWith: 'Revertir (incluye cambios de {labels})',
    reverted: 'Revertido',
    tooManyFiles: 'Demasiados archivos para revertir ({count})',
    notCovered: 'Sin cubrir: {paths}',
    noReply: 'Sin respuesta',
    checkpointFailed: 'No se pudo guardar un punto de control antes del lote: {message}',
    revertConflict:
      'Estos archivos cambiaron después del lote, así que no se revirtió nada: {files}',
    interrupted: 'La app se cerró durante este lote',
    turnGone: 'Este lote ya no está en la lista',
    turnNotRevertable: 'Este lote no se puede revertir',
    restoreConflict:
      'Estos archivos cambiaron después de la última respuesta, así que no se restauró nada: {files}',
    nothingToRestore: 'Los archivos ya coinciden con este punto',
    notARestore: 'Esto no es una restauración',
    undoRestoreConflict:
      'Estos archivos cambiaron después de la restauración, así que no se deshizo: {files}',
    consoleErrors: 'Errores de consola',
    consoleEditErrors: 'Errores de consola tras la edición',
    noConsoleErrors: 'No hay errores de consola que enviar',
    sendConsoleErrors: 'Enviar al agente',
    dismissConsoleErrors: 'Descartar'
  },
  rewind: {
    restore: 'Restaurar archivos',
    fork: 'Bifurcar desde aquí',
    files: { one: '{count} archivo', many: '{count} archivos' },
    running: 'En curso. Disponible cuando termine esta respuesta',
    busy: 'La restauración espera a que termine {chats}',
    noPointFailed: 'Sin punto de restauración: {reason}',
    noPointDropped: 'Sin punto de restauración: solo se guardan las últimas {count} respuestas',
    noPointNone: 'No se guardó un punto de restauración para esta respuesta',
    undone: 'Deshecha',
    restoreTitle: '¿Restaurar los archivos a como estaban antes de esta respuesta?',
    undoes: 'Deshace esta respuesta y todas las siguientes',
    edited: 'Vuelve atrás',
    created: 'Se elimina',
    deleted: 'Vuelve',
    more: { one: 'y {count} archivo más', many: 'y {count} archivos más' },
    otherChats: 'También deshace trabajo de {chats}',
    safe: 'Tu historial de git, los cambios preparados y las ramas no se tocan. Moly guarda una copia de seguridad para que puedas deshacerlo.',
    restoreCount: { one: 'Restaurar {count} archivo', many: 'Restaurar {count} archivos' },
    restoring: 'Restaurando…',
    nothing: 'Los archivos ya están como antes de esta respuesta.',
    loading: 'Revisando los archivos…',
    blockedTitle: {
      one: 'No se puede restaurar: cambiaste {count} archivo',
      many: 'No se puede restaurar: cambiaste {count} archivos'
    },
    blockedBody:
      'Editaste estos archivos después de la respuesta, así que volver atrás perdería tus cambios. No se tocó nada.',
    blockedRow: 'Cambiaste este archivo',
    blockedHint: 'Deshaz tu cambio o aparta el archivo y vuelve a intentarlo.',
    blocks: { one: '{count} archivo lo impide', many: '{count} archivos lo impiden' },
    changingFiles: 'Archivos que cambian',
    blockingFiles: 'Archivos que impiden la restauración',
    forkBodyQuote:
      'Abre un chat nuevo junto a este que recuerda la conversación hasta «{quote}». Este chat queda como está.',
    forkName: 'Bifurcación de {name}',
    forkedFrom: 'Bifurcado de «{name}». Ese chat sigue como estaba.',
    newChat: 'Chat nuevo: «{name}»',
    forkTitle: 'Volver a esta respuesta',
    forkBody:
      'Abre un chat nuevo junto a este que recuerda la conversación hasta esta respuesta. Este chat queda como está.',
    withFiles: 'Restaurar también los archivos',
    withFilesOn: 'Activado: los archivos vuelven a como estaban antes de esta respuesta.',
    withFilesOff: 'Desactivado: los archivos se quedan como están.',
    on: 'Sí',
    off: 'No',
    forkCta: 'Bifurcar',
    forkRestoreCta: {
      one: 'Bifurcar y restaurar {count} archivo',
      many: 'Bifurcar y restaurar {count} archivos'
    },
    openFork: 'Abrir el chat nuevo',
    forking: 'Bifurcando…',
    forkedNotRestored: 'El chat nuevo se creó, pero los archivos no se restauraron: {message}',
    restored: 'Los archivos volvieron a como estaban antes de esta respuesta',
    thisReply: 'esta respuesta',
    laterToo: {
      one: 'esta respuesta y {count} posterior',
      many: 'esta respuesta y {count} posteriores'
    },
    undo: 'Deshacer',
    undoing: 'Deshaciendo…'
  },
  folderAccess: {
    refused: 'macOS bloqueó el acceso a tu carpeta {folder}',
    refusedAllFiles: 'macOS bloqueó el acceso total al disco',
    askedAgain:
      'macOS volverá a preguntar la próxima vez que el agente abra tu carpeta {folder}. Haz clic en Permitir.',
    stillRefused:
      'macOS sigue bloqueando el acceso a tu carpeta {folder}. Permítelo en Ajustes del Sistema › Privacidad y seguridad › Archivos y carpetas.',
    openSettings: 'Abrir ajustes',
    askAgain: 'Volver a preguntar',
    openSettingsFailed:
      'No se pudieron abrir los Ajustes del Sistema. Ábrelos desde el menú Apple y ve a Privacidad y seguridad.',
    askAgainFailed:
      'macOS no restableció el acceso a tu carpeta {folder}, así que no volverá a preguntar. Permítelo en Ajustes del Sistema.',
    askAgainNotOffered:
      'Volver a preguntar solo funciona con las carpetas Escritorio, Documentos y Descargas.',
    noticeGone: 'Este aviso ya no está en el chat.',
    folders: {
      Desktop: 'Escritorio',
      Documents: 'Documentos',
      Downloads: 'Descargas'
    }
  }
}
