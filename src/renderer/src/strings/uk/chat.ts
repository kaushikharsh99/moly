import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const chat: Pick<Translation<'uk'>, KeysOf<'chat'>> = {
  resumeNotice: {
    continued: {
      one: '{count} сесію продовжено {reason}',
      few: '{count} сесії продовжено {reason}',
      many: '{count} сесій продовжено {reason}'
    },
    restart: 'після перезапуску',
    connection: 'після відновлення з’єднання',
    sleep: 'після сну',
    process: 'після переривання агента',
    view: 'Показати',
    hide: 'Сховати',
    close: 'Закрити сповіщення про продовження'
  },
  preview: {
    desktop: 'Комп’ютер',
    tablet: 'Планшет',
    phone: 'Телефон',
    devices: 'Розмір пристрою',
    openInBrowser: 'Відкрити в браузері',
    moreActions: 'Інші дії попереднього перегляду',
    scheme: 'Колірна схема сторінки',
    schemeHint:
      'Перекриває медіазапити CSS. Не діє на стилі з інших доменів, iframe та слухачі змін медіазапитів, створені до перемикання.',
    schemeSystem: 'Системна',
    schemeLight: 'Світла',
    schemeDark: 'Темна',
    schemeFailed: 'Не вдалося застосувати колірну схему до цієї сторінки',
    schemeUnreadable: 'Сторінка неочікувано відповіла на зміну колірної схеми',
    browserUrlRefused: 'У браузері відкриваються лише сторінки http і https',
    deviceClamped: '{device} потребує {width} px; розширте панель або відкрийте на все вікно',
    empty: 'Сторінку не відкрито',
    emptyHint: 'Коли агент запустить dev-сервер, його адреса з’явиться в рядку вище.',
    suggestHint: 'Dev-сервер працює за адресою {url}.',
    title: 'Попередній перегляд',
    url: 'URL попереднього перегляду',
    back: 'Назад',
    forward: 'Вперед',
    reload: 'Оновити',
    close: 'Закрити попередній перегляд',
    full: 'На все вікно',
    restore: 'Повернути в панель',
    separate: 'Окреме вікно',
    detached: 'Відкрито в окремому вікні',
    dock: 'Повернути',
    driven: 'Керує {label}',
    openUrl: 'Відкрити {url}',
    resize: 'Змінити розмір попереднього перегляду',
    invalidUrl: 'У попередньому перегляді відкриваються лише сторінки http, https і about:',
    captureFailed: 'Не вдалося зробити знімок попереднього перегляду: сторінка не дала кадру',
    loadFailed: 'Не вдалося завантажити сторінку попереднього перегляду',
    downloadBlocked: '{filename} — це завантаження, а попередній перегляд не зберігає файли',
    hostUnavailable: 'Вікно попереднього перегляду недоступне',
    pageTimeout: 'Сторінка не відповіла вчасно'
  },
  directEdit: {
    notFound: 'Не вдалося знайти елемент у коді',
    ambiguous: 'У коді цьому елементу відповідає більше одного',
    ambiguousClass: 'Неможливо визначити, який клас задає цю властивість',
    unparsable: 'Не вдалося розібрати файл коду',
    dynamic: 'Елемент має динамічні атрибути або вміст',
    shared: 'Спільний компонент {component}, місць: {places}',
    sharedUnknown: 'Не вдалося визначити, чи {component} спільний',
    notInTheme: 'Вибране значення не входить у тему проєкту',
    inlineOverride: 'Вбудований стиль перекриває цю властивість',
    conflict: 'Клас для окремої сторони конфліктує з цією зміною',
    summary: {
      one: 'Змінює {count} елемент, створений цим рядком',
      few: 'Змінює {count} елементи, створені цим рядком',
      many: 'Змінює {count} елементів, створених цим рядком'
    },
    unavailable: 'Виберіть один елемент із перевіреним рядком коду, щоб змінити його напряму',
    pickAgain: 'Сторінка змінилася після вибору елемента. Виберіть його ще раз.',
    pinGone: 'Позначку прибрано. Позначте елемент ще раз, щоб змінити його.',
    stale: '{file} змінився після вибору елемента. Виберіть його ще раз.',
    undoChanged: '{file} змінився після редагування, тож скасування перезапише його.',
    notText: '{file} не є текстом UTF-8, тому його не можна змінити напряму',
    noHotReload:
      'Гаряче перезавантаження ще не спрацювало. Оновіть попередній перегляд, щоб перевірити зміну.',
    nothingToApply: 'Спершу виберіть значення з теми',
    nothingToSend: 'Агентові надсилається лише зміна, яку не вдається записати',
    nothingToUndo: 'Немає зміни, яку можна скасувати'
  },
  compact: {
    alreadyCompacting: 'Ця сесія вже стискає контекст.',
    missingFile: 'Файл передачі не знайдено',
    freshContext: 'Чистий контекст · той самий worktree, той самий акаунт',
    recoveredFresh: 'Не вдалося завантажити історію сесії. Роботу продовжено в новій сесії.',
    historyUnavailable: 'Не вдалося завантажити історію цієї сесії: {message}',
    compacting: 'Стискання…',
    more: 'Інші способи стиснути контекст',
    menuLabel: 'Звільнити контекст · у {agent} заповнено',
    fresh: 'Передача в нову сесію',
    savedStopped: 'Стиснення зупинено. Передачу збережено в {file}.',
    nativeInterrupted: 'Стиснення не завершилося. Продовжуємо зі збереженою передачею.',
    nativeFailed: 'Стиснення не вдалося: {message}. Продовжуємо зі збереженою передачею.',
    smartHint: '{agent} пише передачу, стискає контекст і продовжує в тій самій сесії.',
    freshHint:
      '{agent} пише файл передачі й продовжує в новій сесії в цьому worktree, на тому самому акаунті',
    recommended: 'Рекомендовано',
    nativeHint: '{agent} підсумовує в тій самій сесії; деталі можуть загубитися.',
    contents:
      'Ціль, рішення, поточний стан, змінені файли, що зроблено і що лишилося, наступні кроки, відкриті питання, як перевірити',
    file: 'Файл передачі',
    fileHelp: 'Агент пише його перед стисненням або новою сесією.',
    kept: 'Зберігається разом із сесією.',
    openNext: 'Відкрити новішу сесію',
    openHistory: 'Відкрити архівну сесію {agent}',
    fallback: 'Не вдалося написати передачу; використано власну команду /compact агента {agent}.',
    recovered:
      'Не вдалося завантажити історію сесії. Роботу продовжено в новій сесії зі збереженою передачею.',
    invalidFile: 'Це не файл передачі',
    readOnly: 'Ця сесія — історія лише для читання.',
    native: 'Власна команда /compact агента',
    handover: 'Передача worktree',
    view: 'Переглянути',
    save: 'Зберегти'
  },
  history: {
    mergePending:
      'Файли історії ({count}) конфліктують зі спільною історією; копії цього акаунта збережено в папках .moly-merge-pending у {path}',
    differentDisks: 'Папка акаунтів і спільна історія на різних дисках',
    wrongLink: '{dir} посилається на {target}, а не на {sharedDir}',
    failed: 'Не вдалося зробити історію спільною: {message}. Перемикання на цей акаунт скасовано.',
    unshared: 'Історія {label} не спільна',
    notShareable: 'Windows не може зв’язувати папки на мережевому диску ({path})'
  },
  permissionModes: {
    ask: {
      name: 'Питати дозволу',
      description: 'Спершу питає, крім читання й того, що вже дозволено',
      claude:
        'Питає перед кожною зміною файлу й кожною командою, яку не дозволяють його правила дозволів. Команди, що лише читають, як-от ls, виконуються без питань.',
      codex:
        'Виконує команди в пісочниці лише для читання, тож читання будь-де на диску відбувається без питань. Питає перед кожною зміною файлу, кожною командою, що пише, комітами git і доступом до мережі.',
      grok: 'Питає перед кожною зміною файлу й кожною командою. Читання відбувається без питань: у Grok немає налаштування, щоб питати про нього.'
    },
    'accept-edits': {
      name: 'Приймати зміни',
      description: 'Приймає зміни файлів без питань; інші дії — за його правилами',
      claude:
        'Без питань приймає зміни файлів і файлові команди, як-от mkdir, mv і rm, у worktree. Інші команди — за його правилами дозволів.',
      codex:
        'Виконує зміни й команди без питань, поки вони пишуть лише у worktree або тимчасові папки. Питає, перш ніж писати деінде, зокрема перед комітами git, і перед доступом до мережі.',
      grok: 'Без питань приймає зміни файлів у папці worktree. Питає перед кожною командою. Читання відбувається без питань.'
    },
    'approve-for-me': {
      name: 'Схвалювати за мене',
      description:
        'Більшість запитів вирішує рецензент агента; Codex може відмовитися від заблокованих мережевих команд',
      claude:
        'Рецензент Claude схвалює або блокує кожну дію, про яку треба було б питати, і питає вас, коли не може вирішити. Де Claude не може рецензувати, сесія працює в режимі «Приймати зміни» й пояснює чому.',
      codex:
        'Виконує зміни й команди у worktree і тимчасових папках без рецензії. Запити піти далі, як-от коміт, вирішує автоматична рецензія Codex; деякі все ж можуть дійти до вас. Codex може відмовитися від команд, які блокує пісочниця, зокрема мережевих, замість того щоб надіслати їх на рецензію. «Повний доступ» дозволяє мережеві команди в тій самій пісочниці.',
      grok: 'У Grok немає рецензента, тож сесія працює в режимі «Приймати зміни».'
    },
    full: {
      name: 'Повний доступ',
      description: 'Ніколи не питає перед змінами чи командами',
      claude:
        'Виконує кожну зміну й команду без питань. Moly також схвалює ті кілька перевірок, які Claude все ж піднімає.',
      codex:
        'Ніколи не питає. Зміни й команди виконуються в пісочниці, що пише лише у worktree і тимчасові папки, з доступом до мережі.',
      grok: 'Moly схвалює кожен запит Grok: команди й зміни файлів будь-де на диску.'
    }
  },
  chatText: {
    notice: 'Текст чату {size}%',
    invalid: 'Розмір тексту чату — від {min}% до {max}% із кроком {step}%.'
  },
  status: {
    agentWorking: 'Агент працює',
    backgroundTasks: {
      one: 'Виконується {count} фонове завдання',
      few: 'Виконуються {count} фонові завдання',
      many: 'Виконується {count} фонових завдань'
    },
    waiting: 'Чекає на вас',
    error: 'Помилка',
    paused: 'На паузі',
    done: 'Готово',
    running: 'Виконується',
    queued: 'У черзі',
    idle: 'Без роботи',
    info: 'Інформація',
    warning: 'Попередження',
    disconnected: 'Немає зв’язку'
  },
  newSession: {
    title: 'Нова сесія в «{task}»',
    separator: '·'
  },
  queue: {
    title: 'У черзі',
    label: 'Запити в черзі',
    edit: 'Змінити запит у черзі',
    delete: 'Видалити запит із черги',
    up: 'Підняти запит',
    down: 'Опустити запит',
    drag: 'Перетягніть, щоб змінити порядок',
    sendNow: 'Надіслати зараз',
    messageHint: 'Чекає на ваше наступне повідомлення',
    steer: 'Скерувати',
    steerHint:
      'Надіслати в поточний хід. Claude одразу береться до нього: зупиняє поточний крок і переводить запущений інструмент у фон, крім випадків, коли відкрито запит дозволу.',
    save: 'Зберегти',
    continue: 'Продовження після переривання',
    spawn: 'Worktree помічника',
    handoff: 'Передача'
  },
  chat: {
    toolRawName: 'Інструмент',
    toolCommands: 'Команди: {commands}',
    toolInput: 'Вхідні дані',
    toolResult: 'Результат',
    toolError: 'Помилка',
    toolSession: 'Сесія',
    toolCalls: 'Виклики',
    toolLastCall: 'Останній виклик із {count}',
    toolNoResult: 'Немає результату',
    toolTitles: {
      list_sessions: 'Показав сесії',
      read_session: 'Прочитав сесію',
      send_message: 'Надіслав повідомлення',
      create_task: 'Створив worktree',
      create_session: 'Створив сесію',
      wait_for_session: 'Очікує',
      list_skills: 'Показав навички',
      skill_status: 'Прочитав стан навички',
      request_skill: 'Запросив навичку',
      request_secret: 'Запросив секрети',
      start_work: 'Почав роботу',
      work_built: 'Завершив збірку',
      report_check: 'Повідомив про перевірку',
      report_fixes: 'Повідомив про виправлення',
      work_status: 'Прочитав стан роботи',
      orchestrator_status: 'Прочитав стан оркестратора',
      add_goal: 'Додав ціль',
      reprioritise: 'Змінив пріоритет цілі',
      hold_goals: 'Призупинив цілі',
      resume_goals: 'Відновив цілі',
      put_aside_task: 'Відклав завдання',
      cancel_goal: 'Скасував ціль',
      delete_goal: 'Видалив ціль',
      resume_task: 'Відновив завдання',
      retry_task: 'Повторив завдання',
      stop_full_run: 'Зупинив повний прогін',
      run_full_run: 'Запустив повний прогін',
      accept_task: 'Прийняв завдання',
      explain_goal: 'Пояснив ціль',
      explain_task: 'Пояснив завдання',
      change_plan: 'Змінив план',
      propose_pull_requests: 'Запропонував пул-реквести',
      open_pull_requests: 'Відкрив пул-реквести',
      merge_pull_request: 'Об’єднав пул-реквест',
      fix_pull_request: 'Почав виправлення пул-реквеста',
      change_setting: 'Змінив налаштування',
      update_moly: 'Оновив Moly',
      submit_plan: 'Надіслав план',
      give_to_orchestrator: 'Передав оркестратору',
      linear_read_issue: 'прочитав',
      linear_image: 'прочитав зображення',
      linear_team: 'прочитав команду',
      linear_find_issues: 'шукав завдання',
      linear_create_issue: 'створив',
      linear_update_issue: 'оновив',
      linear_comment: 'прокоментував',
      linear_edit_comment: 'змінив коментар',
      linear_delete_comment: 'видалив коментар',
      linear_relate: 'пов’язав завдання',
      linear_unrelate: 'видалив зв’язок між завданнями',
      linear_attach_link: 'прикріпив посилання до',
      moly_search: 'Шукав команди Moly',
      moly_read: 'Прочитав скриптом',
      moly_run: 'Запустив скрипт',
      failed: 'помилка'
    },
    find: {
      label: 'Пошук у чаті',
      count: '{current} з {total}',
      none: 'Нічого не знайдено',
      previous: 'Попередній збіг',
      next: 'Наступний збіг',
      close: 'Закрити пошук'
    },
    fold: {
      earlier: {
        one: 'Раніше · {count} повідомлення',
        few: 'Раніше · {count} повідомлення',
        many: 'Раніше · {count} повідомлень'
      },
      fold: 'Згорнути',
      clickToFold: 'Натисніть, щоб згорнути',
      range: '{from} – {to}',
      yesterday: 'Учора',
      events: { one: '{count} подія', few: '{count} події', many: '{count} подій' },
      messages: {
        one: '{count} повідомлення',
        few: '{count} повідомлення',
        many: '{count} повідомлень'
      },
      stuck: {
        one: '{count} застрягло на перевірках',
        few: '{count} застрягли на перевірках',
        many: '{count} застрягло на перевірках'
      },
      days: { one: '{count} день', few: '{count} дні', many: '{count} днів' },
      busiest: 'Найзавантаженіший день {day}: злито {count}'
    },
    archivedBar: 'Ця сесія в архіві.',
    failed: {
      title: 'Цей чат не вдалося показати',
      body: 'Решта Moly працює. Після перезапуску Moly не відкриє цей чат сама.',
      close: 'Закрити цей чат'
    },
    waitingForConnection: 'Чекаємо на з’єднання',
    connectionRestored: 'З’єднання відновлено. Роботу продовжено автоматично.',
    liveThinking: '{agent} думає…',
    liveWriting: 'Пише відповідь…',
    liveCompacting: 'Стискання…',
    liveSwitching: 'Перемикаємо на {account}…',
    liveTool: 'Виконується: {title}',
    retryRateLimited: 'Ліміт запитів · повтор',
    retryBusy: 'Сервер зайнятий · повтор',
    retryReconnecting: 'Зв’язок з {agent} втрачено · повтор',
    retryCount: '({attempt}/{max})',
    retryTitle: '{label} {count}',
    retryWaited: 'минуло {time}',
    reconnecting: 'Повторне з’єднання…',
    starting: '{agent} запускається…',
    openImage: 'Відкрити зображення',
    image: 'Зображення',
    openVideo: 'Відкрити відео на весь розмір',
    video: 'Відео',
    audio: 'Аудіо',
    media: {
      kind: { image: 'зображення', video: 'відео', audio: 'аудіо' },
      loading: 'Завантажуємо {kind}…',
      failed: 'Не вдалося завантажити {kind}.',
      tooLarge: 'Це {kind} завелике, щоб зберігати його в Moly.',
      refused: 'Moly завантажує лише з Higgsfield, тому {kind} не завантажено.',
      unplayable: 'Тут не можна показати {kind}.'
    },
    copyCode: 'Скопіювати код',
    copyCodeFailed: 'Не вдалося скопіювати код',
    highlightFailed: 'Не вдалося підсвітити код',
    fileLinkMissing: 'Файлу за посиланням не існує',
    openLinkFailed: 'Не вдалося відкрити посилання в браузері',
    openedUncheckedInBuiltInBrowser:
      'Moly не вдалося перевірити {app}, тому посилання відкрилося в {browser}',
    openedInBuiltInBrowser: 'Moly не відкриває посилання в {app}, тому це відкрилося в {browser}',
    permissionsFallback:
      '{agent} не може використати режим «{wanted}»: {reason}. Ця сесія працює в режимі «{mode}». {modeLine}',
    permissionsReasonModel: 'ця модель його не підтримує',
    permissionsReasonUnlisted: 'його немає в цій сесії',
    permissionsReasonGrok: 'у нього немає власного рецензента',
    permissionsNextTurn: '{agent} перейде в режим «{mode}», коли завершиться поточний хід.',
    compactStopped: 'Розумне стиснення зупинено',
    compactFailed: 'Розумне стиснення не вдалося',
    compactFallback: 'Розумне стиснення · запускаємо власну команду /compact агента {agent}…',
    handoverWriting: 'Розумне стиснення · пишемо передачу…',
    handoverWritten: 'Передачу написано',
    openNewSession: 'Відкрити нову сесію',
    continuedHereLine: 'Продовжено роботу у worktree',
    addedContextLine: 'Moly додала примітку до вашого повідомлення',
    continuedLine: 'Продовжено з попередньої сесії',
    restartedLine: 'Moly перезапустилася й попросила продовжити',
    reopenedLine: 'Moly відкрилася знову й попросила продовжити',
    switchedLine: 'Moly перемкнула акаунт і попросила продовжити',
    updatedLine: 'Moly зупинила агента для оновлення й попросила продовжити',
    limitResetLine: 'Ліміт оновився, і Moly попросила продовжити',
    askedToContinueLine: 'Moly попросила продовжити',
    waitMovedOnLine: 'Робочий пункт чекає на вас, тож Moly попросила рухатися далі',
    handoffRequestedLine: 'Moly попросила передачу',
    transferRequestedLine: 'Moly передала роботу цьому агентові',
    adapterNotice: '{title}: {description}',
    tasksStopped: {
      one: 'Ви зупинили {count} фонове завдання',
      few: 'Ви зупинили {count} фонові завдання',
      many: 'Ви зупинили {count} фонових завдань'
    },
    tasksStoppedByAccountSwitch: {
      one: 'Moly зупинила {count} фонове завдання, щоб перемкнути акаунт',
      few: 'Moly зупинила {count} фонові завдання, щоб перемкнути акаунт',
      many: 'Moly зупинила {count} фонових завдань, щоб перемкнути акаунт'
    },
    tasksStoppedByRestart: {
      one: 'Moly перезапустилася й зупинила {count} фонове завдання',
      few: 'Moly перезапустилася й зупинила {count} фонові завдання',
      many: 'Moly перезапустилася й зупинила {count} фонових завдань'
    },
    tasksStoppedByUpdate: {
      one: 'Moly зупинила {count} фонове завдання для оновлення',
      few: 'Moly зупинила {count} фонові завдання для оновлення',
      many: 'Moly зупинила {count} фонових завдань для оновлення'
    },
    movedToUpdate: 'Ця сесія тепер працює на {agent} {version}',
    backgroundStopped: 'Зупинено: {work}',
    stoppedFromSession: 'Зупинено із сесії «{name}»',
    viewHandover: 'Переглянути передачу',
    compactingLine: '{agent} стискає свій контекст.',
    compactLine: 'Попросили {agent} написати передачу, щоб продовжити роботу.',
    appPrompt: 'надіслав, щоб продовжити роботу у worktree',
    handoffAppPrompt: 'надіслав, щоб попросити передачу',
    transferAppPrompt: 'надіслав, щоб передати роботу цьому агентові',
    transcript: 'Розмова',
    copyReply: 'Копіювати',
    giveToOrchestrator: 'Передати оркестратору',
    givenToOrchestrator: 'Передано оркестратору',
    turnDuration: 'тривав {duration}',
    messageDate: '{day} {month}, {time}',
    you: 'Ви',
    askedAbout: 'Ви запитали про «{name}»',
    thinking: 'Міркування',
    fromSession: 'Від',
    queuedMessage: '{label} · {text}',
    sessionPreview: '· {text}',
    railSender: 'Від {sender}',
    railPlace: '{index} з {count}',
    toolInterrupted: 'Перервано',
    steps: { one: '{count} крок', few: '{count} кроки', many: '{count} кроків' },
    stepsSummary: '{steps} · {duration}',
    composerLabel: 'Повідомлення',
    hiddenRemoved: {
      one: 'Видалено {count} прихований символ',
      few: 'Видалено {count} приховані символи',
      many: 'Видалено {count} прихованих символів'
    },
    hiddenKinds: {
      tag: 'теги Unicode',
      direction: 'керування напрямком тексту',
      'zero-width': 'символи нульової ширини',
      'variation-selector': 'зайві селектори варіантів',
      control: 'керівні символи',
      other: 'невидимі заповнювачі'
    },
    hiddenDismiss: 'Закрити',
    skillMenu: 'Навички',
    skillMenuNone: 'Тут не ввімкнено жодної навички.',
    skillMenuOpen: 'Відкрити це місце в «Навичках»',
    placeholder: 'Відповісти {agent}',
    denyPlaceholder: 'Напишіть {agent}, чому ви відхиляєте',
    send: 'Надіслати',
    stop: 'Зупинити',
    anotherAgent: '{name} теж працює в папці цього worktree і може змінювати ті самі файли.',
    errorTitle: 'Сесію зупинено',
    notStartedTitle: '{agent} не запустився',
    failedTurn: {
      resend: { title: 'Не доставлено {agent}', action: 'Надіслати знову', busy: 'Надсилаю…' },
      continue: { title: '{agent} зупинився посередині', action: 'Продовжити', busy: 'Продовжую…' }
    },
    copyPath: 'Копіювати шлях',
    mcpSkipped: '{name}: {reason} — сервер не запущено',
    secretMissing: 'Запущено без секрету проєкту {name}: {reason}',
    secretNoValue: 'значення не збережено',
    isolationRefused:
      'Відхилено «{title}»: дія торкається файлів входу або Keychain, закритих для цієї сесії',
    outputTruncated: '… попередній вивід обрізано',
    imagesHidden: '{count} не показано (непідтримуваний тип або завеликий розмір)'
  },
  session: {
    defaultName: 'Нова сесія',
    rename: 'Перейменувати сесію',
    nameField: 'Назва сесії',
    clearName: 'Очистити назву',
    nameTooLong: 'Назва сесії — не довша за {max} символів',
    nameUnreadable: 'Назва сесії не може містити керівних символів і символів напрямку тексту'
  },
  header: {
    copied: 'Скопійовано',
    copyFailed: 'Не вдалося скопіювати. Спробуйте ще раз.',
    context: 'Контекст',
    noContext: '—',
    percent: '{percent}%',
    compact: 'Розумне стиснення',
    acpSession: 'Сесія ACP {id}',
    restart: 'Перезапустити сесію',
    restartTitle: 'Налаштування змінилися після запуску цієї сесії',
    signInWait: 'Чекає на вхід'
  },
  permission: {
    label: 'Запит дозволу',
    title: '{agent} просить дозволу',
    runTitle: '{agent} хоче виконати команду',
    sessionAgent: '{session} ({agent})',
    helperTitle: 'Помічник {helper} просить дозволу',
    helperRunTitle: 'Помічник {helper} хоче виконати команду',
    prompt: '$',
    allow: 'Дозволити',
    allowKey: 'A',
    alwaysAllow: {
      claude: 'Завжди дозволяти {title} у цьому проєкті',
      codex: 'Завжди дозволяти {title} в усіх сесіях Codex',
      grok: 'Завжди дозволяти {title} в усіх сесіях Grok'
    },
    alwaysAllowPlain: {
      claude: 'Завжди дозволяти в цьому проєкті',
      codex: 'Завжди дозволяти в усіх сесіях Codex',
      grok: 'Завжди дозволяти в усіх сесіях Grok'
    },
    deny: 'Відхилити',
    denyKey: 'D',
    hint: 'або поясніть {agent}, чому',
    spaceMode: '{space}: режим «{mode}»',
    spaceModeRunning: 'ця сесія працює в режимі «{running}»',
    change: 'Змінити',
    thisSpace: 'Цей простір'
  },
  model: {
    label: 'Модель і зусилля',
    search: 'Пошук моделей',
    noMatch: 'Немає відповідних моделей',
    effort: 'Зусилля',
    fast: 'Швидкий режим',
    fastUnavailable: 'Недоступний для {model}'
  },
  quickReplies: {
    secretRestart: 'Агент поставив секретне питання, яке треба поставити ще раз.',
    elsewhere: 'Щось інше? Напишіть нижче',
    hint: '↑↓ — вибір · Esc — згорнути',
    collapse: 'Згорнути питання',
    summary: {
      one: '{agent} питає · {count} варіант',
      few: '{agent} питає · {count} варіанти',
      many: '{agent} питає · {count} варіантів'
    },
    preparing: 'Готуємо відповіді',
    recommended: 'Рекомендовано',
    secretAnswer:
      'Ваше наступне повідомлення відповідає на це питання й не зберігається в історії.',
    stale: 'Це питання вже не чекає на відповідь.',
    submit: 'Надіслати {count}',
    submitNone: 'Надіслати'
  },
  images: {
    attach: 'Додати зображення',
    remove: 'Прибрати зображення',
    thumbnail: 'Додане зображення',
    chip: 'Зображення #{number}',
    number: '#{number}',
    preparing: 'Готуємо зображення',
    count: {
      one: '{count} зображення',
      few: '{count} зображення',
      many: '{count} зображень'
    },
    answerSent: {
      one: '{count} зображення надіслано',
      few: '{count} зображення надіслано',
      many: '{count} зображень надіслано'
    },
    answerSentWhy: 'разом із вашою відповіддю',
    answerWaiting: {
      one: '{count} зображення чекає',
      few: '{count} зображення чекають',
      many: '{count} зображень чекають'
    },
    answerWaitingWhy: 'до кінця цього ходу',
    converting: 'Зачекайте, поки зображення будуть готові, і надішліть.',
    unsupportedType: 'Можна додати лише зображення PNG, JPEG, GIF і WebP.',
    unreadable: 'Не вдалося прочитати це зображення.',
    sourceTooLarge: 'Це зображення завелике, щоб його додати (понад 32 МБ або 32 мегапікселі).',
    tooLarge: 'Зображення завелике навіть після стискання. Обріжте його й додайте знову.',
    gifTooLarge:
      'GIF надсилаються без змін, тож мають бути не більші за 2000 px по стороні й 3,75 МБ.',
    tooMany: 'Одне повідомлення може містити щонайбільше 20 зображень.',
    messageTooLarge: 'Разом ці зображення важать понад 20 МБ. Приберіть частину й надішліть.',
    offer: {
      title: 'Знімок екрана в буфері обміну',
      size: '{width} × {height} px',
      attach: 'Прикріпити',
      dismiss: 'Не пропонувати цей знімок'
    }
  },
  frontend: {
    toggle: 'Фронтенд',
    title: 'Позначки фронтенду',
    select: 'Вибір',
    selectHint:
      'Клік позначає елемент. Shift+клік додає до останньої позначки, Shift+перетягування позначає область, ↑↓ вибирають батьківський чи дочірній елемент, Enter позначає, Esc виходить.',
    empty:
      'Позначок ще немає. Увімкніть «Вибір», щоб клікнути елемент або виділити область через Shift+перетягування, чи позначте всю сторінку.',
    pin: 'Позначка {n}',
    removePin: 'Прибрати позначку {n}',
    clear: 'Очистити позначки',
    notOnPage: 'Немає на цій сторінці',
    unreadable: 'Сторінка надіслала виділення, яке Moly не змогла прочитати',
    unreadableReply: 'Сторінка надіслала відповідь, яку Moly не змогла прочитати',
    pageChanged: 'Сторінка змінилася, перш ніж відповісти. Спробуйте ще раз.',
    pageStalled:
      'Сторінка перестала відповідати. «Вибір» запрацює знову після її перезавантаження.',
    tooManyPins: 'Щонайбільше {max} позначок на worktree',
    tooManyElements: 'Позначка містить щонайбільше {max} елементів',
    noPreview: 'Спершу відкрийте сторінку в попередньому перегляді',
    findingSource: 'Шукаємо вихідний код…',
    unverified: '(не перевірено)',
    noSource: 'Вихідний код не знайдено. Агент отримає селектор.',
    servedElsewhere: 'Ця сторінка роздається з {dir}, а не з цього worktree.',
    ambiguousSource: '{path} відповідає кілька файлів. Агент отримає селектор.',
    noSourceMap: 'Немає source map за адресою {url}',
    unreadableSourceMap: 'Не вдалося прочитати source map за адресою {url}',
    sourceStale:
      'Сторінка перезавантажилася до того, як знайшовся її код. Виберіть елемент ще раз.',
    sharedComponent: 'Спільний компонент {component}, місць: {places}',
    sharedUnknown: 'Може бути спільним компонентом; не вдалося порахувати місця',
    producers: {
      one: '{count} елемент, створений цим рядком',
      few: '{count} елементи, створені цим рядком',
      many: '{count} елементів, створених цим рядком'
    },
    sourceOtherOrigin: 'Moly читає код лише з того самого origin, що й попередній перегляд',
    sourceTooLarge: '{url} більший за {max} МіБ',
    sourceStatus: 'Відповідь від {url}: {status}',
    sourceTimeout: '{url} не відповів за {seconds} с',
    sourceUnreachable: 'Не вдалося з’єднатися з {url}',
    wholePage: 'Уся сторінка',
    areaRow: '{element} · {summary}',
    pageRow: 'Уся сторінка · {route} · {title}',
    pageComponent: 'Компонент {component}',
    cropChip: 'Фрагмент',
    snapshotChip: 'Знімок',
    cropFailed: 'Не вдалося виміряти область, тому фрагмента немає',
    cropResized:
      'Вікно попереднього перегляду весь час змінювало розмір, тому фрагмента немає. Позначте ще раз.',
    cropStale: 'Сторінка перезавантажилася до того, як зроблено фрагмент. Позначте ще раз.',
    captureMissing:
      'Позначка {n} без зображення, бо знімок не вдався. Позначте ще раз або приберіть її.',
    freeze: 'Заморозити',
    freezeHint:
      'Утримує анімації та стани наведення. F вмикає й вимикає це, поки ввімкнено «Вибір» або інструмент малювання.',
    notHeld: 'Не вдалося утримати: {items}',
    skip: {
      crossOriginStylesheet: {
        one: '{count} таблиця стилів з іншого домену',
        few: '{count} таблиці стилів з інших доменів',
        many: '{count} таблиць стилів з інших доменів'
      },
      iframe: { one: '{count} iframe', few: '{count} iframe', many: '{count} iframe' },
      hoverRule: {
        one: '{count} правило hover',
        few: '{count} правила hover',
        many: '{count} правил hover'
      },
      timerDrivenAnimation: 'анімація на таймері'
    },
    drawArrow: 'Стрілка',
    drawOutline: 'Рамка',
    drawHint: 'Перетягуйте, щоб малювати на активній позначці. Esc — вихід.',
    drawOnPin: 'Малювати на позначці {n}',
    drawingsChip: 'Малюнки ×{count}',
    send: 'Надіслати',
    sending: 'Надсилаємо…',
    note: 'Примітка до позначки {n}',
    notePlaceholder: 'Що змінити? Вставте або перетягніть зображення.',
    tooManyBatchPins: 'За раз можна надіслати до {max} позначок',
    tooManyBatchImages: 'За раз можна надіслати до {max} зображень (зараз {count})',
    pinGone: 'Позначку прибрали до надсилання. Надішліть ще раз.',
    pinChanged: 'Позначку змінили під час надсилання. Надішліть ще раз.',
    editWhileSending: 'Позначки не можна змінювати під час надсилання.',
    nothingToSend: 'Позначте щось, щоб надіслати',
    pinSending: 'Ці позначки вже надсилаються',
    batchTooLarge:
      'Ці позначки описують завелику частину сторінки для одного надсилання. Надсилайте менше за раз.',
    queuedCount: 'у черзі: {count}',
    replies: 'Відповіді',
    files: { one: '{count} файл', few: '{count} файли', many: '{count} файлів' },
    revert: 'Повернути',
    revertWith: 'Повернути (разом зі змінами від {labels})',
    reverted: 'Повернуто',
    tooManyFiles: 'Забагато файлів, щоб повернути ({count})',
    notCovered: 'Не охоплено: {paths}',
    noReply: 'Немає відповіді',
    checkpointFailed: 'Не вдалося зберегти контрольну точку перед надсиланням: {message}',
    revertConflict: 'Ці файли змінилися після надсилання, тому нічого не повернуто: {files}',
    interrupted: 'Програма закрилася під час надсилання повідомлення',
    turnGone: 'Цього надсилання вже немає в списку',
    turnNotRevertable: 'Це надсилання не можна повернути',
    restoreConflict:
      'Ці файли змінилися після останньої відповіді, тому нічого не відновлено: {files}',
    nothingToRestore: 'Файли вже збігаються з цією точкою',
    notARestore: 'Це не відновлення',
    undoRestoreConflict: 'Ці файли змінилися після відновлення, тому його не скасовано: {files}',
    consoleErrors: 'Помилки консолі',
    consoleEditErrors: 'Помилки консолі після зміни',
    noConsoleErrors: 'Немає помилок консолі для надсилання',
    sendConsoleErrors: 'Надіслати агентові',
    dismissConsoleErrors: 'Сховати'
  },
  rewind: {
    restore: 'Повернути файли',
    fork: 'Відгалузити звідси',
    files: { one: '{count} файл', few: '{count} файли', many: '{count} файлів' },
    running: 'Відповідь триває. Стане доступно, коли вона завершиться',
    busy: 'Повернення чекає, доки завершить {chats}',
    noPointFailed: 'Немає контрольної точки: {reason}',
    noPointDropped: 'Контрольні точки зберігаються лише для останніх відповідей (до {count})',
    noPointNone: 'Для цієї відповіді не збережено контрольної точки',
    undone: 'Скасовано',
    restoreTitle: 'Повернути файли до стану перед цією відповіддю?',
    undoes: 'Скасовує цю відповідь і всі наступні',
    edited: 'Повернеться',
    created: 'Видалиться',
    deleted: 'Відновиться',
    more: {
      one: 'і ще {count} файл',
      few: 'і ще {count} файли',
      many: 'і ще {count} файлів'
    },
    otherChats: 'Також скасовує роботу з {chats}',
    safe: 'Історія git, індекс і гілки не змінюються. Moly зберігає страхувальну копію, тож повернення можна скасувати.',
    restoreCount: {
      one: 'Повернути {count} файл',
      few: 'Повернути {count} файли',
      many: 'Повернути {count} файлів'
    },
    restoring: 'Повертаю…',
    nothing: 'Файли вже такі, якими були перед цією відповіддю.',
    loading: 'Перевіряю файли…',
    blockedTitle: {
      one: 'Не можна повернути: ви змінили {count} файл',
      few: 'Не можна повернути: ви змінили {count} файли',
      many: 'Не можна повернути: ви змінили {count} файлів'
    },
    blockedBody:
      'Ви редагували ці файли після відповіді, і повернення втратило б ваші зміни. Нічого не змінено.',
    blockedRow: 'Ви змінили цей файл',
    blockedHint: 'Скасуйте свою зміну або перенесіть файл, потім спробуйте знову.',
    blocks: {
      one: 'Заважає {count} файл',
      few: 'Заважають {count} файли',
      many: 'Заважають {count} файлів'
    },
    changingFiles: 'Файли, які зміняться',
    blockingFiles: 'Файли, які заважають поверненню',
    forkBodyQuote:
      'Відкриває поруч новий чат, який пам’ятає розмову до «{quote}» включно. Цей чат не змінюється.',
    forkName: 'Відгалуження від {name}',
    forkedFrom: 'Відгалужено від «{name}». Той чат не змінився.',
    newChat: 'Новий чат: «{name}»',
    forkTitle: 'Повернутися до цієї відповіді',
    forkBody:
      'Відкриває поруч новий чат, який пам’ятає розмову до цієї відповіді включно. Цей чат не змінюється.',
    withFiles: 'Повернути й файли',
    withFilesOn: 'Увімк.: файли повернуться до стану перед цією відповіддю.',
    withFilesOff: 'Вимк.: файли залишаться як зараз.',
    on: 'Увімк.',
    off: 'Вимк.',
    forkCta: 'Відгалузити',
    forkRestoreCta: {
      one: 'Відгалузити й повернути {count} файл',
      few: 'Відгалузити й повернути {count} файли',
      many: 'Відгалузити й повернути {count} файлів'
    },
    openFork: 'Відкрити новий чат',
    forking: 'Відгалужую…',
    forkedNotRestored: 'Новий чат створено, але файли не повернулися: {message}',
    restored: 'Файли повернулися до стану перед цією відповіддю',
    thisReply: 'ця відповідь',
    laterToo: {
      one: 'ця відповідь і ще {count}',
      few: 'ця відповідь і ще {count}',
      many: 'ця відповідь і ще {count}'
    },
    undo: 'Скасувати',
    undoing: 'Скасовуємо…'
  },
  folderAccess: {
    refused: 'macOS заборонила доступ до вашої папки «{folder}»',
    refusedAllFiles: 'macOS заборонила повний доступ до диска',
    askedAgain:
      'macOS запитає знову, коли агент наступного разу відкриє папку «{folder}». Натисніть «Дозволити».',
    stillRefused:
      'macOS досі забороняє доступ до папки «{folder}». Дозвольте його в Системних параметрах › Приватність і безпека › Файли й папки.',
    openSettings: 'Відкрити налаштування',
    askAgain: 'Запитати знову',
    openSettingsFailed:
      'Не вдалося відкрити Системні параметри. Відкрийте їх з меню Apple і перейдіть до розділу «Приватність і безпека».',
    askAgainFailed:
      'macOS не скинула доступ до папки «{folder}», тож не запитає знову. Дозвольте його в Системних параметрах.',
    askAgainNotOffered:
      'Запитати знову можна лише для папок «Робочий стіл», «Документи» і «Завантаження».',
    noticeGone: 'Цього сповіщення вже немає в чаті.',
    folders: {
      Desktop: 'Робочий стіл',
      Documents: 'Документи',
      Downloads: 'Завантаження'
    }
  }
}
