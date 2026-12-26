import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const orchestrator: Pick<Translation<'es'>, KeysOf<'orchestrator'>> = {
  localMerge: {
    locked: 'El trabajo de esta sesión se está fusionando en la carpeta local',
    pulling: 'Los cambios nuevos de la carpeta local se están incorporando a esta rama',
    notOffered: 'Moly no lleva el trabajo de esta sesión a la carpeta local.',
    askedToCommit: 'Se pidió a {sessions} hacer commit de los archivos aún no guardados en git.',
    nothingToCommit: 'Ya no queda ningún archivo sin commit. Vuelve a intentar la fusión.',
    refused: {
      pullFailed:
        'No se pudieron traer los cambios nuevos de {target} a {branch}: {reason}. No se fusionó nada en la carpeta local.'
    },
    undo: {
      none: 'Moly no ha fusionado este trabajo en la carpeta local, así que no hay nada que deshacer.',
      moved:
        '{target} cambió después de la fusión, así que Moly no puede quitarla. No se cambió nada.',
      failed: 'No se pudo quitar la fusión de {target}: {reason}. No se cambió nada.',
      refused: {
        mainDirty:
          'La carpeta local tiene cambios sin guardar en git. Haz commit de ellos o guárdalos con stash y vuelve a deshacer. No se cambió nada.',
        detached:
          'La carpeta local no está en ninguna rama. Cámbiala a {target} y vuelve a deshacer. No se cambió nada.',
        notOnTarget:
          'La carpeta local está en {current}, no en {target}. Cámbiala a {target} y vuelve a deshacer. No se cambió nada.'
      }
    },
    openFailed: 'No se pudo abrir la carpeta de {project}.',
    patch: {
      title: 'Guardar el trabajo como parche',
      filter: 'Parche',
      empty:
        'La rama {branch} no cambia ningún archivo respecto a {target}, así que no hay parche que guardar.',
      saveFailed: 'No se pudo guardar el parche en {path}: {reason}'
    },
    bar: {
      label: 'Trabajo y carpeta local',
      ahead: {
        one: '{count} commit aún no está en tu carpeta local.',
        many: '{count} commits aún no están en tu carpeta local.'
      },
      merge: 'Fusionar en carpeta local',
      give: 'Dar al orquestador',
      always: 'Fusionar siempre',
      notNow: 'Ahora no',
      merged: 'Fusionado en tu carpeta local.',
      hide: 'Ocultar',
      inFolder: 'Este trabajo ya está en tu carpeta local.',
      undo: 'Deshacer',
      openFolder: 'Abrir carpeta',
      refused: {
        unsaved: {
          one: '{count} archivo de la carpeta local tiene cambios sin guardar en git, así que no se fusionó nada.',
          many: '{count} archivos de la carpeta local tienen cambios sin guardar en git, así que no se fusionó nada.'
        },
        uncommitted: {
          one: '{count} archivo aún no está guardado en git, así que no se fusionó nada.',
          many: '{count} archivos aún no están guardados en git, así que no se fusionó nada.'
        },
        detached:
          'La carpeta local no está en ninguna rama, así que no se fusionó nada. Cámbiala a {target} e inténtalo de nuevo.',
        notOnTarget:
          'La carpeta local está en {current}, no en {target}, así que no se fusionó nada. Cámbiala a {target} e inténtalo de nuevo.',
        untrackedDiffer: {
          one: '{count} archivo fuera de git en la carpeta local difiere de este trabajo, así que no se fusionó nada. Muévelo o elimínalo e inténtalo de nuevo.',
          many: '{count} archivos fuera de git en la carpeta local difieren de este trabajo, así que no se fusionó nada. Muévelos o elimínalos e inténtalo de nuevo.'
        }
      },
      waits: {
        unsaved: {
          one: '{count} archivo de la carpeta local tiene cambios sin guardar en git, así que no se fusionó nada. Se fusionará solo en cuanto se guarden los cambios.',
          many: '{count} archivos de la carpeta local tienen cambios sin guardar en git, así que no se fusionó nada. Se fusionará solo en cuanto se guarden los cambios.'
        },
        uncommitted: {
          one: '{count} archivo aún no está guardado en git, así que no se fusionó nada. Se fusionará solo en cuanto se guarde.',
          many: '{count} archivos aún no están guardados en git, así que no se fusionó nada. Se fusionará solo en cuanto se guarden.'
        },
        detached:
          'La carpeta local no está en ninguna rama, así que no se fusionó nada. Se fusionará solo en cuanto vuelva a {target}.',
        notOnTarget:
          'La carpeta local está en {current}, no en {target}, así que no se fusionó nada. Se fusionará solo en cuanto vuelva a {target}.',
        untrackedDiffer: {
          one: '{count} archivo fuera de git en la carpeta local difiere de este trabajo, así que no se fusionó nada. Se fusionará solo en cuanto se mueva o elimine.',
          many: '{count} archivos fuera de git en la carpeta local difieren de este trabajo, así que no se fusionó nada. Se fusionará solo en cuanto se muevan o eliminen.'
        }
      },
      tryAgain: 'Reintentar',
      clash:
        'Tu carpeta cambió en los mismos lugares que este trabajo. La sesión no pudo combinarlos.',
      fixIt: 'Arreglarlo',
      askToCommit: 'Pedir que haga commit',
      more: 'Más',
      fileCount: { one: '{count} archivo', many: '{count} archivos' },
      given: 'Con el orquestador: número {place} en su cola de fusión.',
      openInOrchestrator: 'Abrir en el orquestador',
      files: 'Archivos',
      showFiles: 'Mostrar archivos',
      hideFiles: 'Ocultar archivos',
      savePatch: 'Guardar como parche'
    },
    fixing: {
      text: 'Arreglando un conflicto con cambios más recientes',
      stop: 'Detener'
    }
  },
  compare: {
    title: 'Comparación',
    taskTitle: '{title} · {agent}',
    held: 'Este trabajo aún se está comparando. Primero elige un resultado o recházalos todos.',
    discarding: 'Este worktree se está eliminando',
    remoteChanged:
      'El remoto de este proyecto se añadió o se quitó desde que empezaron los agentes, así que elegir ahora hace otra cosa. Elige de nuevo para ver qué.',
    notCompared: '{agent} no participa en esta comparación.',
    notReady: '{agent} aún no tiene un resultado que usar.',
    nothingToMerge:
      '{agent} no hizo ningún commit que no esté ya en tu carpeta local, así que no hay nada que fusionar.',
    nothingToKeep: '{agent} no cambió nada, así que no hay nada que conservar.',
    decided: 'Ya decidiste esta comparación.',
    undecided: 'Primero elige un resultado o recházalos todos.',
    discardFailed: 'No se pudo eliminar el worktree de {agent}: {message}',
    cutOff: 'Moly se cerró antes de poder arrancar este agente.',
    overLimit:
      'Tu límite es de {limit} cuentas por comparación. Deja fuera a un agente o súbelo en Ajustes › Comparar agentes.',
    needsPreset:
      'Tus ajustes piden un preajuste de revisión. Elige uno o cámbialo en Ajustes › Comparar agentes.',
    noPresets:
      'Tus ajustes piden un preajuste de revisión y todavía no hay ninguno. Crea uno en Skill Manager o cámbialo en Ajustes › Comparar agentes.',
    start: {
      agents: 'Comparar agentes',
      about:
        'Encarga el mismo trabajo a 2 o 3 agentes, cada uno en su propio worktree. Moly ejecuta las pruebas del proyecto en cada resultado y tú eliges cuál conservar.',
      text: 'Qué construir',
      textPlaceholder: 'Describe el trabajo. Todos los agentes reciben las mismas palabras.',
      choose: 'Agentes (2 o 3)',
      pickMore: 'Elige al menos 2 agentes para comparar.',
      accounts: 'Cuentas',
      accountOf: 'Cuenta para {agent}',
      createsBranches: {
        one: 'Crea {count} rama desde',
        many: 'Crea {count} ramas desde'
      },
      uses: {
        one: 'Usa {count} cuenta de tu límite de {limit}',
        many: 'Usa {count} cuentas de tu límite de {limit}'
      },
      submit: { one: 'Iniciar {count} agente', many: 'Iniciar {count} agentes' }
    },
    settings: {
      title: 'Comparar agentes',
      lead: 'Encarga el mismo trabajo a 2 o 3 agentes y quédate con un resultado. Así empieza una comparación nueva.',
      agents: 'Agentes que comparar',
      agentsLine: 'Una comparación nueva empieza con estos. Elige 2 o 3.',
      noAccount: '{agent} no tiene cuenta, así que la comparación empieza sin él.',
      checks: 'Verificaciones',
      preset: 'Preajuste de revisión',
      presetLine: 'Una comparación nueva empieza con él. Edita los preajustes en Skill Manager.',
      presetGone: 'El preajuste elegido aquí ya no existe. Elige otro.',
      editPresets: 'Editar en Skill Manager',
      needsPreset: 'Usar siempre un preajuste de revisión',
      needsPresetLine:
        'Una comparación solo empieza con un preajuste de revisión, así cada resultado muestra qué encontraron las verificaciones.',
      noPresets: 'Todavía no hay preajustes de revisión. Crea primero uno en Skill Manager.',
      usage: 'Uso',
      maxAccounts: 'Cuentas que puede usar',
      maxAccountsLine:
        'Cada agente trabaja con su propia cuenta. Si cambiar a otra cuenta hiciera que la comparación pasara de este número, el agente espera a que se restablezca su límite.',
      accounts: 'Tus cuentas ahora',
      noAccounts: 'Aún no hay cuentas. Añádelas en Ajustes › Cuentas.'
    },
    comparing: { one: 'Comparando {count} agente', many: 'Comparando {count} agentes' },
    ready: {
      one: '{count} resultado listo para comparar',
      many: '{count} resultados listos para comparar'
    },
    noneReady: 'Ningún agente terminó con un resultado que usar',
    unfinished: 'Tu decisión aún se está aplicando',
    results: 'Comparar resultados',
    open: 'Abrir comparación',
    menu: 'Acciones de la comparación {title}',
    remove: 'Quitar de la lista',
    state: {
      starting: 'Arrancando',
      running: 'Trabajando',
      waiting: 'Te espera',
      paused: 'En pausa',
      finished: 'Terminado',
      stopped: 'Detenido',
      failed: 'Falló',
      removed: 'Eliminado',
      merged: 'Fusionado',
      undone: 'Fusión deshecha',
      kept: 'Conservado',
      discarded: 'Descartado'
    },
    page: {
      intro:
        'Los agentes hacen el mismo trabajo, cada uno en su propio worktree. Lee qué hizo cada uno y elige cuál conservar.',
      rejectAll: 'Rechazar todos',
      workedFor: 'trabajó {time}',
      account: 'con {account}',
      report: 'Qué dice {agent} que hizo',
      noReport: '{agent} no dejó un mensaje final.',
      notDone: '{agent} aún no ha terminado.',
      whyFailed: 'Por qué se detuvo',
      notStarted: 'Moly no pudo arrancar este agente',
      openChat: 'Abrir chat',
      tryIt: 'Probarlo',
      use: 'Usar este',
      stillWorking: 'Podrás usar este resultado cuando {agent} haya trabajado en él y se detenga.',
      deletedNote: 'El worktree, su rama y sus chats están eliminados.',
      kept: 'Fusionado en tu carpeta local.',
      undoneNote: 'La fusión se deshizo. El worktree y su rama siguen aquí.',
      goesOn: 'Sigue como un worktree normal.',
      undo: 'Deshacer esta fusión'
    },
    result: {
      suggested: 'Sugerido',
      why: {
        only: '{agent} es el único con trabajo en commits que pasó una verificación y no falló ninguna. Tú decides.',
        checks: '{agent} pasó más verificaciones. Tú decides.',
        remarks:
          '{agent} pasó tantas verificaciones como cualquier otro y dejó menos observaciones pendientes. Tú decides.'
      },
      changed: 'Qué cambió',
      open: 'Qué queda pendiente',
      saidBy: 'en palabras de {agent}',
      openUnsaid: '{agent} no dijo qué dejó pendiente.',
      files: { one: '{count} archivo cambiado', many: '{count} archivos cambiados' },
      noFiles: 'Ningún commit cambia un archivo.',
      moreFiles: { one: 'Mostrar {count} archivo más', many: 'Mostrar {count} archivos más' },
      unlisted: { one: 'y {count} archivo más', many: 'y {count} archivos más' },
      binary: 'no es texto',
      uncommitted: {
        one: '{count} archivo aún no está guardado en git.',
        many: '{count} archivos aún no están guardados en git.'
      },
      checks: 'Verificaciones',
      noReview: 'No se ejecutó ninguna verificación del preajuste.',
      review: 'Verificación',
      step: {
        passed: 'Pasó',
        'self-check': 'Verificó su propio trabajo',
        skipped: 'Omitida',
        waiting: 'Aún sin hacer'
      },
      stuck: 'Se detuvo antes de acabar',
      remarks: 'Observaciones',
      fixed: { one: '{count} corregida', many: '{count} corregidas' },
      left: { one: '{count} pendiente', many: '{count} pendientes' },
      tests: 'Pruebas',
      testsPassed: { one: '{count} pasó', many: '{count} pasaron' },
      testsFailed: 'Fallaron {failed} de {total}',
      testsAllPassed: 'Pasaron',
      testsBroken: 'Fallaron',
      testsNext: 'Aún sin ejecutar',
      runTests: 'Ejecutar las pruebas otra vez',
      noTests: {
        uncommitted: 'No se ejecutaron pruebas: no todo el trabajo está en commits.',
        noCommand: 'No se ejecutaron pruebas: el proyecto no tiene un comando de pruebas.',
        dependencies: 'No se ejecutaron pruebas: los paquetes del proyecto no están instalados.',
        timedOut: 'Las pruebas no terminaron a tiempo.',
        notStarted: 'No se pudieron iniciar las pruebas.',
        unknown: 'No se ejecutaron pruebas.'
      },
      verdict: {
        passed: { one: '{count} verificación pasó', many: '{count} verificaciones pasaron' },
        failed: { one: '{count} verificación falló', many: '{count} verificaciones fallaron' },
        left: { one: '{count} observación pendiente', many: '{count} observaciones pendientes' },
        waiting: 'Verificaciones sin acabar'
      }
    },
    refused: {
      title: 'El trabajo de {agent} no se fusionó y no se eliminó nada.',
      clash:
        'Tu carpeta cambió en los mismos sitios que el trabajo de {agent}, así que git no puede combinarlos. Elige otro resultado o pide a {agent} en su chat que corrija el conflicto.',
      inFolder: 'Tu carpeta local ya tiene el trabajo de {agent}.',
      retry: 'Reintentar'
    },
    banner: {
      merging: 'Fusionando el resultado de {agent}…',
      discarding: 'Eliminando los worktrees que no conservaste…',
      finish: 'Terminar de eliminar',
      merged: 'El resultado de {agent} está fusionado en tu carpeta local.',
      mergedNote:
        'Los demás worktrees, sus ramas y sus chats están eliminados. Lo que informó cada agente se conserva aquí.',
      asking: 'Pidiendo a {agent} que siga con su rama…',
      kept: 'Conservaste el resultado de {agent}.',
      undone: 'La fusión de {agent} se deshizo.',
      undoneNote:
        'Tu carpeta local está como antes. El worktree de {agent} sigue aquí; los resultados eliminados no vuelven.',
      rejected: 'Rechazaste todos los resultados. No se fusionó nada.',
      rejectedNote:
        'Todos los worktrees, sus ramas y sus chats están eliminados. Lo que informó cada agente se conserva aquí.'
    },
    pick: {
      title: '¿Fusionar el resultado de {agent}?',
      merge: 'Moly fusiona la rama {branch} en tu carpeta local.',
      deletes:
        'Después elimina el worktree, la rama y los chats de todos los demás agentes ({agents}), incluidos los archivos sin commit. No vuelven, ni siquiera al deshacer la fusión.',
      stops: 'Los agentes que siguen trabajando se detienen.',
      refused: 'Si la fusión no se puede hacer, no se elimina nada.',
      confirm: 'Fusionar el resultado de {agent}',
      busy: 'Fusionando…'
    },
    keep: {
      title: '¿Conservar el resultado de {agent}?',
      manual:
        'Moly conserva la rama {branch}. No se sube ni se fusiona nada; eso queda en tus manos.',
      pr: 'Moly conserva la rama {branch} y pide a {agent} que la suba y abra un pull request.',
      'pr-auto':
        'Moly conserva la rama {branch} y pide a {agent} que la suba, abra un pull request y lo fusione cuando pasen sus verificaciones.',
      direct:
        'Moly conserva la rama {branch} y pide a {agent} que la fusione en la rama principal del proyecto y la suba.',
      deletes:
        'Moly elimina el worktree, la rama y los chats de todos los demás agentes ({agents}), incluidos los archivos sin commit. No vuelven.',
      confirm: 'Conservar el resultado de {agent}',
      busy: 'Conservando…'
    },
    reject: {
      title: '¿Rechazar todos los resultados?',
      body: 'No se fusiona nada. Moly elimina todos los worktrees, ramas y chats de esta comparación, incluidos los archivos sin commit. Esto no se puede deshacer.',
      confirm: 'Rechazar todos',
      busy: 'Eliminando…'
    },
    undo: {
      title: '¿Deshacer la fusión de {agent}?',
      body: 'Moly deja tu carpeta local como estaba antes de la fusión. El worktree de {agent} se queda. Los resultados que no conservaste se eliminaron y no vuelven.',
      confirm: 'Deshacer esta fusión',
      busy: 'Deshaciendo…'
    }
  },
  startGate: {
    queued: 'En cola: {reason}',
    notStarted: 'Agente no iniciado: {reason}',
    memoryFull: 'La memoria está al {pct}%.'
  },
  board: {
    title: 'Tablero',
    failed: {
      title: 'No se pudo mostrar el tablero',
      body: 'El resto de Moly sigue funcionando.'
    },
    needYou: '{count} te necesitan',
    countCapped: '{count}+',
    running: '{count} en marcha',
    search: 'Buscar',
    newTask: 'Nuevo worktree',
    needsYou: 'Te necesita',
    nothingNeedsYou: 'Ahora nada te necesita',
    allow: 'Permitir',
    deny: 'Denegar',
    stopped: 'Detenido por un error',
    openSession: 'Abrir {agent}',
    context: 'Contexto al {percent}%',
    runningTitle: 'En marcha',
    nothingRunning: 'No hay nada en marcha. Pulsa {key} para empezar algo.',
    nothingRunningIn: 'No hay nada en marcha en {space}. Pulsa {key} para empezar algo.',
    firstRunTitle: 'Añade un proyecto para empezar',
    firstRunBody:
      'Elige una carpeta de tu Mac y dile a un agente qué construir. Todo lo que te necesite aparecerá aquí.',
    addProjectFolder: 'Añadir carpeta de proyecto',
    bulk: {
      answers: 'Se tomará como la respuesta',
      pick: 'Elegir «{name}» en «{worktree}» para responder a varias sesiones a la vez',
      cannotPick: '«{name}» en «{worktree}» no se puede elegir: {reason}',
      replyTo: { one: 'Responder a {count} sesión', many: 'Responder a {count} sesiones' },
      clear: 'Borrar',
      clearKey: 'Esc borra',
      failure: 'No enviado a «{name}»: {message}',
      to: { one: 'Para {count} sesión', many: 'Para {count} sesiones' },
      message: 'Responder a todas las sesiones',
      placeholder: 'Escribe una respuesta para todas las sesiones de arriba',
      send: 'Enviar',
      sending: 'Enviando…',
      sendKey: 'Enter envía · Shift+Enter añade una línea',
      remove: 'Quitar «{name}» en «{worktree}»',
      partial:
        'Enviado a {sent} de {total}. No se envió a las sesiones de abajo; tu texto se conserva.',
      reason: {
        gone: 'Ya no está disponible',
        removing: 'Se está eliminando',
        checker: 'Hace una revisión para otra sesión',
        led: 'La dirige el orquestador'
      }
    }
  },
  needsYou: {
    allowKey: 'Y',
    denyKey: 'N',
    openChat: 'Abrir chat',
    helper: 'Ayudante {helper}',
    denyReason: 'Por qué lo deniegas',
    denyWithReason: 'Denegar con este motivo',
    denyWithoutReason: 'Denegar sin motivo',
    reply: 'Responder a {agent}',
    replyPlaceholder: 'Escribe tu respuesta a {agent}',
    replyOwnPlaceholder: 'O escribe tu propia respuesta a {agent}',
    send: 'Enviar',
    sendFailed: 'Tu respuesta no se envió. Se guarda aquí para que puedas volver a enviarla.',
    secret: 'Esta pregunta pide un secreto. Abre el chat para responderla.',
    showAll: 'Mostrar todo',
    showLess: 'Mostrar menos',
    newFile: 'Archivo nuevo',
    seeResult: 'Ver resultado',
    seeWhatWentWrong: 'Ver qué salió mal',
    tryAgain: 'Pedir a {agent} que lo reintente',
    finished: 'Terminado',
    hide: 'Ocultar',
    hideHint: 'Pasa a Sin trabajo. No se elimina nada.'
  },
  boardMenu: {
    now: 'Ahora',
    idle: 'Sin trabajo',
    accounts: 'Cuentas',
    storage: 'Almacenamiento',
    filter: 'Filtrar por espacio',
    allSpaces: 'Todos los espacios',
    onlySpace: 'Solo {space}',
    thisMac: 'Este Mac'
  },
  idle: {
    lead: 'Worktrees donde ningún agente trabaja. Abre uno para continuar.',
    review: 'Sin revisar',
    finished: 'Terminado',
    empty: 'Nada sin trabajo.',
    open: 'Abrir',
    remove: 'Quitar…',
    removeTitle: '¿Quitar {title}?',
    removeBody:
      'Elimina de este Mac la carpeta y los chats de este worktree. Su trabajo ya está fusionado, así que no se pierde nada.',
    removeConfirm: 'Quitar',
    removing: 'Quitando…'
  },
  orchestrator: {
    title: 'Orquestador',
    dayMerged: {
      one: '{count} tarea fusionada',
      many: '{count} tareas fusionadas'
    },
    landed: {
      main: 'en el proyecto',
      ready: 'a la espera de envío a GitHub',
      pull: 'en GitHub y en tu proyecto',
      unchanged: 'en orden · no hizo falta cambiar código',
      mixed: 'en su sitio'
    },
    goalEmpty: 'Primero describe el objetivo con palabras',
    fastMode: {
      chip: 'Modo rápido',
      chipOn: 'Rápido · activado',
      chipUntil: 'Rápido · hasta {when}',
      menu: 'Modo rápido para todo el trabajo',
      menuLine: 'Constructores, verificadores y el planificador. Gasta los límites más rápido.',
      off: 'Desactivado',
      on: 'Activado',
      onLine: 'Hasta que lo desactives',
      untilReset: 'Hasta que se reinicien los límites semanales',
      untilResetLine: 'Se desactiva solo: {when}',
      untilResetUnknown:
        'Aún no se sabe cuándo se reinicia el límite semanal de las cuentas de este trabajo',
      status: 'Modo rápido activado',
      statusUntil: 'Modo rápido activado · hasta {when}',
      taskFast: 'rápido',
      taskNoFast: 'sin modo rápido',
      noReset:
        'Aún no se sabe cuándo se reinicia el límite semanal de las cuentas con las que va este trabajo, así que el modo rápido no puede terminar en ese momento',
      failed: 'No se pudo cambiar el modo rápido de una sesión del trabajo: {message}'
    },
    goalThere: {
      refused: 'Este objetivo ya existe: “{title}” ({state})',
      state: {
        planning: 'en planificación',
        checking: 'su plan se está verificando',
        proposed: 'espera aprobación',
        failed: 'sin planificar',
        building: 'en construcción',
        finished: 'terminado',
        dropped: 'descartado'
      }
    },
    tasks: 'Tareas',
    nothing: {
      title: 'Nada en curso',
      how: 'Da un objetivo en el chat: descríbelo o pega el enlace o la clave de un ticket.'
    },
    showTask: 'Mostrar {title} en el panel de trabajo',
    empty: 'Dale un objetivo: descríbelo o pega el enlace o la clave de un ticket o una épica',
    placeholder: 'Da un nuevo objetivo o dile al orquestador qué cambiar',
    becomesGoal: 'será un objetivo',
    summary: {
      autopilot: {
        'ask-me': 'Preguntarme',
        full: 'Piloto automático total'
      },
      planning: '{count} en planificación',
      checkingPlans: {
        one: '{count} plan en verificación',
        many: '{count} planes en verificación'
      },
      building: '{count} en construcción',
      checking: '{count} en verificación',
      ready: '{count} listas',
      readyForYou: '{count} listas para ti',
      needYou: {
        one: '{count} te necesita',
        many: '{count} te necesitan'
      },
      idle: 'Nada en marcha',
      putAside: '{count} apartadas',
      onHold: '{count} en pausa',
      show: 'Mostrar tareas',
      hide: 'Ocultar tareas'
    },
    panel: {
      close: 'Ocultar tareas',
      settings: 'Piloto automático y verificaciones'
    },
    goal: {
      urgent: 'Urgente',
      tasks: 'Tareas del objetivo',
      openTicket: 'Abrir en Linear',
      where: '{done} de {total} · {now}',
      doing: {
        planning: '{count} en planificación',
        building: '{count} en construcción',
        checking: '{count} en verificación',
        ready: '{count} fusionándose'
      },
      now: {
        planning: 'en planificación',
        queued: 'en cola',
        building: 'en construcción',
        checking: 'en verificación',
        ready: 'lista',
        merged: 'terminada',
        stuck: 'atascada',
        needsYou: 'te necesita',
        waits: 'espera',
        putAside: 'apartada',
        onHold: 'en pausa',
        idle: 'sin trabajo'
      }
    },
    hold: {
      since: 'en pausa desde {time}',
      resume: 'Reanudar',
      resumeGoal: 'Reanudar {title}',
      resumeAll: 'Reanudar todo',
      hold: 'Pausar',
      holdGoal: 'Pausar {title}',
      holdHint: 'Se detiene en un punto seguro y libera su plaza y sus archivos. No se pierde nada.'
    },
    goalMenu: {
      label: 'Acciones de {title}',
      takeNext: 'Hacer que sea la siguiente',
      takeNextHint: 'Empieza antes que cualquier otro objetivo en cola.',
      moveToEnd: 'Mover al final',
      drop: 'Descartar el objetivo…',
      dropAsk: '¿Descartarlo y eliminar sus worktrees?',
      dropConfirm: 'Descartar'
    },
    section: {
      needsYou: 'Te necesita',
      working: 'En marcha',
      done: 'Hechas hace poco',
      doneNote: 'cada una se va {hours} h después de llegar',
      putAside: 'Apartadas',
      onHold: 'En pausa',
      dropped: 'Salieron de la cola',
      putAsideNote: 'Sin trabajo. Reanudar para seguir, Eliminar para descartarla.',
      clearAll: 'Borrar todo',
      clearAsk: '¿Eliminar {count} con sus worktrees?',
      keep: 'Conservar',
      folded: '{title} · {count}'
    },
    now: {
      accept: 'Lista · espera tu “Aceptar”',
      asks: 'Pregunta: {text}',
      stopped: 'Detenida: {text}',
      waitsUntil: 'Espera · sigue a las {time}',
      waitsConnection: 'Espera · a la conexión',
      waitsForSlot: 'Espera un hueco libre',
      inMergeQueue: 'Lista · en la cola de fusión (n.º {place})',
      readyAfter: 'Lista · espera a que se fusione {titles}',
      mergesOnItsOwn: 'Lista · se fusiona sola',
      testedTogether: {
        one: 'Lista · en la cola de fusión · se prueba junto con {count} más',
        many: 'Lista · en la cola de fusión · se prueba junto con {count} más'
      },
      doneAt: '{at} · se va {leaves}',
      answer: 'Responder',
      decide: 'Decidir'
    },
    dropped: {
      'ticket-closed': 'Su ticket está cerrado ({detail})',
      'in-main': 'Su trabajo ya está en main ({detail})'
    },
    aside: {
      by: {
        author: 'La apartaste tú',
        moly: 'Moly la apartó'
      },
      at: '{who} · {when}',
      justNow: 'ahora mismo',
      minutesAgo: {
        one: 'hace {count} minuto',
        many: 'hace {count} minutos'
      },
      hoursAgo: {
        one: 'hace {count} hora',
        many: 'hace {count} horas'
      },
      daysAgo: {
        one: 'hace {count} día',
        many: 'hace {count} días'
      },
      reminder: {
        one: '{count} tarea lleva apartada más de {days} días.',
        many: '{count} tareas llevan apartadas más de {days} días.'
      },
      deleteThese: {
        one: 'Eliminar {count}',
        many: 'Eliminar estas {count}'
      },
      keepThem: {
        one: 'Conservarla',
        many: 'Conservarlas'
      },
      moly: 'Moly apartó esto: {reason}',
      retry: 'Reintentar',
      show: 'Mostrar la tarea',
      resume: 'Reanudar',
      delete: 'Eliminar'
    },
    testProgress: {
      passed: '{passed} superadas',
      passedOf: '{passed} de {total} superadas',
      passedOfAbout: '{passed} de ~{total} superadas',
      failed: '{failed} fallidas',
      percent: '{percent} %',
      aboutPercent: 'cerca del {percent} %',
      left: 'quedan ~{time}',
      soFar: '{time} hasta ahora',
      moreFailed: { one: 'y {count} más', many: 'y {count} más' }
    },
    task: {
      see: 'Lo que verás',
      steps: 'Pasos',
      done: 'Hecho',
      checks: 'Verificaciones de {title}',
      tests: 'Pruebas',
      testsPassed: 'superadas',
      testsNone: 'este proyecto no tiene pruebas',
      testsAfterChecks: 'después de las verificaciones',
      testsRunning: 'en marcha',
      testsWaitsForRoom: 'esperando hueco',
      testsRound: 'en marcha · ronda {round}',
      testsFixing: 'la ronda {round} falló · se está corrigiendo',
      testsFixingCounted: 'ronda {round}: fallaron {failed} de {total} · se está corrigiendo',
      testsFixingFailed: 'ronda {round}: fallaron {failed} · se está corrigiendo',
      testsRoundProgress: 'ronda {round}: {progress}',
      testsFailed: 'fallaron {count} veces seguidas',
      testsStopped: 'detenidas',
      testsOnlyNote: 'Tras corregir una prueba, solo se vuelven a ejecutar las pruebas.',
      recheck: 'Nueva verificación de correcciones',
      recheckScope: 'solo los cambios',
      recheckConfirmed: '{confirmed} de {total} confirmadas',
      recheckNew: {
        one: '{count} observación nueva',
        many: '{count} observaciones nuevas'
      },
      recheckAllFixed: '{remarks}, corregidas',
      recheckNoNew: 'sin observaciones nuevas',
      recheckStopped: 'detenida',
      round: 'Ronda {round}',
      roundChecking: 'verificando',
      roundWaiting: 'esperando',
      ran: {
        typecheck: 'comprobación de tipos',
        related: 'pruebas relacionadas',
        allSetting: 'todas, según los ajustes',
        allSharedFile: 'todas — la tarea cambia {file}',
        rerunFailed: 'las pruebas que falló la ejecución completa',
        rerunSteady: 'la prueba inestable {count} veces',
        passed: 'superadas',
        failed: 'fallaron'
      },
      github: 'Comprobaciones de GitHub',
      githubWaiting: 'en marcha',
      githubFixing: 'correcciones en camino',
      githubStuck: 'detenidas',
      githubMerged: 'fusionada',
      complexity: 'Complejidad',
      complexityValue: '{complexity} de 10',
      agent: 'Agente',
      agentNotStarted: 'sin iniciar',
      waitsFor: 'Espera',
      inMergeQueue: 'En la cola de fusión (n.º {place})',
      testedTogether: {
        one: 'En la cola de fusión · se prueba junto con {count} más',
        many: 'En la cola de fusión · se prueba junto con {count} más'
      },
      waits: {
        nothing: 'Nada',
        answer: 'Tu respuesta',
        decision: 'Que decidas: intentarlo otra vez o apartarla',
        putAside: 'Que la reanudes',
        accept: 'Tu “Aceptar”',
        noChange: 'Que decidas: cerrarla como hecha o devolverla',
        until: 'Sigue a las {time}',
        connection: 'La conexión; lo reintenta sola',
        after: '{titles}: hasta estar {where}',
        afterFirst: '{titles}: terminar antes',
        slotAuto:
          'Hueco para otra tarea · Auto ejecuta una tarea por núcleo, hasta el 90% de los núcleos de este equipo',
        slot: 'Un hueco libre · {count} a la vez',
        slotUnlimited: 'Empieza en cuanto el Mac tenga hueco'
      },
      openChat: 'Abrir chat del constructor',
      putAside: 'Apartar',
      technical: 'Mostrar detalle técnico',
      hideTechnical: 'Ocultar detalle técnico',
      branch: 'Rama',
      notStarted: 'Aún sin empezar',
      pullRequest: 'Pull request',
      noPullRequest: 'Aún ninguno',
      approach: 'Enfoque'
    },
    line: {
      pickedUp: 'Tomé {id}: {title}',
      fromBacklog: 'Tomé {title} del backlog',
      goalDropped: {
        'ticket-closed': 'Descarté {goal}: su ticket está cerrado ({detail})',
        'in-main': 'Descarté {goal}: su trabajo ya está en main ({detail})'
      },
      goalReplanned: 'Vuelvo a planificar {goal}: sus tareas que no habían empezado ya no están',
      goalDeleted: 'Eliminé {goal}: ninguna de sus tareas había empezado',
      unknownTask: 'una tarea que ya no está en el tablero',
      unknownGoal: 'un objetivo que ya no está en el tablero',
      fromSession: 'Desde {session}: {title}',
      openSession: 'Abrir sesión',
      fullRunFix: 'Todas las pruebas fallaron en main, así que abrí una tarea para corregirlas',
      update: {
        prepared: 'Actualización lista: Moly compiló {commit} y comprobó que se abre',
        noGreenRun: 'Sin actualización: aún no ha pasado ninguna ejecución por lotes',
        notPrepared: {
          'red-run': 'Sin actualización: la última ejecución por lotes, en {commit}, falló',
          'nothing-to-run':
            'Sin actualización: la última ejecución por lotes, en {commit}, no tenía nada que ejecutar',
          setup: 'Sin actualización desde {commit}: falló la instalación de sus dependencias',
          package: 'Sin actualización desde {commit}: falló el empaquetado de la app',
          start: 'Sin actualización desde {commit}: la app empaquetada no abrió su ventana',
          error: 'Sin actualización desde {commit}'
        },
        installed: 'Instalé la actualización a {commit}: la nueva versión abrió su ventana',
        rolledBack:
          'Deshice la actualización a {commit} y restauré la versión anterior y su estado',
        wentBack: 'Volví de la actualización a {commit}: pediste la versión anterior y su estado',
        stuck: 'No pude ni terminar ni deshacer la actualización a {commit}'
      },
      steadyTest:
        'Todas las pruebas pasaron, pero {test} necesitó un segundo intento, así que abrí una tarea para estabilizarla',
      tasksAtOnceAuto:
        'Tareas a la vez pasó del antiguo valor predeterminado de 3 a Auto. Moly ejecuta ahora una tarea por núcleo, hasta el 90% de los núcleos de este equipo.',
      fastModeLapsed:
        'Modo rápido desactivado: los límites semanales se reiniciaron a las {time}. El trabajo sigue a velocidad normal.',
      backlogSwitched:
        'El backlog ya no existe. Este proyecto ahora toma trabajo solo de lo que le das.',
      backlogLeft: {
        one: 'El backlog ya no existe. {count} elemento no estaba marcado como listo; dáselo al orquestador cuando quieras que se haga:\n{items}',
        many: 'El backlog ya no existe. {count} elementos no estaban marcados como listos; dáselos al orquestador cuando quieras que se hagan:\n{items}'
      },
      planned: 'Planifiqué {title}',
      planProposed: {
        one: 'El plan de {goal} está listo: {count} tarea espera tu “Aprobar”',
        many: 'El plan de {goal} está listo: {count} tareas esperan tu “Aprobar”'
      },
      planFailed: 'No se pudo planificar {goal}',
      planChecking: 'Un segundo agente verifica el plan de {goal}',
      planCheckFailed:
        'La verificación del plan de {goal} encontró observaciones; el planificador las corrige',
      planHeld: {
        'check-failed': 'El plan de {goal} volvió a fallar su verificación y te espera',
        'check-stopped': 'La verificación del plan de {goal} no pudo terminar; el plan te espera',
        author: 'Retuviste el plan de {goal}'
      },
      stopped: 'Te espera: {title}: {text}',
      stopApproved: 'Aprobaste {title}',
      stopKept: 'Retuviste {title}',
      started: 'Empecé a construir {title}',
      checking: 'Se construyó {title}; las verificaciones están en marcha',
      tests: {
        running: 'Pruebas de {title}: ronda {round} · en marcha',
        fixing: 'Pruebas de {title}: ronda {round} · corrigiendo',
        failed: 'Las pruebas de {title} fallaron en la ronda {round}',
        passed: 'Las pruebas de {title} pasaron',
        passedInRound: 'Las pruebas de {title} pasaron en la ronda {round}'
      },
      retried: '{title} lo intenta otra vez',
      autoRetried: {
        'main-moved': '{title} lo intenta otra vez por sí sola tras avanzar main',
        waited: '{title} lo intenta otra vez por sí sola tras una espera',
        cleared: '{title} lo intenta otra vez por sí sola ahora que la causa desapareció'
      },
      updated:
        '{dependency} ya está {where}, así que {title} lo incorporó y vuelve a ejecutar sus pruebas',
      updatedConflict:
        '{dependency} ya está {where} y choca con {title}, así que su constructor lo fusiona',
      ready: 'Tarea lista: {title}',
      merged: '{title} ya está {where}',
      accepted: 'Aceptaste {title} · ya está {where}',
      mergedOnItsOwn: '{title} pasó todas las verificaciones y ya está {where}',
      acceptedPull: 'Aceptaste {title} · pull request #{number} fusionado, ya está {where}',
      mergedOnItsOwnPull:
        '{title} pasó todas las comprobaciones de GitHub · pull request #{number} fusionado, ya está {where}',
      pullOpened:
        'Abrí el pull request #{number} para {title}; se fusiona cuando pasen las comprobaciones de GitHub',
      sentPassed:
        'El pull request #{number} pasó las comprobaciones de GitHub. Se fusiona cuando lo pidas: di “fusiona #{number}”',
      sentFailed:
        'El pull request #{number} tiene {problems}, así que el constructor de {title} lo corrige',
      sentUnclear:
        'El pull request #{number} tiene {problems} y Moly no sabe qué tarea lo causó. Di qué constructor debe corregirlo o corrígelo tú en GitHub',
      sentPushed: 'El pull request #{number} tiene un commit nuevo y GitHub lo vuelve a comprobar',
      sentStopped: {
        rounds:
          'El pull request #{number} sigue sin poder fusionarse tras {rounds} correcciones. Di qué constructor debe reintentarlo o corrígelo tú en GitHub',
        closed:
          'El pull request #{number} se cerró en GitHub, así que sus tareas esperan a enviarse de nuevo',
        failed: 'Se dejó de seguir el pull request #{number}: {detail}'
      },
      sentMerged: {
        one: 'Pull request #{number} fusionado en GitHub: {titles} ya está {where}',
        many: 'Pull request #{number} fusionado en GitHub: {titles} ya están {where}'
      },
      sentMergedBehind:
        'Pull request #{number} fusionado en GitHub, pero la carpeta del proyecto aún no pudo seguirlo, así que por ahora solo está en GitHub: {titles}',
      pullPushed:
        '{title}: sus correcciones pasaron las pruebas y se subieron; las comprobaciones de GitHub se vuelven a ejecutar',
      pullFailed:
        '{title} tiene {problems} en su pull request, y su constructor ya lo está arreglando',
      pullProblem: {
        conflict: 'un conflicto con commits más recientes',
        checks: 'comprobaciones de GitHub fallidas',
        remarks: 'observaciones nuevas de revisión'
      },
      pullStopped: {
        review:
          'El pull request #{number} de {title} espera que una persona lo revise en GitHub, así que la tarea está atascada',
        closed:
          'El pull request #{number} de {title} se cerró en GitHub, así que la tarea está atascada',
        failed:
          'El pull request #{number} de {title} no pudo seguir, así que la tarea está atascada: {detail}',
        pushed:
          'Otra persona subió cambios al pull request #{number} de {title}, así que la tarea está atascada'
      },
      mergeConflict:
        '{title} choca con {target}, así que su constructor fusiona {target} en la tarea y se vuelve a verificar',
      updatedForMerge: '{title} tomó {target} y vuelve a ejecutar sus pruebas antes de fusionarse',
      undone: {
        restore:
          'Saqué {title} de {target}: {target} volvió a como estaba antes. Su trabajo sigue en la rama {branch} y la tarea queda apartada',
        revert:
          'Saqué {title} de {target} con un commit que lo deshace. Su trabajo sigue en la rama {branch} y la tarea queda apartada'
      },
      stuck: 'Tarea atascada: {title}',
      stuckBecause: 'Tarea atascada: {title} — {reason}',
      resumed: '{title} sigue',
      stallMoved: '{title} llevaba {minutes} minutos sin avanzar: {action}',
      putAside: 'Se apartó {title}',
      putAsideStalled: 'Se apartó {title}: {reason}',
      asideKept: 'Conservaste las tareas apartadas desde hace más de {days} días',
      leftoversRemoved: {
        'ticket-closed': {
          one: 'Se quitó {count} sobrante: su ticket está cerrado ({titles})',
          many: 'Se quitaron {count} sobrantes: sus tickets están cerrados ({titles})'
        },
        'in-main': {
          one: 'Se quitó {count} sobrante: su trabajo ya está en main ({titles})',
          many: 'Se quitaron {count} sobrantes: su trabajo ya está en main ({titles})'
        }
      },
      queueStopped: {
        one: 'El trabajo se detuvo: {count} tarea espera a otras paradas ({titles})',
        many: 'El trabajo se detuvo: {count} tareas esperan a otras paradas ({titles})'
      },
      waits: '{title} espera, sigue a las {time}',
      waitsConnection: '{title} espera la conexión',
      builderSwitched: '{agent} no tiene cuentas libres; {builder} construye “{title}”',
      builderRunsE2e:
        '{builder} construye “{title}”, porque puede ejecutar las pruebas e2e que fallaron',
      asked: '{title} te pregunta: {text}',
      answered: 'Respondiste a {title}: {answer}',
      decided: 'Nadie respondió a {title} a tiempo, así que siguió su sugerencia: {answer}'
    },
    story: {
      decided: {
        one: 'Seguí mi sugerencia en {count} pregunta que nadie respondió a tiempo.',
        many: 'Seguí mi sugerencia en {count} preguntas que nadie respondió a tiempo.'
      },
      goalDone: {
        lead: 'Objetivo {goal} cumplido: {tasks} {where} tras {time}.',
        tasks: {
          one: '{count} tarea',
          many: '{count} tareas'
        },
        answered: {
          one: 'Respondiste {count} pregunta.',
          many: 'Respondiste {count} preguntas.'
        },
        fixed: {
          one: 'Los constructores corrigieron {count} observación de verificaciones y pruebas.',
          many: 'Los constructores corrigieron {count} observaciones de verificaciones y pruebas.'
        }
      },
      since: {
        evening: 'Fin del día.',
        morning: 'Buenos días. Desde mi último mensaje:',
        merged: {
          one: '{count} tarea ya está {where}: {titles}.',
          many: '{count} tareas ya están {where}: {titles}.'
        },
        more: '{titles} y {count} más',
        goals: {
          one: '{count} objetivo cumplido.',
          many: '{count} objetivos cumplidos.'
        },
        stuck: 'Atascadas: {titles}.',
        needYou: {
          one: '{count} cosa te espera.',
          many: '{count} cosas te esperan.'
        },
        working: {
          one: '{count} tarea sigue en marcha.',
          many: '{count} tareas siguen en marcha.'
        },
        leftoversRemoved: {
          'ticket-closed': {
            one: 'Se quitó {count} sobrante: su ticket está cerrado.',
            many: 'Se quitaron {count} sobrantes: sus tickets están cerrados.'
          },
          'in-main': {
            one: 'Se quitó {count} sobrante: su trabajo ya está en main.',
            many: 'Se quitaron {count} sobrantes: su trabajo ya está en main.'
          }
        },
        asideForgotten: {
          one: '{count} tarea lleva apartada más de {days} días: elimínala o consérvala.',
          many: '{count} tareas llevan apartadas más de {days} días: elimínalas o consérvalas.'
        }
      }
    },
    readOnly: {
      title: 'Este tablero es de solo lectura'
    },
    setAside: {
      title: 'No se pudo leer el tablero guardado',
      body: 'Se apartó y este tablero empezó vacío: {reason}. Sigue en {path}. Restaurar funciona en cuanto se pueda leer el archivo, por ejemplo tras una actualización.',
      busy: 'Este tablero ya tiene trabajo, así que el anterior no puede sustituirlo.',
      restore: 'Restaurar',
      startOver: 'Empezar de cero'
    },
    lesson: {
      title: 'Lecciones de {goal}',
      label: 'Lecciones de {goal}',
      keep: 'Conservar',
      skip: 'Omitir',
      keepLabel: 'Conservar: {text}',
      skipLabel: 'Omitir: {text}',
      refused: {
        text: 'El autor rechazó esto, así que no lo hagas sin preguntar antes: {what}',
        why: 'Lo rechazaste en {title}'
      },
      chose: {
        text: 'Cuando se le preguntó “{question}”, el autor eligió “{answer}”; constrúyelo así desde el principio.',
        why: 'Lo elegiste en lugar de la sugerencia en {title}'
      },
      tests: {
        text: 'Ejecuta la comprobación de tipos y las pruebas de tus propios cambios antes de decir que una tarea está construida, no todas las pruebas; en trabajos anteriores aquí las pruebas fallaron después de que el constructor se detuviera.'
      },
      checks: {
        text: 'Verifica tu propio trabajo frente al resultado de la tarea antes de detenerte; las verificaciones encontraron observaciones en trabajos anteriores aquí que los constructores tuvieron que corregir después.',
        why: {
          one: 'Las verificaciones encontraron {count} observación que los constructores corrigieron después',
          many: 'Las verificaciones encontraron {count} observaciones que los constructores corrigieron después'
        }
      }
    },
    whereWorkGoes: {
      title: 'Adónde va tu trabajo',
      thisMac: 'El trabajo terminado se guarda en tu proyecto en este Mac.',
      github: 'El trabajo terminado espera en este Mac hasta que lo envíes a GitHub.',
      githubEachTask:
        'Cada tarea terminada va primero a GitHub para revisión y después se une a tu proyecto.',
      askInChat: 'Para compartir trabajo en GitHub, pídelo en el chat:',
      askInChatRequest: 'abre un pull request en GitHub',
      folder: 'Carpeta del proyecto',
      repo: 'Proyecto de GitHub',
      account: 'Cuenta de GitHub',
      notConnected: 'Sin conectar en este espacio',
      connectLine: 'Conecta GitHub para enviar trabajo allí.',
      connect: 'Conectar',
      explain:
        'Tu proyecto es la carpeta de este Mac. GitHub guarda una copia en línea que otros pueden ver.',
      sendEachTask: 'Enviar cada tarea a GitHub para revisión',
      sendEachTaskLine: {
        off: 'Desactivado: decides en el chat cuándo va el trabajo a GitHub.',
        on: 'Activado: una revisión en GitHub por tarea.'
      },
      loadFailed: 'No se pudo leer dónde guarda este proyecto su trabajo.'
    },
    takesWorkFrom: {
      title: 'Toma trabajo de',
      'only-given': 'Solo lo que le doy',
      'ready-for-agents': 'Tickets de Linear marcados como listos',
      lines: {
        'only-given': 'Objetivos que escribes o pegas en el chat',
        'ready-for-agents': 'Tickets de Linear con la etiqueta de abajo, en orden'
      },
      short: {
        'only-given': 'Solo lo que le das',
        'ready-for-agents': 'Tickets marcados como listos'
      },
      linearLabel: 'Etiqueta de Linear para tickets listos'
    },
    limits: {
      note: 'Al llegar a un límite, no empieza trabajo nuevo. Los pasos en marcha terminan.',
      perGoal: 'Por objetivo',
      perDay: 'Por día',
      off: 'Sin límite',
      amountLabel: '{limit}: límite en dólares',
      set: 'Fijar',
      turnOff: 'Desactivar',
      invalid: 'Introduce una cantidad mayor que cero, en dólares',
      reachedDay:
        'Se alcanzó el límite de gasto diario, así que no empieza trabajo nuevo hasta que se suba el límite. Los pasos en marcha terminan.',
      reachedGoal:
        'Se alcanzó el límite de gasto de “{goal}”, así que no empieza trabajo nuevo para ese objetivo. Los pasos en marcha terminan.',
      spentToday: '{amount} gastados, {today} hoy',
      showCost: 'Mostrar costo',
      showCostLine: {
        on: 'Las tareas muestran su costo a precios de API.',
        off: 'Las tareas no muestran su costo. Los límites lo siguen contando y el gasto de cada objetivo sigue listado aquí.'
      }
    },
    costSection: {
      title: 'Costo',
      show: 'Mostrar',
      hide: 'Ocultar',
      note: 'Estimado a precios de API; con una suscripción no se te cobra esto.',
      today: 'Hoy',
      week: 'Esta semana',
      allTime: 'Total',
      ticket: '{amount} · {tokens} · {model}',
      tokens: '{count} tokens',
      costNotReported: 'costo no informado',
      tokensNotReported: 'tokens no informados',
      modelNotReported: 'modelo no informado'
    },
    checkingLine: {
      checks: 'Verificando',
      tests: 'Ejecutando las pruebas',
      testsRound: 'Ejecutando las pruebas · ronda {round}',
      waitsForRoom: 'Espera hueco en este Mac',
      fixing: 'Corrigiendo · ronda {round}',
      pull: 'Pull request #{number} · comprobaciones de GitHub',
      mergeRetest: 'Tomó {target} · vuelve a ejecutar sus pruebas antes de fusionarse',
      resolving: 'Resolviendo un conflicto con {target}'
    },
    question: {
      label: '{agent} pregunta sobre {title}',
      ownAnswer: 'O responde con tus palabras',
      answer: 'Responder a {agent}',
      send: 'Enviar',
      decidesAt:
        'Solo espera esta tarea. Si no respondes, {agent} elige “{answer}” a las {time} y lo anota en la tarea.',
      decidesOwnAt:
        'Solo espera esta tarea. Si no respondes, {agent} sigue su propio criterio a las {time} y lo anota en la tarea.',
      waits: 'Solo esta tarea espera hasta que respondas.',
      ownChoice: 'Su propio criterio',
      timerAnswer: 'Decidido por el temporizador: {answer}',
      decidedNotice: 'Nadie respondió a tiempo, así que {agent} siguió su sugerencia: {answer}',
      decidedLine:
        'Moly eligió por ti en una pregunta que no respondiste. Revísalo y luego pulsa “Aceptar”.'
    },
    waitsLine: 'Espera, sigue a las {time}',
    connectionLine: 'Esperando la conexión',
    waitsReason: '{agent} llegó a su límite de uso',
    planReady: {
      title: 'Plan listo',
      label: 'Plan listo: {goal}',
      body: {
        one: '{count} tarea espera tu “Aprobar” antes de que cambie nada en tu proyecto.',
        many: '{count} tareas esperan tu “Aprobar” antes de que cambie nada en tu proyecto.'
      },
      held: 'La verificación del plan no pudo resolverlo, así que te espera.',
      review: 'Revisar plan'
    },
    strip: {
      label: 'Pasos de {title}',
      open: 'Orquestador',
      openTitle: 'Abre el orquestador de este proyecto con la tarea a la vista'
    },
    board: {
      group: 'Orquestador de {project}',
      open: 'Abrir el orquestador de {project}'
    },
    stall: {
      moved: {
        'continue-builder': 'le dije al constructor que siguiera',
        'rerun-tests': 'volví a ejecutar las pruebas',
        'restart-checks': 'volví a iniciar las verificaciones',
        'replace-checkers': 'sustituí los verificadores que se detuvieron',
        'remind-remarks': 'le recordé al constructor sus observaciones',
        'ask-why': 'le pregunté al constructor qué falta y por qué se detuvo'
      },
      reason: {
        'continue-builder': 'su constructor se detuvo y no siguió cuando se le pidió',
        'rerun-tests': 'sus pruebas no llegaron al final',
        'restart-checks': 'sus verificaciones no empezaron',
        'replace-checkers': 'sus verificadores se detuvieron con un error',
        'remind-remarks': 'su constructor dejó observaciones sin decidir tras un recordatorio',
        'ask-why': 'su constructor no dijo qué falta'
      }
    },
    putAside: {
      title: 'Apartada',
      label: 'Apartada: {title}',
      body: 'La tarea se quedó parada y nada la movió, así que se apartó: {reason}.',
      open: 'Abrir el orquestador'
    },
    queueStopped: {
      title: 'El trabajo se detuvo: {waiting} a {stalled}',
      waiting: {
        one: '{count} tarea espera',
        many: '{count} tareas esperan'
      },
      stalled: {
        one: '{count} parada',
        many: '{count} paradas'
      },
      body: 'Paradas: {stalled}. En espera: {waiting}.'
    },
    autoTried: {
      'main-moved': 'Lo intentó otra vez por sí sola tras avanzar main ({count} de {max})',
      waited: 'Lo intentó otra vez por sí sola tras una espera ({count} de {max})',
      cleared: 'Lo intentó otra vez por sí sola al desaparecer la causa ({count} de {max})'
    },
    stuck: {
      title: 'Atascada',
      label: 'Atascada: {title}',
      rounds:
        'Las pruebas del proyecto fallaron {count} veces seguidas, así que Moly dejó de intentarlo.',
      pull: {
        rounds:
          'El pull request #{number} sigue sin poder fusionarse tras {count} rondas de correcciones.',
        review: 'El pull request #{number} espera que una persona lo revise en GitHub.',
        closed: 'El pull request #{number} se cerró en GitHub.',
        failed: 'El pull request #{number} no pudo seguir: {detail}',
        pushed:
          'Otra persona subió cambios al pull request #{number}, así que GitHub ya no comprueba lo que Moly probó.'
      },
      other: 'Se detuvo y no puede seguir sola. Muestra la tarea para ver por qué.',
      others: 'Las demás tareas siguen.',
      autoNext: {
        now: 'Lo intentará otra vez por sí sola en cualquier momento',
        at: 'Lo intentará otra vez por sí sola a las {time}',
        mainMoves: 'Lo intentará otra vez por sí sola cuando main avance'
      },
      retry: 'Intentar otra vez',
      show: 'Mostrar la tarea',
      putAside: 'Apartar'
    },
    noTests: {
      line: 'Este proyecto no tiene pruebas, así que Moly no puede verificarlo por ti',
      offer: 'Añadir el objetivo “Configurar pruebas”',
      goalTitle: 'Configurar pruebas',
      goalDetails:
        'Da a este proyecto un comando de pruebas, el script test en package.json y una primera prueba que pase, para que cada tarea se verifique antes de terminarla.'
    },
    repoInitialized:
      'La carpeta del proyecto no era un repositorio git, así que Moly ejecutó git init en ella',
    update: {
      worktreeFailed:
        'No se pudo hacer una copia temporal del proyecto para la actualización: {reason}',
      noApp: 'El empaquetado terminó sin dejar exactamente una app en {path}',
      packageTimedOut:
        'El empaquetado no terminó y se detuvo. Si macOS preguntó si codesign puede usar la clave de Developer ID, elige «Permitir siempre», o en Acceso a Llaveros abre Obtener información de la clave > Control de acceso y añade /usr/bin/codesign',
      copyFailed: 'No se pudo copiar la app empaquetada a la carpeta de actualizaciones: {reason}',
      startTimedOut: 'La app empaquetada no abrió su ventana en {seconds} segundos',
      install: {
        steps: {
          'backup-state': 'Copiando la carpeta de estado',
          'stage-update': 'Copiando la nueva versión junto a la app',
          'keep-previous': 'Apartando la versión actual',
          swap: 'Poniendo la nueva versión en su sitio',
          start: 'Iniciando la nueva versión',
          finish: 'Quitando la copia de la actualización instalada',
          'restore-state': 'Devolviendo la carpeta de estado',
          'restore-app': 'Devolviendo la versión anterior',
          clean: 'Quitando lo que dejó la actualización'
        },
        noReason: 'No se guardó el motivo.',
        stepFailed: 'Falló el paso “{step}”: {reason}',
        noWindow: 'La nueva versión no abrió su ventana en {seconds} segundos.',
        quit: 'La nueva versión se cerró antes de abrir su ventana ({detail}).',
        couldNotStart: 'No se pudo iniciar la nueva versión: {reason}',
        rolledBack:
          'Moly no instaló la actualización a {commit} y restauró la versión anterior y su estado. {reason}',
        wentBack:
          'Moly volvió a la versión anterior a la actualización a {commit}, con el estado de antes de esa actualización.',
        goBack: {
          menu: 'Volver a la versión anterior…',
          title: '¿Volver a la versión anterior a la actualización a {commit}?',
          detail:
            'Moly se reinicia con la versión anterior y la carpeta de estado copiada antes de esa actualización. Todo lo hecho desde la actualización se pierde: sesiones, tareas, chats y ajustes vuelven a como estaban.',
          confirm: 'Volver',
          cancel: 'Cancelar',
          busy: 'Moly ya se está cerrando o reiniciando, así que no volvió atrás. Elige de nuevo “Volver a la versión anterior” cuando esté abierta.',
          nothingKept:
            'No se guarda ninguna versión anterior. Moly solo guarda una después de instalar una actualización de sí misma.'
        },
        stuck:
          'Moly no pudo terminar ni deshacer la actualización a {commit}: {reason}\n\nLa versión anterior, si sigue ahí, está en {previous} u oculta en {kept}; hay una copia de la carpeta de estado en {work}.',
        installing:
          'Moly está instalando una actualización y se volverá a abrir sola cuando termine.',
        unreadable: 'Moly no pudo leer el registro de la actualización en {path}.',
        notStarted: 'Moly no pudo iniciar el instalador de la actualización: {reason}',
        noProcess: 'el sistema no le dio un ID de proceso',
        noArguments:
          'El instalador de la actualización necesita la carpeta de trabajo y el ID de proceso de la app.',
        notSignedAlike:
          'Moly no instaló la actualización a {commit}: no está firmada como esta copia de Moly, así que esta versión sigue en marcha.',
        signatureUnread: 'Moly no pudo leer la firma de {path}: {reason}',
        noSigner: 'codesign no indica ningún firmante completo',
        noUpdateApp: 'Moly no instaló la actualización: {folder} no contiene exactamente una app.',
        nameTaken:
          'Ya hay algo en {path}, donde va la nueva versión, así que Moly no instaló la actualización. Muévelo y la próxima actualización se instalará.'
      }
    },
    linear: {
      notMoved: 'Linear no movió {id} a su siguiente estado.',
      offline:
        'No se puede conectar con Linear ahora, así que Moly sigue con el trabajo que ya tiene.',
      signedOut:
        'Linear ya no acepta la clave de este espacio, así que Moly sigue con el trabajo que ya tiene.',
      failed: 'No se pudo leer Linear ({message}), así que Moly sigue con el trabajo que ya tiene.'
    },
    finished: {
      unread:
        'No se pudo leer el historial de main ({reason}), así que por ahora ningún objetivo en espera se compara con él.'
    },
    plannerName: 'Plan · {goal}',
    word: {
      planning: 'En planificación',
      queued: 'En cola',
      building: 'En construcción',
      checking: 'En verificación',
      ready: 'Lista',
      merged: 'Terminada',
      stuck: 'Atascada',
      needsYou: 'Te necesita',
      waits: 'Espera',
      putAside: 'Apartada',
      onHold: 'En pausa',
      idle: 'Sin trabajo'
    },
    row: {
      needsYou: {
        one: '{count} tarea te necesita',
        many: '{count} tareas te necesitan'
      },
      working: {
        one: '{count} tarea en marcha',
        many: '{count} tareas en marcha'
      },
      finished: '{count} terminadas',
      opening: 'Abriendo…',
      ledBy: 'Lo dirige el orquestador de {project}',
      checks: '{word} · {done}/{total}',
      sessions: 'Sesiones de {task}',
      folded: {
        queued: '{count} en cola',
        putAside: '{count} apartadas',
        onHold: '{count} en pausa'
      },
      more: '… {count} más — abre el panel Tareas'
    },
    handOver: {
      action: 'Pasar al orquestador',
      built: 'Pasar al orquestador como construido',
      home: 'Este worktree guarda la conversación del orquestador',
      led: 'El orquestador ya dirige este worktree',
      noSession: 'Este worktree no tiene sesión en la que construir',
      sessionWorking: '«{session}» está trabajando. Pásala cuando termine su turno.',
      sessionGiven: 'El orquestador ya continúa «{session}»',
      noBranch: 'La rama {branch} ya no existe, así que no hay trabajo que pasar',
      dialog: {
        session: 'Solo esta sesión',
        recommended: 'recomendado',
        sessionBody:
          'El orquestador continúa «{session}» en una rama nueva propia. Esta rama, su carpeta y sus otras sesiones se quedan.',
        sessionBodyAlone:
          'El orquestador continúa «{session}» en una rama nueva propia. Esta rama y su carpeta se quedan.',
        sessionNote:
          'Los commits de esta rama van con ella. Los archivos no guardados en git se quedan aquí.',
        branch: 'Toda la rama',
        branchBody: 'Tras la fusión, Moly elimina:',
        workingNow: 'trabajando ahora',
        earlier: { one: '{count} sesión anterior', many: '{count} sesiones anteriores' },
        confirmSession: 'Pasar la sesión',
        confirmBranch: 'Pasar la rama',
        handing: 'Pasando…'
      },
      ownConversation: 'La propia conversación del orquestador no puede darle trabajo',
      given: 'El orquestador ya tiene esto como objetivo',
      tooLong: 'Un objetivo puede tener como máximo {max} caracteres'
    },
    startFailed: 'No se pudo iniciar “{title}”: {message}',
    builderGone: 'el worktree o la sesión del constructor que guardaba ya no existe',
    notStarted: '{agent} no pudo iniciarse: {error}',
    notStartedUnexplained: 'no dio ningún motivo',
    setupFailed: 'No se pudieron instalar las dependencias con “{command}”:\n{output}',
    setupAgain: {
      folder:
        'Faltaba la carpeta de dependencias o apuntaba a una carpeta eliminada, así que las dependencias se instalaron de nuevo.',
      lockfile:
        'El lockfile cambió o la última instalación no terminó, así que las dependencias se instalaron de nuevo.',
      main: 'Los paquetes de la carpeta principal ya no coinciden con el lockfile de esta tarea, así que la tarea tiene los suyos.',
      missingCommand:
        'Una verificación no encontró un comando que necesita, así que las dependencias se instalaron de nuevo.'
    },
    commandNotFound:
      'Una verificación sigue sin encontrar un comando que necesita tras reinstalar las dependencias, así que la tarea está atascada. Revisa el comando de instalación y el lockfile del proyecto:\n{output}',
    testsNotRun:
      'Las pruebas del proyecto no pudieron ejecutarse, así que la tarea está atascada: {message}',
    ranNoTest:
      'Este comando terminó sin errores pero no ejecutó ninguna prueba, así que la prueba que debe ejecutar ya no existe o cambió de nombre: {command}',
    steadyTestNotRunnable:
      'La prueba que esta tarea estabiliza ya no puede ejecutarse sola, así que la tarea no puede demostrar que es estable: {test}',
    roundsFailed:
      'Las pruebas del proyecto fallaron {count} veces seguidas, así que la tarea está atascada:\n{output}',
    checksStuck:
      'Una verificación de esta tarea se detuvo antes de terminar, así que la tarea está atascada.',
    checksFlowGone:
      'el preajuste de verificación “{name}” para las tareas ya no está en Skill Manager',
    planChecksFlowGone:
      'el preajuste de verificación “{name}” para los planes ya no está en Skill Manager',
    checksFlowWrongKind:
      '“{name}” no es un preajuste de verificación de código, así que no puede verificar tareas',
    planChecksFlowWrongKind:
      '“{name}” no es un preajuste de verificación de plan, así que no puede verificar planes',
    changesNotRead:
      'Moly no pudo leer los cambios de la tarea, así que la tarea está atascada: {message}',
    noHome: 'El worktree base del orquestador ya no existe',
    noBuilder: 'La tarea no tiene sesión de constructor',
    continueFailed: 'No se pudo continuar con “{title}”: {message}',
    restart: {
      merged: '{title}: ya está en el proyecto',
      worktreeLost: '{title}: el worktree ya no existe, así que la tarea está atascada',
      branchLost: '{title}: la rama ya no existe, así que la tarea está atascada',
      builderStopped: '{title}: el constructor se había detenido, así que sigue',
      testsStopped: '{title}: las pruebas se habían detenido, así que se vuelven a ejecutar',
      checksStopped: '{title}: sus verificaciones se habían detenido, así que vuelven a empezar'
    },
    fullRun: {
      worktreeFailed:
        'No se pudo hacer una copia temporal del proyecto para la ejecución completa: {reason}',
      notRun: 'La ejecución completa de pruebas no pudo hacerse: {message}',
      noCommit: 'main aún no tiene ningún commit, así que no hay nada que probar',
      notRunning: 'No hay ninguna ejecución completa en marcha, así que no hay nada que detener.',
      badPackageJson: 'El package.json del proyecto no es JSON válido'
    },
    allTests: {
      label: 'Todas las pruebas',
      running: 'Todas las pruebas: en marcha en main',
      stopped: 'Todas las pruebas: detenidas. Vuelve a ejecutarlas o espera a la próxima fusión.',
      stop: 'Detener',
      stopping: 'Deteniendo',
      passed: 'Todas las pruebas: pasaron a las {time}',
      since: {
        one: '{count} tarea desde entonces',
        many: '{count} tareas desde entonces'
      },
      flaky: 'inestables: {tests}',
      failed: 'Todas las pruebas: fallaron a las {time}',
      notRun: 'Todas las pruebas: no se pudieron ejecutar a las {time}',
      nothingToRun:
        'Sin ejecución completa en este proyecto: define un comando en “Ejecutar todas las pruebas”',
      failedTests: 'Pruebas fallidas',
      mergedSince: 'Fusionadas desde la última ejecución en verde',
      noneMerged: 'Ninguna tarea fusionada desde la última ejecución en verde',
      more: 'y {count} más',
      runAgain: 'Volver a ejecutar',
      starting: 'Iniciando',
      progress: {
        percent: 'Todas las pruebas · {percent}%',
        about: 'Todas las pruebas · aprox. {percent}%',
        firstRun: 'Todas las pruebas · primera ejecución',
        failedSoFarCount: {
          one: '{count} fallida hasta ahora',
          many: '{count} fallidas hasta ahora'
        },
        left: 'quedan ~{time}',
        almostDone: 'casi listo',
        byLastRun: 'según el tiempo de la última ejecución',
        soFar: '{time} hasta ahora',
        passedOf: '{passed} de {total} superadas',
        passedOfApprox: '{passed} de ~{total} superadas',
        passed: '{passed} superadas',
        failed: '{failed} fallidas',
        totalUnknown: 'total aún desconocido',
        running: 'en curso {time}',
        lastTook: 'la última tardó {time}',
        done: 'hecho',
        next: 'a continuación',
        failedSoFar: 'Fallidas hasta ahora',
        bar: 'Progreso de todas las pruebas'
      }
    },
    testStage: {
      setup: 'Preparación',
      command: 'Comando',
      test: 'Pruebas unitarias',
      build: 'Compilación',
      e2e: 'E2E',
      typecheck: 'Comprobación de tipos',
      tests: 'Pruebas',
      rerun: 'Repetición',
      after: {
        setup: 'tras la preparación',
        command: 'tras el comando',
        test: 'tras las pruebas unitarias',
        build: 'tras la compilación',
        e2e: 'tras las pruebas E2E',
        typecheck: 'tras la comprobación de tipos',
        tests: 'tras las pruebas',
        rerun: 'tras la repetición'
      }
    },
    testsTimedOut: 'Las pruebas del proyecto duraron más de {minutes} minutos y se detuvieron',
    tryIt: 'Probar',
    tryItTitle: 'Abre el worktree de la tarea con su vista previa',
    accept: 'Aceptar',
    acceptTitle: {
      main: 'Moly la añade al proyecto, en el orden correcto',
      ready: 'Moly la deja lista para enviar a GitHub, en el orden correcto',
      pull: 'Moly la envía a GitHub como pull request, en el orden correcto'
    },
    mergedBy: {
      author: 'Aceptada',
      autopilot: 'Fusionada sola'
    },
    autoMergeWaits: '{title} espera la fusión automática: {reason}',
    mergeBatchAlone:
      'Moly no pudo probar y fusionar {titles} juntas, así que la siguiente tarea se fusiona sola: {reason}',
    acceptAskedRefused:
      'Pediste aceptar {title} cuando terminaran sus agentes, pero no se aceptó: {reason}',
    acceptAskedBackToChecks: 'volvió a sus comprobaciones. Acéptala de nuevo cuando esté lista',
    manualPolicy:
      'la política de fusión de este proyecto es solo manual, así que espera tu “Aceptar”',
    mergeFailure: {
      conflict: 'La fusión en {target} tuvo un conflicto',
      tests: 'Tomar {target} rompió sus pruebas',
      outOfTries: 'No se fusionó tras {count} intentos. El último: {lastFailure}'
    },
    undo: {
      action: 'Deshacer esta fusión',
      undoing: 'Deshaciendo…',
      revertAsk:
        'Algo llegó a {target} después, así que Moly no puede simplemente restaurar {target}. ¿Añadir un commit que lo saque?',
      revert: 'Añadir el commit que deshace',
      keep: 'Conservar',
      refused: {
        noRecord: 'Moly no fusionó {title} por sí misma, así que no puede deshacerlo',
        noChange: '{title} no necesitó cambios de código, así que no hay fusión que deshacer',
        pullRequest:
          '{title} llegó a GitHub y a tu proyecto con el pull request #{number}. Deshazlo en GitHub con un revert de ese pull request.',
        sent: '{title} fue a GitHub en el pull request #{number}. Sácalo en GitHub: cierra ese pull request o cámbialo allí.',
        builtOn:
          '{dependent} se empezó sobre {title}, así que sacar {title} lo rompería. No se cambió nada.',
        mainDirty:
          'La carpeta del proyecto tiene cambios sin commit. Haz commit de ellos o guárdalos con stash y vuelve a deshacer. No se cambió nada.',
        detached:
          'La carpeta del proyecto no está en ninguna rama. Cámbiala a {target} y vuelve a deshacer. No se cambió nada.',
        notOnTarget:
          'La carpeta del proyecto está en {current}, no en {target}. Cámbiala a {target} y vuelve a deshacer. No se cambió nada.',
        notInMain: '{title} ya no está en {target}, así que no hay nada que deshacer',
        branchTaken:
          'La rama {branch} ahora tiene otro trabajo, así que la tarea no pudo guardar el suyo allí. No se cambió nada.',
        revertConflict:
          'Sacar {title} de {target} choca con lo que llegó después. No se cambió nada.'
      },
      failed: 'No se pudo sacar {title} de {target}: {reason}. No se cambió nada.'
    },
    accepting: 'Aceptando…',
    acceptLocked: 'Esta tarea se está aceptando',
    acceptRefused: {
      notReady: 'Esta tarea no está lista para aceptar',
      githubUnread:
        'No se pudo leer la última versión de GitHub: {reason}. No se cambió nada; vuelve a aceptar cuando se pueda conectar con GitHub.',
      mainDirty:
        'La carpeta del proyecto tiene cambios sin commit. Haz commit de ellos o guárdalos con stash y vuelve a aceptar. No se cambió nada.',
      notOnTarget:
        'La carpeta del proyecto está en {current}, no en {target}. Cámbiala a {target} y vuelve a aceptar. No se cambió nada.',
      detached:
        'La carpeta del proyecto no está en ninguna rama. Cámbiala a {target} y vuelve a aceptar. No se cambió nada.',
      worktreeDirty:
        'El worktree tiene cambios sin commit: {paths}. Pide al constructor que haga commit y vuelve a aceptar. No se cambió nada.',
      nothingToMerge: 'La rama {branch} no tiene commits que {target} no tenga ya',
      waitsFor:
        '{title} necesita primero {dependency}, y {dependency} aún no ha terminado. No se cambió nada.',
      mergeFailed: 'No se pudo fusionar {branch} en {target}: {reason}. No se cambió nada.'
    },
    batchFailed:
      'Las tareas {branches} no se pudieron poner en {target}: {reason}. No se cambió nada.',
    asideNotAdded:
      'Fusión de {branch} hecha, pero git no pudo volver a incorporar los archivos que estaban fuera de git: {reason}. Si la carpeta del proyecto los muestra como cambiados, añádelos con git add.',
    asideNotPutBack:
      'No se pudieron devolver los archivos fuera de git apartados para fusionar {branch}: {reason}. Están en {path}.',
    inTheWay: {
      line: '{title} añade archivos que la carpeta del proyecto ya tiene fuera de git, con otro contenido:',
      files: 'Archivos fuera de git que difieren',
      setAside: 'Apartar copias y fusionar',
      setAsideTitle:
        'Mueve estos archivos a una carpeta junto al proyecto, con su nombre más -before-merge y la fecha, y luego fusiona',
      cancel: 'Cancelar',
      autopilot:
        'la carpeta del proyecto tiene archivos fuera de git con otro contenido que el que añade: {paths}. Acéptala para apartarlos y fusionar.'
    },
    copiesAside: {
      noFolder:
        'No se pudo crear {path} para apartar los archivos fuera de git: {reason}. No se movió nada.',
      otherVolume:
        '{path} está en otro disco que la carpeta del proyecto, así que los archivos fuera de git no se apartaron allí. No se movió nada.',
      putBack:
        'La fusión falló y los archivos apartados volvieron a la carpeta del proyecto. {reason}',
      conflict:
        '{title} choca con {target} y volvió a su constructor. Los archivos fuera de git siguen donde estaban en la carpeta del proyecto.',
      done: 'Se fusionó {title}. Los archivos fuera de git que reemplazó están en {path}.'
    },
    readyCheckedOut:
      'Una carpeta tiene la rama {branch} activa, así que Moly no puede añadirle cambios. Cambia esa carpeta a otra rama e inténtalo de nuevo. No se cambió nada.',
    cleanupFailed: 'La tarea está en {target}, pero no se pudo eliminar su worktree: {message}',
    noChangeNotRemoved:
      '{title} no necesitó cambios de código, pero no se pudo eliminar su worktree, así que sigue en Lista: {reason}',
    noChangeBranchLeft:
      '{title} no necesitó cambios de código y se cerró, pero no se pudo eliminar su rama {branch}: {reason}',
    noChangeUnexplained: 'El constructor no dijo por qué.',
    noChange: {
      title: 'Sin cambios de código',
      label: 'Sin cambios de código: {title}',
      line: 'Sin cambios de código en {title}. El constructor dice: {reason}',
      close: 'Cerrar como hecha',
      sendBack: 'Devolver'
    },
    discardLocked: 'La tarea se está eliminando.',
    leftoverUnread: 'Se conservó {title}: Moly no pudo saber si tiene trabajo propio ({message}).',
    discardFailed:
      'No se eliminó {title} y sigue como estaba: no se pudo eliminar su worktree o su rama ({message}). Inténtalo de nuevo.',
    pull: {
      ghFailed: 'gh falló: {reason}',
      unreadable: 'gh respondió algo que Moly no pudo leer: {output}',
      pushFailed: 'No se pudo subir {branch} a GitHub: {reason}',
      noGithub: 'GitHub ya no está conectado en este proyecto',
      behind:
        '{title} está en {target} en GitHub, pero {target} en la carpeta del proyecto no pudo ponerse al día: {reason}',
      roundsFailed:
        'El pull request sigue sin poder fusionarse tras {count} rondas de correcciones:\n{prompt}'
    },
    sentPull: {
      behind:
        'El pull request #{number} está fusionado en GitHub, pero {target} en la carpeta del proyecto no pudo seguirlo: {reason}. No se forzó nada; haz commit de los cambios de allí o apártalos y luego haz pull de {target}.',
      readyKept:
        '{title} choca con {target} tal como GitHub lo fusionó, así que la rama lista para enviar se dejó como estaba. Envía {title} cuando se corrija.',
      readyFailed: 'La rama lista para enviar no pudo seguir a GitHub tras la fusión: {reason}',
      cleanupFailed: 'No se pudo eliminar el worktree de la corrección: {message}',
      fixStuck:
        'el constructor de la corrección se detuvo; su worktree se conserva para que lo revises',
      fixGone: 'el worktree de la corrección ya no existe',
      noFix:
        'el constructor de la corrección no hizo ningún commit; su worktree se conserva para que lo revises'
    },
    send: {
      refused: {
        notReady:
          'La tarea {id} no espera a enviarse a GitHub. propose_pull_requests lista las que sí.'
      }
    },
    homeBehind:
      'El planificador lee código que puede ir por detrás de {target}: el worktree del orquestador no pudo ponerse al día ({reason}).',
    stop: {
      plan: 'Este plan {what}.',
      changes: 'Esta tarea {what}.',
      more: '{shown} y {count} más',
      does: {
        'deleting-data': 'elimina datos ({where})',
        'database-changes': 'cambia la base de datos ({where})',
        payments: 'toca código de pagos ({where})',
        access: 'cambia la entrada o el acceso ({where})',
        secrets: 'toca secretos ({where})'
      }
    },
    autopilot: {
      title: 'Piloto automático',
      'ask-me': 'Preguntarme',
      full: 'Piloto automático total',
      askMeLine: 'Apruebas cada plan y aceptas cada tarea terminada.',
      fullLine:
        'Los planes empiezan en cuanto pasan su verificación; luego los agentes construyen, verifican y corrigen solos.',
      fullLineUnchecked:
        'Los planes empiezan en cuanto están listos; luego los agentes construyen, verifican y corrigen solos.',
      merge: 'Aceptar automáticamente',
      mergeLine:
        'Desactivado: cada tarea terminada espera tu “Aceptar”. Activado: se fusiona en cuanto pasan todas las verificaciones.',
      mergeFullOnly: 'Solo con Piloto automático total.'
    },
    checks: {
      title: 'Verificaciones',
      edit: 'Editar en Skill Manager',
      summary: 'Verificaciones: {flow}',
      none: 'Sin verificaciones',
      noFlow: 'Ninguna',
      gone: '“{name}” ya no está en Skill Manager. Elige otro preajuste, o Ninguna.',
      wrongKind: {
        plan: '“{name}” no es un preajuste de verificación de planes. Elige otro preajuste, o Ninguna.',
        code: '“{name}” no es un preajuste de verificación de código. Elige otro preajuste, o Ninguna.'
      },
      beforePlan: 'Verificación del plan',
      beforePlanLine:
        'Cuando el planificador escribe el plan, antes de que los agentes lo construyan.',
      beforePlanNone: 'Los planes empiezan sin verificación',
      afterTask: 'Verificación de la tarea',
      afterTaskLine:
        'Cuando se construye una tarea: revisa el código, hace corregir las observaciones y luego ejecuta las pruebas del proyecto.',
      afterTaskNone: 'Solo las pruebas del proyecto',
      recheckAfterFixes: 'Nueva verificación tras correcciones',
      recheckAfterFixesLine:
        'Lo que las verificaciones vuelven a leer una vez corregidas sus observaciones.',
      recheckAfterFixesChoice: {
        changes: 'Solo cambios',
        full: 'Completa',
        off: 'Desactivada'
      },
      recheckAfterFixesLines: {
        changes: 'Solo lo que cambiaron las correcciones',
        full: 'Toda la tarea de nuevo',
        off: 'Las correcciones pasan directo a las pruebas del proyecto'
      },
      runAllTests: 'Ejecutar todas las pruebas',
      runAllTestsLine:
        'Las pruebas, la compilación y las e2e del proyecto en main, una vez por cada lote de tareas. El trabajo va a GitHub solo cuando pasan.',
      fullRunCommand: 'Comando para todas las pruebas',
      fullRunCommandLine:
        'Déjalo vacío para ejecutar los scripts que se muestran. Se ejecuta en una copia temporal de main, sin instalar dependencias. Se divide por espacios, así que no se entienden comillas ni sintaxis de shell.',
      fullRunNothingDetected:
        'Nada que ejecutar: no hay package.json o no tiene script test, build ni e2e',
      fullRunDetectFailed: 'No se pudieron leer los scripts de este proyecto.',
      runAllTestsChoice: {
        'stops-and-every-10': 'Cuando el trabajo se detiene y cada 10 tareas',
        stops: 'Cuando el trabajo se detiene',
        off: 'Desactivado'
      },
      runAllTestsOffLine: 'El trabajo va a GitHub sin todas las pruebas',
      runAllTestsDefault: 'Predeterminado',
      note: 'Cada verificación se ejecuta en su propia sesión de agente, no en la que escribió el código.'
    },
    tests: {
      title: 'Pruebas',
      perTask: 'Pruebas por tarea',
      own: 'Solo las de la tarea',
      all: 'Todas',
      lines: {
        own: 'La comprobación de tipos y las pruebas relacionadas con lo que cambia la tarea. Se ejecutan todas las pruebas cuando una tarea cambia algo de lo que dependen todas.',
        all: 'Todas las pruebas en cada ronda de cada tarea. Más lento.'
      },
      oneTask: 'Pruebas de una tarea',
      oneTaskLine:
        'Déjalo vacío para usar el comando que se muestra. {files} representa los archivos cambiados y {packages}, los paquetes de Go con cambios.',
      nothingDetected: 'No se encontró ninguna: las tareas solo ejecutan la comprobación de tipos',
      detectFailed: 'No se pudo leer el ejecutor de pruebas de este proyecto.'
    },
    setup: {
      title: 'Dependencias',
      command: 'Comando de instalación',
      commandLine:
        'Instala las dependencias de una tarea en su worktree. Déjalo vacío para usar el comando que se muestra, deducido del lockfile del proyecto.',
      nothingDetected: 'No se encontró ninguno: las tareas empiezan sin instalar nada',
      detectFailed: 'No se pudieron leer los archivos de este proyecto.'
    },
    selfUpdate: {
      title: 'Actualizaciones',
      ready: {
        one: 'Moly {version} está lista · {count} tarea',
        many: 'Moly {version} está lista · {count} tareas'
      },
      update: 'Actualizar Moly desde su propio proyecto',
      updateLine: {
        on: 'Moly prepara una actualización con el trabajo que fusiona aquí y ofrece reiniciar con ella. Si no eliges «Más tarde», se reinicia sola tras 15 minutos de calma.',
        off: 'Moly se queda como está instalada; la actualizas tú.'
      },
      manualOnWindows:
        'En Windows, Moly no se actualiza sola. Para actualizarla, ejecuta el nuevo instalador sobre esta versión; tus datos se conservan.'
    },
    pace: {
      title: 'Ritmo y seguridad',
      default: 'Predeterminado',
      tasksAtOnce: 'Tareas a la vez',
      tasksAtOnceLine:
        'Más es más rápido, pero gasta antes los límites de tu plan. El resto espera su turno.',
      atOnce: '{count} a la vez',
      auto: 'Auto',
      autoLine:
        'Ejecuta una tarea por núcleo, hasta el 90% de los núcleos de este equipo, redondeando hacia abajo, con un mínimo de una tarea.',
      oneAtOnce: 'Una tras otra, lo que menos gasta de tu plan',
      unlimited: 'Sin límite',
      unlimitedLine:
        'Lo más rápido, y lo que más rápido gasta los límites de tu plan. Solo se frena mientras el Mac está ocupado o su memoria está llena.',
      running: {
        one: '{count} tarea en marcha ahora',
        many: '{count} tareas en marcha ahora'
      },
      runningHeld: '{running} · Más esperan: {reason}.',
      holdReason: {
        tasksAtOnce: 'el límite de este proyecto',
        thisMac: 'el límite de todo el Mac',
        memory: 'la memoria del Mac está llena',
        load: 'el Mac está ocupado'
      },
      questions: 'Si no respondes una pregunta',
      questionsLine:
        'El agente elige la respuesta que sugirió y lo anota en la tarea. Las demás tareas nunca esperan.',
      afterHours: {
        one: 'Tras {count} hora',
        many: 'Tras {count} horas'
      },
      afterMinutes: 'Tras {count} minutos',
      hourLine: 'El agente sigue su sugerencia tras una hora',
      never: 'Nunca, espérame',
      neverLine: 'Solo esa tarea espera hasta que respondas',
      quietHours: 'Horas de silencio',
      quietHoursLine:
        'El tiempo de una pregunta se para por la noche, así que no se decide nada mientras no estás.',
      quietSpan: '{from}–{to}',
      quietOff: 'Desactivadas',
      quietOffLine: 'El tiempo corre día y noche',
      watchStalls: 'Vigilar tareas paradas',
      watchStallsLine: {
        on: 'Una tarea que deja de avanzar se detecta y se pone en marcha.',
        off: 'Una tarea que deja de avanzar espera hasta que lo notes.'
      },
      alwaysAsk: 'Preguntarme siempre antes de',
      alwaysAskLine:
        'Incluso con piloto automático total, un plan o los cambios de una tarea que hagan algo de esto esperan tu visto bueno.',
      reasons: {
        'deleting-data': 'Eliminar datos',
        'database-changes': 'Cambios en la base de datos',
        payments: 'Pagos',
        access: 'Acceso y entrada',
        secrets: 'Secretos y claves'
      }
    },
    stopped: {
      title: {
        one: 'Te espera · {count} tarea',
        many: 'Te espera · {count} tareas'
      },
      label: 'Te espera: {title}',
      never: 'El piloto automático nunca hace esto por su cuenta.',
      others: 'Todo lo que no te espera sigue adelante.',
      approve: {
        plan: 'Aprobar este plan',
        changes: 'Aprobar estos cambios'
      },
      show: {
        plan: 'Mostrar el plan',
        changes: 'Mostrar la tarea'
      },
      keep: {
        plan: 'Retenerlas',
        changes: 'Apartarla'
      }
    },
    run: {
      withEffort: '{name} · {effort}'
    },
    whoReviews: {
      title: 'Quién revisa',
      lead: 'El agente, modelo y esfuerzo para las comprobaciones.',
      missingSkill: '{agent} no puede ver {skill}.'
    },
    whoBuilds: {
      title: 'Quién construye qué',
      lead: 'El planificador planifica cada objetivo, puntúa cada tarea del 1 al 10 y la da al nivel de ese rango. Puedes cambiar el nivel de cualquier tarea de un plan.',
      level: 'Nivel {level}',
      plannerRow: 'Planificador',
      range: '{from}–{to}',
      from: '{from}–',
      lower: 'Bajar: {label}',
      higher: 'Subir: {label}',
      agent: 'Agente para {row}',
      model: 'Modelo para {row}',
      effort: 'Esfuerzo para {row}',
      defaultModel: 'Modelo predeterminado',
      defaultEffort: 'Esfuerzo predeterminado',
      noAccountInSpace: 'sin cuenta en este espacio',
      noFreeAccount: 'No hay cuenta libre de {agent}',
      addLevel: '+ Añadir nivel',
      removeLevel: 'Quitar {row}'
    },
    plan: {
      label: 'Plan de {goal}',
      failed: {
        'not-started': 'El planificador no pudo empezar',
        stopped: 'El planificador se detuvo antes de hacer un plan',
        'no-plan': 'El planificador terminó sin un plan'
      },
      again: 'Planificar de nuevo',
      ready: {
        one: 'Plan listo · {count} tarea',
        many: 'Plan listo · {count} tareas'
      },
      readyLine:
        'Arriba está lo que obtendrás, tarea por tarea, en el orden en que se construye. Aprueba una vez y los agentes construyen y verifican todo solos; solo sabrás de ellos con una pregunta o cuando una tarea esté lista para ti.',
      why: 'Nada cambia en tu proyecto antes de que apruebes. Para cambiar el plan, dile al orquestador qué cambiar.',
      approve: 'Aprobar',
      approving: 'Aprobando…',
      change: 'Decirle qué cambiar',
      startsFirst: 'empieza primero',
      after: 'después de {titles}',
      size: '{complexity}/10',
      sizeWord: ' · {size}',
      sizes: {
        small: 'pequeña',
        medium: 'mediana',
        large: 'grande'
      },
      sizeTitle: 'Complejidad, del 1 al 10',
      drop: 'Descartar esta tarea',
      dropLabel: 'Descartar {title}',
      undo: 'Deshacer',
      undoLabel: 'Conservar {title}',
      details: 'Detalles de {title}',
      how: 'Cómo',
      watchOut: 'Cuidado con',
      changeAgent: 'Cambiar el agente de {title}',
      builds: 'construye {from}–{to}',
      buildsNone: 'no construye nada por la regla',
      complexityLine: '{complexity} de 10 · {builder} construye {from}–{to}',
      fallback: '{wanted} no tiene cuenta en este espacio, así que la construye {builder}',
      allDropped:
        'Todas las tareas de este plan están descartadas. Conserva al menos una o dile al orquestador qué cambiar.',
      notChecking: 'Este plan ya no se está verificando',
      checking: {
        title: 'Un segundo agente está verificando el plan',
        starts: 'No hay que pulsar nada: empieza solo cuando pase la verificación.',
        why: '¿Quieres verlo antes? Retenlo y esperará tu “Aprobar”.',
        hold: 'Retener para revisarlo',
        holding: 'Reteniendo…'
      },
      held: {
        'check-failed':
          'La verificación del plan encontró observaciones dos veces, así que este plan te espera.',
        'check-stopped': 'La verificación del plan no pudo terminar, así que este plan te espera.',
        author: 'Retuviste este plan para revisarlo.'
      }
    },
    agent: {
      state: {
        step: {
          merged: 'en main'
        }
      },
      refused: {
        noSlot:
          '{title} aún no puede seguir: todos los huecos están ocupados. Reanúdala cuando una tarea termine o se aparte.'
      }
    }
  },
  cleanup: {
    locked: 'Se está limpiando el worktree',
    noPr: 'No hay pull request para {branch}',
    noGithubLogin:
      'Este espacio no tiene una cuenta de GitHub para comprobar el pull request de {branch}. Añade una en los ajustes del espacio.',
    notMerged: 'El PR está en estado {state}, sin fusionar',
    branchAhead: 'La rama {branch} tiene commits que no están en el PR fusionado',
    branchMissing: 'La rama {branch} ya no existe',
    worktreeChanged: 'Falta el worktree o ya no está en la rama {branch}',
    needsPrPolicy: 'Limpiar requiere una política de fusión por pull request',
    prUnreadable: 'No se pudo leer el pull request de {branch}',
    dirty: 'El worktree tiene cambios sin commit',
    branchKept: 'Worktree eliminado; se conservó la rama {branch}: {message}',
    failed: 'No se pudo limpiar el worktree: {message}',
    prFailed: 'No se pudo leer el pull request de {branch}: {message}'
  }
}
