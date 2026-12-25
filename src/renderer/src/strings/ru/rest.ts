import type { Translation } from '../t'
import type { KeysOf } from '../groups'

// Units stay as short as English ones: they share narrow columns and running timers. Compact token
// counts keep Latin k, M and B, as Russian counters do.
export const rest: Pick<Translation<'ru'>, KeysOf<'rest'>> = {
  menu: {
    file: 'Файл',
    close: 'Закрыть',
    safeReload: 'Безопасная перезагрузка',
    label: 'Меню Moly',
    whatsNew: 'Что нового',
    about: 'О программе Moly',
    hide: 'Скрыть Moly',
    quit: 'Выйти из Moly'
  },
  diagnostics: {
    commands: {
      title: 'Команды Moly за сегодня',
      loading: 'Загружаем счётчики команд…',
      none: 'Сегодня команды Moly ещё не вызывались.',
      failed: 'Не удалось прочитать счётчики команд.',
      command: 'Команда',
      plain: 'Обычные вызовы',
      orchestrator: 'Вызовы оркестратора',
      planner: 'Вызовы планировщика',
      checker: 'Вызовы проверяющего',
      errors: 'Ошибки',
      refusals: 'Отказы',
      toolUnavailable: 'Инструмент недоступен'
    },
    export: 'Экспортировать диагностику',
    menu: 'Экспортировать диагностику…',
    show: 'Показать в папке',
    help: 'Сохраняет один zip в «Загрузки»: журналы Moly, сборку, сведения об этом компьютере и найденные программы. Без папок аккаунтов и без чатов; известные форматы токенов удаляются. Просмотрите его перед отправкой.',
    saved: 'Сохранено: {file}.',
    failed: 'Не удалось сохранить диагностику в {folder}: {reason}',
    timedOut: 'время ожидания истекло',
    readme: [
      'Диагностика Moly',
      '',
      'Этот zip помогает инженеру понять, почему Moly работала неправильно на этом компьютере. В нём:',
      '- build.json: сборка Moly и версии Electron, Chrome и Node в ней',
      '- system.json: версия системы, процессор, язык, память, экраны и собственные папки Moly',
      '- environment.json: папки в PATH, несколько переменных, которые говорят, где искать программы, и имена всех остальных переменных без значений',
      '- programs.json: где Moly нашла claude, codex, grok, gh, git и Git Bash, их версии или почему не нашла',
      '- shims/: файлы запуска, которые пишет Moly, а также имена, размеры и даты всего остального в этой папке',
      '- logs/: последняя часть exit.log, start.log и restart-problems.jsonl; listing.json говорит, каких не было или какие не удалось прочитать',
      '',
      'В нём никогда нет папок аккаунтов, чатов, настроек, проектов и сохранённых ключей. Известные форматы токенов заменены на [redacted].',
      'В путях по-прежнему видны имя пользователя и имена папок.',
      '',
      'Просмотрите его перед отправкой.'
    ].join('\n')
  },
  app: {
    moly: 'Moly',
    name: 'Moly'
  },
  palette: {
    conversations: 'В переписках',
    session: '{agent} · {task}',
    archived: 'В архиве',
    untitled: 'Чат без названия',
    placeholder: 'Поиск или > для действий',
    recent: 'Недавние сессии',
    sessions: 'Сессии',
    spaces: 'Пространства',
    tasks: 'Рабочие копии',
    actions: 'Действия',
    title: 'Палитра команд',
    search: 'Поиск по пространствам, проектам, рабочим копиям и сессиям',
    newTask: 'Новая рабочая копия',
    newSession: 'Новая сессия',
    settings: 'Настройки',
    toggleSidebar: 'Показать или скрыть боковую панель',
    appearance: 'Оформление',
    empty: 'Ничего не найдено'
  },
  common: {
    labelTag: '{label} · {tag}',
    edit: 'Изменить',
    remove: 'Удалить',
    dismiss: 'Скрыть',
    retry: 'Повторить',
    cancel: 'Отмена',
    close: 'Закрыть',
    moreFiles: '{files} и ещё {count}'
  },
  project: {
    openFolder: 'Открыть папку',
    openFolderHint: 'Работа с кодом, который уже есть на этом компьютере',
    createNew: 'Создать проект',
    createNewHint: 'Пустая папка и новый git-репозиторий',
    name: 'Название проекта',
    shownName: 'Название',
    shownNameLine: 'Видно только в Moly; папка сохраняет своё имя.',
    renameInvalid: 'Название проекта должно содержать от 1 до {max} символов',
    renameUnreadable:
      'В названии проекта нужен видимый символ и не допускаются управляющие символы направления текста',
    location: 'Где создать',
    choose: 'Выбрать…',
    create: 'Создать',
    reservedName: 'Это имя занято служебными данными Git. Выберите другое название проекта.',
    invalidName:
      'Имя папки не может содержать /, \\, :, *, ?, ", <, >, | и управляющие символы, состоять из одних точек, начинаться или заканчиваться пробелом и заканчиваться точкой.',
    nameTooLong: 'Имя папки слишком длинное.',
    folderExists: 'Папка или файл с таким именем уже есть. Выберите другое имя.',
    folderCheckFailed: 'Не удаётся проверить это место. Выберите доступную папку.',
    folderCreateFailed: 'Не удаётся создать папку проекта. Выберите место, доступное для записи.',
    unsupportedPath:
      'Moly не может использовать эту папку. Пути, начинающиеся с \\\\?\\ или \\\\.\\, не поддерживаются; выберите папку по её обычному пути.',
    createRepositoryHint: 'В этой папке будет создан репозиторий.',
    createRepository: 'Создать репозиторий и добавить проект',
    commitTitle: 'Имя в коммитах',
    commitOptional: 'необязательно',
    commitName: 'Имя',
    commitEmail: 'Email',
    commitFromSpace:
      'Из настроек пространства «{space}». Изменение здесь действует для всех его проектов.',
    commitFromGit:
      'Если оставить пустым, коммиты подписываются именем из настроек Git. Введённое здесь имя сохранится в пространстве «{space}».',
    commitFallback:
      'Если оставить пустым, первый коммит подпишет {name}. Введённое здесь имя сохранится в пространстве «{space}».'
  },
  sidebar: {
    devServer: 'Сервер разработки на порту {port}',
    failed: {
      title: 'Не удалось показать боковую панель',
      body: 'Остальная часть Moly продолжает работать.'
    },
    resize: 'Изменить ширину боковой панели',
    boardAll: 'Доска · Все пространства',
    boardAndSpaces: 'Доска и пространства',
    work: 'Доска и чаты',
    createSpace: 'Создать пространство…',
    search: 'Поиск',
    placeNeedsYou: '{name}: ждёт вас',
    reorderRefused: 'Менять порядок можно только внутри одного списка.',
    archive: 'Архив',
    previousSessions: 'Архивные сессии · {count}',
    clearPrevious: 'Очистить архивные сессии',
    clearPreviousTitle: 'Удалить архивные сессии',
    deletePrevious: 'Удалить',
    deletingPrevious: 'Удаление…',
    clearPreviousConfirm: {
      one: 'Удалить {count} архивную сессию этой рабочей копии? Это нельзя отменить.',
      few: 'Удалить {count} архивные сессии этой рабочей копии? Это нельзя отменить.',
      many: 'Удалить {count} архивных сессий этой рабочей копии? Это нельзя отменить.'
    },
    deletedIn: {
      one: 'Удалится через {count} день',
      few: 'Удалится через {count} дня',
      many: 'Удалится через {count} дней'
    },
    deletedToday: 'Удалится сегодня',
    archived: 'В архиве',
    continuedTo: '→ {name}',
    restore: 'Восстановить',
    sessionMenu: 'Меню {name}',
    removeSession: 'Удалить…',
    removeBusy: 'Остановите ход, чтобы удалить эту сессию.',
    forgetTask: 'Забыть рабочую копию',
    taskMenu: 'Меню {task}',
    copyBranch: 'Скопировать ветку',
    copyFolderPath: 'Скопировать путь к папке',
    label: 'Боковая панель',
    rail: 'Узкая боковая панель',
    board: 'Доска',
    waiting: 'Ждут вас: {count}',
    projects: 'Проекты',
    noProjects: 'Проектов пока нет.',
    addProject: 'Добавить проект',
    pickProject: 'Выберите папку проекта',
    addTask: 'Новая рабочая копия в {project}',
    addSession: 'Новая сессия в {task}',
    projectState: '{project} · {state}',
    collapse: 'Свернуть боковую панель',
    expand: 'Развернуть боковую панель'
  },
  date: {
    months: 'янв. февр. мар. апр. мая июн. июл. авг. сент. окт. нояб. дек.',
    day: '{day} {month} {year}'
  },
  age: {
    now: 'сейчас',
    seconds: '{count}с',
    minutes: '{count}м',
    hours: '{count}ч',
    days: '{count}д'
  },
  newTask: {
    source: 'Начать с',
    fresh: 'Новая ветка',
    existing: 'Из существующей',
    pickExisting: 'Рабочая копия или ветка',
    chooseExisting: 'Выберите рабочую копию или ветку',
    loadingExisting: 'Загрузка рабочих копий и веток…',
    noExisting: 'Нет доступных рабочих копий и веток',
    worktreeOption: '{branch} — {folder}',
    branchOption: '{branch} — локальная ветка',
    usesWorktree: 'Использует существующую папку',
    createsWorktree: 'Создаёт рабочую копию для',
    createsBranch: 'Создаёт ветку от',
    title: 'Новая рабочая копия',
    titleLabel: 'Название (необязательно)',
    account: 'Аккаунт',
    best: 'Лучший',
    remaining: 'осталось {percent}%',
    left: 'осталось',
    accountWindow: '{window}: {percent} · сброс {reset}',
    noAccount: 'Добавьте аккаунт {agent} в настройках пространства',
    otherAccounts: 'Другие аккаунты {agent}',
    titlePlaceholder: 'Исправить переход после входа',
    project: 'Проект',
    projectInSpace: '{project} · {space}',
    agent: 'Агент',
    presetDefault: 'по умолчанию',
    presetDisabled: 'недоступен',
    presetNone: 'Без проверок после работы',
    presetOff: {
      one: '{skills} выключен в {space} · Moly включит его, когда работа начнётся',
      few: '{skills} выключены в {space} · Moly включит их, когда работа начнётся',
      many: '{skills} выключены в {space} · Moly включит их, когда работа начнётся'
    },
    presetMissing: {
      one: '{skills} удалён из библиотеки · не запустится',
      few: '{skills} удалены из библиотеки · не запустятся',
      many: '{skills} удалены из библиотеки · не запустятся'
    },
    create: 'Создать рабочую копию',
    creating: 'Создание…'
  },
  quit: {
    title: 'Работа ещё идёт',
    restart: 'Мягкий перезапуск',
    soft: 'Мягкий выход (рекомендуется)',
    now: 'Выйти сейчас',
    cancel: 'Отмена',
    turn: 'Текущий ход',
    background: 'Фоновая работа',
    queued: {
      one: '{count} промпт в очереди',
      few: '{count} промпта в очереди',
      many: '{count} промптов в очереди'
    },
    checkFailed: 'Не удалось проверить установленную версию Moly.'
  },
  tray: {
    open: 'Открыть Moly',
    quit: 'Выйти из Moly',
    waiting: {
      one: 'Moly · {count} сессия ждёт вас',
      few: 'Moly · {count} сессии ждут вас',
      many: 'Moly · {count} сессий ждут вас'
    }
  },
  star: {
    give: 'Поставить звезду',
    given: 'Звезда поставлена',
    send: 'Отправить',
    sent: 'Отправлена',
    later: 'Не сейчас',
    close: 'Закрыть',
    from: 'от @{login}',
    accounts: 'От какого аккаунта',
    unexpected: 'Не удалось выполнить действие. Попробуйте снова.',
    failed: 'GitHub не принял звезду от @{login}. Проверьте вход в аккаунт и попробуйте ещё раз.',
    medal: {
      title: 'Кто тут хорошая собака?',
      body: 'Отметьте Moly звездой на GitHub: так её найдут другие.',
      thanks: 'Moly хорошая собака!',
      thanksBody: 'Спасибо, звезда уже на GitHub.'
    },
    catch: {
      title: 'Moly не достаёт до звезды',
      body: 'Помогите ей: поставьте Moly звезду на GitHub.',
      thanks: 'Поймала!',
      thanksBody: 'Спасибо, звезда уже на GitHub.'
    },
    sky: {
      title: 'Здесь не хватает одной звезды',
      body: 'Поставьте её на GitHub, и другим будет проще найти Moly.',
      thanks: 'Теперь все звёзды на месте',
      thanksBody: 'Спасибо, ваша уже на GitHub.'
    },
    peek: {
      title: 'Нравится Moly?',
      body: 'Звезда на GitHub помогает другим её найти.',
      thanks: 'Спасибо!',
      thanksBody: 'Звезда уже на GitHub.'
    },
    fall: {
      title: 'Поймали звезду для Moly',
      body: 'Отправить её на GitHub?',
      thanks: 'Полетела на GitHub!',
      thanksBody: 'Спасибо за звезду.'
    },
    corner: {
      title: 'Гав! Поставите мне звезду?',
      body: 'На GitHub, один клик.',
      thanks: 'Гав! Спасибо!',
      thanksBody: 'Звезда уже на GitHub.'
    }
  },
  quitOffer: {
    stopped: {
      one: 'При закрытии Moly работа остановилась в {count} сессии',
      few: 'При закрытии Moly работа остановилась в {count} сессиях',
      many: 'При закрытии Moly работа остановилась в {count} сессиях'
    },
    resumeAll: 'Продолжить все',
    notNow: 'Не сейчас',
    session: 'При закрытии Moly работа здесь остановилась',
    resume: 'Продолжить'
  },
  restart: {
    problems: 'Перезапуск Moly прошёл с проблемами',
    problemsSaveFailed: 'Moly не удалось сохранить эти проблемы перезапуска до следующего запуска',
    problemsReadFailed: 'Moly не удалось прочитать или очистить проблемы прошлого перезапуска',
    title: 'Перезапуск Moly',
    quitTitle: 'Выход из Moly',
    turns: {
      one: 'Ждём завершения {count} текущего хода (до {seconds} с)',
      few: 'Ждём завершения {count} текущих ходов (до {seconds} с)',
      many: 'Ждём завершения {count} текущих ходов (до {seconds} с)'
    },
    turnsEnded: 'Ожидание ходов завершено',
    background: 'Остановка фоновой работы',
    saving: 'Сохранение сессий',
    restarting: 'Перезапуск…',
    quitting: 'Выход…',
    skipped: '{step} (пропущено)',
    now: 'Перезапустить сейчас',
    cancel: 'Отмена'
  },
  size: {
    kb: '{count} КБ',
    mb: '{count} МБ',
    gb: '{count} ГБ'
  },
  tokens: {
    thousands: '{count}k',
    millions: '{count}M',
    billions: '{count}B'
  },
  inspector: {
    title: 'Инспектор метки {n}',
    edit: 'Изменить метку {n}',
    none: '—',
    noValues: 'В теме нет {category}',
    applied: 'Записано в {file}',
    apply: 'Применить',
    undo: 'Отменить',
    cancel: 'Отмена',
    sendToAgent: 'Отправить агенту',
    textHint: 'Нажмите Enter для предпросмотра',
    property: {
      text: 'Текст',
      color: 'Цвет текста',
      backgroundColor: 'Фон',
      padding: 'Поля',
      paddingX: 'Поля X',
      paddingY: 'Поля Y',
      margin: 'Отступ',
      marginX: 'Отступ X',
      marginY: 'Отступ Y',
      gap: 'Зазор',
      fontSize: 'Размер шрифта',
      fontWeight: 'Начертание',
      borderWidth: 'Толщина рамки',
      borderColor: 'Цвет рамки',
      radius: 'Скругление',
      shadow: 'Тень'
    },
    category: {
      color: 'цветов',
      spacing: 'отступов',
      fontSize: 'размеров шрифта',
      fontWeight: 'начертаний',
      radius: 'скруглений',
      shadow: 'теней',
      borderWidth: 'толщин рамок'
    }
  }
}
