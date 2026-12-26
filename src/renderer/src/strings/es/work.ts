import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const work: Pick<Translation<'es'>, KeysOf<'work'>> = {
  checkpoint: {
    linkNotAllowed:
      'Windows no permitió a Moly restaurar el enlace {path}. Activa el modo de desarrollador en la configuración de Windows y deshaz de nuevo.',
    sparse: 'Los puntos de control no admiten sparse checkouts',
    unmerged: 'Resuelve la fusión antes de enviar un lote',
    untracked:
      'Demasiados archivos sin seguimiento para el punto de control ({count}); añádelos a .gitignore',
    missing: 'Los datos de este punto de control ya no existen',
    conflict:
      'Hay archivos que cambiaron después de este punto de control: {paths}. Resuelve los conflictos antes de revertir',
    unsafePath: 'Esta ruta no es un archivo seguro dentro del worktree',
    changed: 'Un archivo cambió mientras se guardaba el punto de control; inténtalo de nuevo',
    timedOut: 'Guardar el punto de control tardó más de {seconds} s y se detuvo',
    paused:
      'Los puntos de control están en pausa en este worktree durante {minutes} min tras {count} guardados lentos seguidos',
    rollback:
      'La reversión falló y algunos archivos no se pudieron restaurar; sus copias se guardan como archivos .moly-* junto a ellos'
  },
  execution: {
    merge: 'Política de fusión',
    inherit: 'Heredar ({policy})',
    manual: 'Manual',
    pr: 'Pull request',
    'pr-auto': 'Pull request con fusión automática',
    direct: 'Directa',
    localMerge: 'Cómo llega el trabajo terminado a la carpeta local',
    localHint:
      'Este proyecto no tiene remoto. Elige cómo llega el trabajo de una sesión terminada a tu carpeta local {path}.',
    remoteFailed: 'No se pudieron leer los remotos del repositorio de este proyecto.',
    local: {
      ask: 'Preguntarme',
      merge: 'Fusionar automáticamente',
      orchestrator: 'Dar al orquestador',
      manual: 'Manual'
    },
    localLines: {
      ask: 'Una pregunta bajo el chat cuando termina una sesión, antes de fusionar nada.',
      merge:
        'Fusiona en cuanto termina la sesión, con “Deshacer”. Si algo choca o la carpeta tiene cambios sin guardar, pregunta antes.',
      orchestrator:
        'El orquestador verifica el trabajo y luego lo fusiona por turnos con las demás tareas.',
      manual: 'El trabajo se queda en la rama de la sesión; lo fusionas tú.'
    },
    spawnedBy: 'iniciada por {label}',
    queued: 'Esperando memoria libre'
  },
  remove: {
    title: '¿Quitar esta sesión?',
    what: '{agent} · {task}',
    body: 'Moly detiene el agente y elimina el chat de esta sesión, los mensajes en cola con sus imágenes, los archivos de traspaso y el registro de sesión propio del agente. Los archivos y el git del worktree se quedan.',
    bodyNoLog:
      'Moly detiene el agente y elimina el chat de esta sesión, los mensajes en cola con sus imágenes y los archivos de traspaso. Los archivos y el git del worktree se quedan.',
    previous: 'Sus sesiones archivadas también se eliminan ({count}).',
    background: 'Su trabajo en segundo plano se detiene ({count} en curso).',
    helpers: 'Las sesiones que inició se quedan.',
    logUnnamed:
      'El registro de sesión propio de {agent} se queda: Moly no puede deducir el nombre del archivo a partir del ID de esta sesión.',
    unverified:
      '{agent} cambió desde la última vez que Moly lo comprobó. Ejecuta primero la autocomprobación, o partes de su registro de sesión podrían quedarse.',
    openElsewhere: 'Si esta sesión está abierta en una terminal, ciérrala allí primero.',
    undo: 'No se puede deshacer.',
    confirm: 'Quitar',
    removing: 'Quitando…',
    unfinished: 'No se terminó de quitar. Vuelve a quitarla.'
  },
  delete: {
    taskMenu: 'Eliminar worktree…',
    projectMenu: 'Eliminar proyecto…',
    spaceButton: 'Eliminar espacio…',
    taskTitle: '¿Eliminar este worktree?',
    projectTitle: '¿Eliminar este proyecto?',
    spaceTitle: '¿Eliminar este espacio?',
    taskBody:
      'Detiene sus sesiones y luego las elimina junto con sus registros, su carpeta y su rama local.',
    taskStays: 'Su rama remota, el pull request si lo hay y la carpeta del repositorio se quedan.',
    projectBody:
      'Elimina cada worktree de abajo con sus sesiones, registros, carpeta y rama local.',
    projectStays: 'El repositorio {path} se queda, con sus ramas remotas y pull requests.',
    spaceBody:
      'Elimina cada worktree de abajo con sus sesiones, registros, carpeta y rama local, y luego la carpeta personal del modo estricto y la configuración propia de este espacio. Los repositorios, las ramas remotas y los pull requests se quedan.',
    spaceAccounts:
      'Las cuentas mantienen el acceso y conservan sus carpetas; solo desaparece su vínculo con este espacio.',
    noTasks: 'No hay worktrees.',
    noProjects: 'No hay proyectos.',
    checking: 'Buscando trabajo sin guardar…',
    uncommitted: 'Cambios sin commit en su carpeta ({count})',
    commits: 'Commits de este worktree que no están en ningún remoto ni en otra rama ({count})',
    nothingLost:
      'No hay nada sin guardar: su trabajo tiene commit y está en un remoto o en otra rama.',
    checkFailed: 'No se pudo comprobar si hay trabajo sin guardar: {message}',
    previewFailed:
      'No se pudo comprobar qué se perdería, así que no se puede eliminar nada: {message}',
    repoMissing:
      'Falta la carpeta del repositorio {path}, así que a sus worktrees no les quedan ramas que conservar. Se eliminan sus sesiones y las carpetas de worktree que creó Moly.',
    taskRepoMissing:
      'Falta la carpeta del repositorio {path} y su rama local desapareció con ella. Se eliminan sus sesiones, y también su carpeta de worktree si la creó Moly.',
    changed:
      'Algo cambió después de la comprobación, así que no se eliminó nada. Revisa qué se perdería ahora antes de eliminar.',
    noMessage: 'Falló sin decir por qué. Cierra esto e inténtalo de nuevo.',
    failedNotice: 'No se pudo eliminar {name}: {message}',
    busy: '{task}: hay un agente trabajando ahí. Detén primero su turno.',
    lastSpace: 'El último espacio no se puede eliminar.',
    undo: 'No se puede deshacer.',
    confirm: 'Eliminar',
    deleting: 'Eliminando…'
  },
  risk: {
    safe: {
      tests: 'Ejecuta las pruebas del proyecto · No cambia nada',
      checks: 'Busca errores en el código · No cambia nada',
      history: 'Mira el historial del proyecto · No cambia nada',
      reads: 'Solo lee archivos · No cambia nada'
    },
    local: 'Cambia archivos dentro de este worktree',
    outside: 'Sale de este worktree: {what}',
    reasons: {
      deletes: 'elimina archivos',
      network: 'usa la red',
      publishes: 'publica código',
      elsewhere: 'usa archivos en otra parte de este Mac'
    },
    unknown: 'Moly no sabe qué hace esto. Abre el chat y pide a {agent} que lo explique.'
  },
  goal: {
    label: 'Objetivo',
    set: 'Fijar un objetivo',
    setLabel: 'Objetivo para {agent}',
    placeholder: '¿Qué debe lograr {agent}?',
    save: 'Fijar',
    pause: 'Pausar',
    resume: 'Reanudar',
    remove: 'Quitar objetivo',
    unconfirmed: 'Sin confirmar',
    unconfirmedHint: 'Se conservó de antes de recargar. {agent} aún no lo ha comunicado.',
    status: {
      active: 'Activo',
      paused: 'En pausa',
      blocked: 'Bloqueado',
      limited: 'Límite alcanzado',
      complete: 'Completado'
    },
    iterations: {
      one: '{count} iteración',
      many: '{count} iteraciones'
    },
    mark: 'Objetivo: {objective}'
  },
  background: {
    label: 'Trabajo en segundo plano',
    waiting: 'Te esperan: {count}',
    sessions: 'Sesiones',
    tasks: 'Tareas en segundo plano',
    sessionCount: {
      one: '{count} sesión',
      many: '{count} sesiones'
    },
    taskCount: {
      one: '{count} tarea',
      many: '{count} tareas'
    },
    countRunning: '{counts} en curso',
    stopSessions: 'Detener sesiones',
    stopTasks: 'Detener tareas',
    stopAllTitle: 'Detiene: {work}',
    stoppedSession: 'sesión “{name}”',
    kind: {
      helper: 'ayudante',
      shell: 'shell',
      workflow: 'flujo de trabajo',
      monitor: 'monitor',
      task: 'tarea'
    },
    lastTool: 'Última herramienta · {tool}',
    toolUses: {
      one: '{count} uso de herramientas',
      many: '{count} usos de herramientas'
    },
    context: 'contexto',
    stop: 'Detener',
    stopLabel: 'Detener {name}',
    stopAll: 'Detener todo',
    ask: 'Preguntar',
    askLabel: 'Preguntar por {name}',
    openLabel: 'Ver detalles de {name}',
    command: 'Comando',
    output: 'Última salida',
    outputUnavailable: 'No se pudo leer la salida.',
    helperCannotStop: 'No se puede detener por separado'
  },
  writes: {
    waiting: 'Esperando a que {label} termine su turno',
    waitingForEdit: 'Esperando a que termine una edición de este worktree',
    busy: '{label} está editando este worktree. Inténtalo de nuevo cuando termine.',
    editing: 'Hay otra edición de este worktree en curso. Inténtalo de nuevo cuando termine.'
  },
  work: {
    checker: {
      name: '{skill} · {title}',
      startFailed: 'Moly no pudo iniciar la verificación {skill} de “{title}”: {message}',
      gaveUp:
        'La verificación {skill} de “{title}” terminó sin informe, incluso tras {count} recordatorios. Abre su sesión para ver por qué.',
      couldNotRun: 'la verificación {skill} no pudo ejecutarse: {reason}',
      didNotReport: 'la verificación no entregó informe tras {count} recordatorios',
      couldNotStart: 'la verificación no pudo iniciarse: {message}',
      noAgentStarts:
        'ningún agente puede iniciarse en este espacio; añade una cuenta en los ajustes del espacio',
      noAgentSees:
        'ningún agente de aquí ({agents}) ve la habilidad {skill}; hazla visible para uno de ellos en Skill Manager'
    },
    flow: {
      invalid:
        'Un preajuste de verificación necesita al menos una habilidad, cada una una sola vez.',
      placeFailed:
        'No se pudieron colocar todas las habilidades añadidas en el espacio de esta sesión, así que el preajuste de verificación no cambió. Las copias ya colocadas se quedan en el espacio.\n{reasons}',
      noSpace:
        'El proyecto de esta sesión no tiene un espacio donde colocar las habilidades añadidas.'
    },
    unknownItem: 'No existe el elemento de trabajo {item}. Elementos de trabajo: {items}.',
    saveFailed: 'Moly no pudo guardar este informe. Inténtalo de nuevo.',
    loadFailed: 'No se pudieron leer las verificaciones de esta sesión ({code}).',
    badChain: 'El archivo de verificaciones de esta sesión tiene un nombre que Moly no puede usar.',
    status: {
      building: 'En construcción',
      checking: 'En verificación',
      closed: 'Cerrado por el autor',
      checkingStep: 'En verificación · paso {n} de {of}',
      stuck: {
        one: 'Atascado · avisado {count} vez',
        many: 'Atascado · avisado {count} veces'
      },
      done: 'Listo'
    },
    pip: {
      passed: 'superado',
      'self-check': 'autoverificación',
      skipped: 'omitido',
      running: 'en curso',
      waiting: 'en espera',
      'no-report': 'sin informe',
      'lost-contact': 'sin contacto'
    },
    line: {
      open: 'Abrir preajuste de verificación',
      step: 'paso {n} de {of}',
      stuck: {
        one: 'atascado, avisado {count} vez',
        many: 'atascado, avisado {count} veces'
      },
      moreBuilding: {
        one: '{count} más en construcción',
        many: '{count} más en construcción'
      },
      moreChecking: {
        one: '{count} más en verificación',
        many: '{count} más en verificación'
      },
      remarksFixed: '{remarks} · corregidas: {fixed}',
      declined: {
        one: '{count} observación importante rechazada',
        many: '{count} observaciones importantes rechazadas'
      }
    },
    panel: {
      tab: 'Preajuste de verificación',
      close: 'Cerrar panel',
      heading: 'Preajuste de verificación de esta sesión',
      source: 'De “{name}”',
      fixesStep: 'Correcciones',
      testsOnlyStep: 'Solo pruebas',
      testsOnlyChecked: 'se verificó que las pruebas siguen comprobando lo mismo',
      work: 'Trabajo',
      counts: 'Abiertos: {open} · Listos: {done}',
      selfCheck: 'autoverificación',
      skipped: 'omitido por el autor',
      running: 'en curso…',
      waiting: 'en espera',
      afterChecks: 'tras las verificaciones',
      fixesWaiting: 'esperando decisiones',
      noReport: 'sin informe desde hace {minutes} min',
      lostContact: 'la sesión perdió el contacto',
      closedUnreported: 'cerrado sin informe',
      fixesDone: 'listas',
      noRemarks: 'sin observaciones',
      remarks: {
        one: '{count} observación',
        many: '{count} observaciones'
      },
      fixed: 'corregidas: {count}',
      declined: 'rechazadas: {count}',
      remarkFixed: 'Corregida',
      remarkDeclined: 'Rechazada',
      remarkOutside: 'Fuera de este trabajo',
      remarkOpen: 'Sin decisión aún',
      look: 'Merece un vistazo',
      lookStuck:
        'El agente se detuvo antes de terminar las verificaciones, incluso tras recibir avisos.',
      lookDeclined: 'Se rechazó una observación importante: “{remark}”',
      lookReason: 'Agente: {reason}',
      fixAnyway: 'Corregir de todos modos',
      dismiss: 'Descartar',
      runAgain: 'Ejecutar de nuevo',
      skipStep: 'Omitir este paso',
      closeItem: 'Cerrar el elemento',
      undoSkip: 'Deshacer omisión',
      reopen: 'Reabrir',
      runAsk: '¿Ejecutar {step} de nuevo?',
      runBody: 'Moly vuelve a iniciar esta verificación de «{title}».',
      runBusy: 'Iniciando…',
      skipAsk: '¿Omitir {step}?',
      skipBody:
        'El paso queda omitido por el autor y «{title}» sigue sin su informe. Puedes deshacerlo.',
      skipBusy: 'Omitiendo…',
      closeAsk: '¿Cerrar «{title}»?',
      closeBody:
        'El elemento termina con las observaciones que tiene; los informes que aún lleguen se guardan. Puedes reabrirlo.',
      closeBusy: 'Cerrando…',
      unchecked: 'Editado sin ningún elemento de trabajo abierto',
      checkChanges: 'Verificar estos cambios',
      edit: 'Editar',
      apply: 'Aplicar',
      undoRemove: 'Volver a añadir',
      added: 'añadida',
      removed: 'quitada',
      find: 'Buscar una habilidad',
      fromLibrary: 'De la biblioteca',
      noMatch: 'Ninguna habilidad de la biblioteca coincide.',
      applyHint:
        'Se aplica a los elementos de trabajo aún en construcción y a los nuevos. Los que están en verificación conservan sus pasos.',
      saveAs: 'Guardar como preajuste de verificación…',
      saveName: 'Nombre del preajuste de verificación',
      save: 'Guardar',
      saved: 'Guardado como “{name}” en Skill Manager.',
      turnOff: 'Desactivar el preajuste de verificación en esta sesión',
      turnOffChecks: 'Desactivar verificaciones',
      offHint: 'No se ejecutará ninguna verificación para el trabajo nuevo en esta sesión.',
      checksOff:
        'Las verificaciones están desactivadas para el trabajo nuevo. Siguen abiertos: {items}.',
      done: 'Listos: {count}',
      empty: 'Aún no hay elementos de trabajo. El agente abre uno por cada parte del trabajo.'
    },
    dot: {
      stuck: 'Atascado: el agente se detuvo antes de terminar las verificaciones',
      declined: 'Se rechazó una observación importante',
      landed: 'La rama se fusionó con pasos pendientes'
    },
    noUnchecked: 'No hay cambios sin verificar.',
    skip: {
      skipped: '{step} ya está omitido.',
      building:
        '{item} aún se está construyendo, así que todavía no hay comprobaciones que omitir ni cerrar.',
      reported: '{step} ya envió su informe, así que no hay nada que omitir.',
      notSkipped: '{step} no se omitió, así que no hay nada que deshacer.'
    },
    close: {
      done: '{item} ya está hecho, así que no hay nada que cerrar.',
      notClosed: '{item} no se cerró, así que no hay nada que reabrir.'
    },
    runAgain: {
      done: '{item} ya está hecho, así que no hay nada que volver a ejecutar.',
      notWaiting: '{step} no espera ningún informe, así que no hay nada que volver a ejecutar.',
      running: '{step} sigue ejecutándose en su propia sesión.',
      fixingTests:
        'Aquí se están arreglando pruebas fallidas, y solo las pruebas comprueban ese arreglo. Las comprobaciones se ejecutan cuando pasen.',
      toolsOff:
        'Esta sesión ya no puede informar de comprobaciones, así que el paso no puede volver a ejecutarse aquí. Omítelo o cierra el elemento.'
    },
    notDeclined: '{finding} no se rechazó, así que no hay nada que devolver.',
    notActive: 'Esta sesión ya no está activa.',
    checksOff: 'Las comprobaciones ya están desactivadas para esta sesión.',
    lostTools:
      'Las herramientas del flujo de trabajo están desactivadas en esta sesión; no pueden informar: {items}',
    restoreTools: 'Restaurar',
    notLost:
      'Las herramientas del flujo de trabajo de esta sesión no están desactivadas, no hay nada que restaurar.',
    findings: {
      one: '{count} observación',
      many: '{count} observaciones'
    },
    unchecked: {
      one: '{count} cambio sin verificar',
      many: '{count} cambios sin verificar'
    }
  }
}
