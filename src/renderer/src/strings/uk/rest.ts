import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const rest: Pick<Translation<'uk'>, KeysOf<'rest'>> = {
  menu: {
    file: 'Файл',
    close: 'Закрити',
    safeReload: 'Безпечне перезавантаження',
    label: 'Меню Moly',
    whatsNew: 'Що нового',
    about: 'Про Moly',
    hide: 'Сховати Moly',
    quit: 'Вийти з Moly'
  },
  diagnostics: {
    commands: {
      title: 'Команди Moly за сьогодні',
      loading: 'Завантажуємо лічильники команд…',
      none: 'Сьогодні команди Moly ще не викликалися.',
      failed: 'Не вдалося прочитати лічильники команд.',
      command: 'Команда',
      plain: 'Звичайні виклики',
      orchestrator: 'Виклики оркестратора',
      planner: 'Виклики планувальника',
      checker: 'Виклики перевіряльника',
      errors: 'Помилки',
      refusals: 'Відмови',
      toolUnavailable: 'Інструмент недоступний'
    },
    export: 'Експортувати діагностику',
    menu: 'Експортувати діагностику…',
    show: 'Показати в папці',
    help: 'У папці «Завантаження» буде збережено ZIP-архів із журналами Moly і відомостями про збірку, комп’ютер та знайдені програми. Архів не містить папок акаунтів і чатів. Токени відомих форматів приховано. Перегляньте архів перед надсиланням.',
    saved: 'Збережено: {file}.',
    failed: 'Не вдалося зберегти діагностику в {folder}: {reason}',
    timedOut: 'час очікування вичерпано',
    readme: [
      'Діагностика Moly',
      '',
      'Цей ZIP-архів допоможе з’ясувати причину збою в роботі Moly на цьому комп’ютері. Вміст архіву:',
      '- build.json: збірка Moly і версії Electron, Chrome та Node в ній',
      '- system.json: версія системи, процесор, мова, пам’ять, екрани та папки Moly',
      '- environment.json: папки в PATH, вибрані змінні середовища для пошуку програм і назви решти змінних без значень',
      '- programs.json: шляхи й версії claude, codex, grok, gh, git і Git Bash або причини, з яких Moly не змогла їх знайти',
      '- shims/: файли запуску, які створює Moly, а також назви, розміри й дати решти елементів у цій папці',
      '- logs/: кінцеві фрагменти файлів exit.log, start.log і restart-problems.jsonl. У listing.json зазначено, яких файлів бракувало або які не вдалося прочитати',
      '',
      'Архів не містить папок акаунтів, чатів, налаштувань, проєктів і збережених ключів. Токени відомих форматів замінено на [redacted].',
      'У шляхах і далі видно ім’я користувача та назви папок.',
      '',
      'Перегляньте архів перед надсиланням.'
    ].join('\n')
  },
  app: {
    moly: 'Moly',
    name: 'Moly'
  },
  palette: {
    conversations: 'У розмовах',
    session: '{agent} · {task}',
    archived: 'В архіві',
    untitled: 'Чат без назви',
    placeholder: 'Пошук або > для дій',
    recent: 'Недавні сесії',
    sessions: 'Сесії',
    spaces: 'Простори',
    tasks: 'Worktree',
    actions: 'Дії',
    title: 'Палітра команд',
    search: 'Пошук просторів, проєктів, worktree і сесій',
    newTask: 'Новий worktree',
    newSession: 'Нова сесія',
    settings: 'Налаштування',
    toggleSidebar: 'Показати або сховати бічну панель',
    appearance: 'Вигляд',
    empty: 'Нічого не знайдено'
  },
  common: {
    labelTag: '{label} · {tag}',
    edit: 'Редагувати',
    remove: 'Прибрати',
    dismiss: 'Сховати',
    retry: 'Спробувати ще раз',
    cancel: 'Скасувати',
    close: 'Закрити',
    moreFiles: '{files} і ще {count}'
  },
  project: {
    openFolder: 'Відкрити папку',
    openFolderHint: 'Робота з кодом, який уже є на цьому комп’ютері',
    createNew: 'Створити новий проєкт',
    createNewHint: 'Порожня папка й новий git-репозиторій',
    name: 'Назва проєкту',
    shownName: 'Назва',
    shownNameLine: 'Цю назву видно лише в Moly. Назва папки не зміниться.',
    renameInvalid: 'Назва проєкту має містити від 1 до {max} символів',
    renameUnreadable:
      'Назва проєкту має містити видимий символ і не містити керівних символів напрямку тексту',
    location: 'Де створити',
    choose: 'Вибрати…',
    create: 'Створити',
    reservedName: 'Ця назва зарезервована для метаданих Git. Виберіть іншу назву проєкту.',
    invalidName:
      'Назва папки не може містити /, \\, :, *, ?, ", <, >, | або керівні символи; уникайте назв лише з крапок, пробілів на початку чи в кінці та крапки в кінці.',
    nameTooLong: 'Назва папки задовга.',
    folderExists: 'Папка або файл із такою назвою вже існує. Виберіть іншу назву.',
    folderCheckFailed: 'Не вдається перевірити це розташування. Виберіть доступну папку.',
    folderCreateFailed:
      'Не вдається створити папку проєкту. Виберіть розташування, доступне для запису.',
    unsupportedPath:
      'Moly не може використати цю папку. Шляхи, що починаються з \\\\?\\ або \\\\.\\, не підтримуються; виберіть папку за її звичайним шляхом.',
    createRepositoryHint: 'У цій папці буде створено репозиторій.',
    createRepository: 'Створити репозиторій і додати проєкт',
    commitTitle: 'Ім’я в комітах',
    commitOptional: 'необов’язково',
    commitName: 'Ім’я',
    commitEmail: 'Електронна адреса',
    commitFromSpace: 'З налаштувань простору «{space}». Зміна тут діє для всіх його проєктів.',
    commitFromGit:
      'Якщо залишити порожнім, коміти підписуються ім’ям із налаштувань Git. Введене тут ім’я збережеться в просторі «{space}».',
    commitFallback:
      'Якщо залишити порожнім, перший коміт підпише {name}. Введене тут ім’я збережеться в просторі «{space}».'
  },
  sidebar: {
    devServer: 'Сервер розробки на порту {port}',
    failed: {
      title: 'Не вдалося показати бічну панель',
      body: 'Решта Moly продовжує працювати.'
    },
    resize: 'Змінити ширину бічної панелі',
    boardAll: 'Дошка · Усі простори',
    boardAndSpaces: 'Дошка і простори',
    work: 'Дошка та чати',
    createSpace: 'Створити простір…',
    search: 'Пошук',
    placeNeedsYou: '{name}, чекає на вас',
    reorderRefused: 'Змінювати порядок можна лише в межах одного списку.',
    archive: 'В архів',
    previousSessions: 'Архівні сесії · {count}',
    clearPrevious: 'Очистити архівні сесії',
    clearPreviousTitle: 'Видалити архівні сесії',
    deletePrevious: 'Видалити',
    deletingPrevious: 'Видаляємо…',
    clearPreviousConfirm: {
      one: 'Видалити {count} архівну сесію цього worktree? Цю дію не можна скасувати.',
      few: 'Видалити {count} архівні сесії цього worktree? Цю дію не можна скасувати.',
      many: 'Видалити {count} архівних сесій цього worktree? Цю дію не можна скасувати.'
    },
    deletedIn: {
      one: 'Видалення через {count} день',
      few: 'Видалення через {count} дні',
      many: 'Видалення через {count} днів'
    },
    deletedToday: 'Видалення сьогодні',
    archived: 'В архіві',
    continuedTo: '→ {name}',
    restore: 'Відновити',
    sessionMenu: 'Меню «{name}»',
    removeSession: 'Прибрати…',
    removeBusy: 'Зупиніть хід, щоб прибрати цю сесію.',
    forgetTask: 'Забути worktree',
    taskMenu: 'Меню «{task}»',
    copyBranch: 'Копіювати гілку',
    copyFolderPath: 'Копіювати шлях до папки',
    label: 'Бічна панель',
    rail: 'Згорнута бічна панель',
    board: 'Дошка',
    waiting: 'Чекає на вас: {count}',
    projects: 'Проєкти',
    noProjects: 'Ще немає проєктів.',
    addProject: 'Додати проєкт',
    pickProject: 'Виберіть папку проєкту',
    addTask: 'Новий worktree у «{project}»',
    addSession: 'Нова сесія в «{task}»',
    projectState: '{project} · {state}',
    collapse: 'Згорнути бічну панель',
    expand: 'Розгорнути бічну панель'
  },
  date: {
    months: 'січ. лют. бер. квіт. трав. черв. лип. серп. вер. жовт. лист. груд.',
    day: '{day} {month} {year}'
  },
  age: {
    now: 'щойно',
    seconds: '{count} с',
    minutes: '{count} хв',
    hours: '{count} год',
    days: '{count} дн'
  },
  newTask: {
    source: 'Почати з',
    fresh: 'Нова гілка',
    existing: 'З наявного',
    pickExisting: 'Worktree або гілка',
    chooseExisting: 'Виберіть worktree або гілку',
    loadingExisting: 'Завантажуємо worktree і гілки…',
    noExisting: 'Немає доступних worktree чи гілок',
    worktreeOption: '{branch} — {folder}',
    branchOption: '{branch} — локальна гілка',
    usesWorktree: 'Використовує наявну папку',
    createsWorktree: 'Створює worktree для',
    createsBranch: 'Створює гілку від',
    title: 'Новий worktree',
    titleLabel: 'Назва (необов’язково)',
    account: 'Акаунт',
    best: 'Найкращий',
    remaining: 'залишилось {percent}%',
    left: 'залишилось',
    accountWindow: '{window}: {percent} · оновлення {reset}',
    noAccount: 'Додайте акаунт {agent} у налаштуваннях простору',
    otherAccounts: 'Інші акаунти {agent}',
    titlePlaceholder: 'Виправити переадресацію після входу',
    project: 'Проєкт',
    projectInSpace: '{project} · {space}',
    agent: 'Агент',
    presetDefault: 'за замовчуванням',
    presetDisabled: 'недоступно',
    presetNone: 'Без перевірок після роботи',
    presetOff: {
      one: '{skills} вимкнено в {space} · Moly увімкне, коли робота почнеться',
      few: '{skills} вимкнено в {space} · Moly увімкне, коли робота почнеться',
      many: '{skills} вимкнено в {space} · Moly увімкне, коли робота почнеться'
    },
    presetMissing: {
      one: '{skills} видалено з бібліотеки · не може запуститися',
      few: '{skills} видалено з бібліотеки · не можуть запуститися',
      many: '{skills} видалено з бібліотеки · не можуть запуститися'
    },
    create: 'Створити worktree',
    creating: 'Створюємо…'
  },
  quit: {
    title: 'Робота ще триває',
    restart: 'М’який перезапуск',
    soft: 'М’який вихід (рекомендовано)',
    now: 'Вийти зараз',
    cancel: 'Скасувати',
    turn: 'Поточний хід',
    background: 'Фонова робота',
    queued: {
      one: '{count} повідомлення в черзі',
      few: '{count} повідомлення в черзі',
      many: '{count} повідомлень у черзі'
    },
    checkFailed: 'Не вдалося перевірити встановлену версію Moly.'
  },
  tray: {
    open: 'Відкрити Moly',
    quit: 'Вийти з Moly',
    waiting: {
      one: 'Moly · {count} сесія чекає на вас',
      few: 'Moly · {count} сесії чекають на вас',
      many: 'Moly · {count} сесій чекають на вас'
    }
  },
  star: {
    give: 'Поставити зірку',
    given: 'Зірку поставлено',
    send: 'Надіслати',
    sent: 'Надіслано',
    later: 'Не зараз',
    close: 'Закрити',
    from: 'від @{login}',
    accounts: 'Від якого акаунта',
    unexpected: 'Не вдалося виконати дію. Спробуйте ще раз.',
    failed: 'GitHub не прийняв зірку від @{login}. Перевірте вхід в акаунт і спробуйте ще раз.',
    medal: {
      title: 'Хто тут хороша собака?',
      body: 'Відзначте Moly зіркою на GitHub: так її знайдуть інші.',
      thanks: 'Moly хороша собака!',
      thanksBody: 'Дякуємо, зірка вже на GitHub.'
    },
    catch: {
      title: 'Moly не дістає до зірки',
      body: 'Допоможіть їй: поставте Moly зірку на GitHub.',
      thanks: 'Спіймала!',
      thanksBody: 'Дякуємо, зірка вже на GitHub.'
    },
    sky: {
      title: 'Тут бракує однієї зірки',
      body: 'Поставте її на GitHub, і іншим буде легше знайти Moly.',
      thanks: 'Тепер усі зірки на місці',
      thanksBody: 'Дякуємо, ваша вже на GitHub.'
    },
    peek: {
      title: 'Подобається Moly?',
      body: 'Зірка на GitHub допомагає іншим її знайти.',
      thanks: 'Дякуємо!',
      thanksBody: 'Зірка вже на GitHub.'
    },
    fall: {
      title: 'Спіймали зірку для Moly',
      body: 'Надіслати її на GitHub?',
      thanks: 'Полетіла на GitHub!',
      thanksBody: 'Дякуємо за зірку.'
    },
    corner: {
      title: 'Гав! Поставите мені зірку?',
      body: 'На GitHub, один клік.',
      thanks: 'Гав! Дякую!',
      thanksBody: 'Зірка вже на GitHub.'
    }
  },
  quitOffer: {
    stopped: {
      one: 'Робота зупинилася в {count} сесії під час закриття Moly',
      few: 'Робота зупинилася в {count} сесіях під час закриття Moly',
      many: 'Робота зупинилася в {count} сесіях під час закриття Moly'
    },
    resumeAll: 'Відновити все',
    notNow: 'Не зараз',
    session: 'Тут робота зупинилася під час закриття Moly',
    resume: 'Відновити'
  },
  restart: {
    problems: 'Під час перезапуску Moly виникли проблеми',
    problemsSaveFailed: 'Moly не вдалося зберегти ці проблеми перезапуску до наступного запуску',
    problemsReadFailed: 'Moly не вдалося прочитати або очистити проблеми останнього перезапуску',
    title: 'Перезапуск Moly',
    quitTitle: 'Вихід із Moly',
    turns: {
      one: 'Чекаємо, поки завершиться {count} поточний хід (до {seconds} с)',
      few: 'Чекаємо, поки завершаться {count} поточні ходи (до {seconds} с)',
      many: 'Чекаємо, поки завершаться {count} поточних ходів (до {seconds} с)'
    },
    turnsEnded: 'Дочекалися поточних ходів',
    background: 'Зупиняємо фонову роботу',
    saving: 'Зберігаємо ваші сесії',
    restarting: 'Перезапуск…',
    quitting: 'Вихід…',
    skipped: '{step} (пропущено)',
    now: 'Перезапустити зараз',
    cancel: 'Скасувати'
  },
  size: {
    kb: '{count} КБ',
    mb: '{count} МБ',
    gb: '{count} ГБ'
  },
  tokens: {
    thousands: '{count} тис.',
    millions: '{count} млн',
    billions: '{count} млрд'
  },
  inspector: {
    title: 'Інспектор мітки {n}',
    edit: 'Змінити мітку {n}',
    none: '—',
    noValues: 'У темі немає значень для {category}',
    applied: 'Записано в {file}',
    apply: 'Застосувати',
    undo: 'Відкотити',
    cancel: 'Скасувати',
    sendToAgent: 'Надіслати агентові',
    textHint: 'Натисніть Enter для попереднього перегляду',
    property: {
      text: 'Текст',
      color: 'Колір тексту',
      backgroundColor: 'Тло',
      padding: 'Поля',
      paddingX: 'Поля X',
      paddingY: 'Поля Y',
      margin: 'Відступ',
      marginX: 'Відступ X',
      marginY: 'Відступ Y',
      gap: 'Проміжок',
      fontSize: 'Розмір шрифту',
      fontWeight: 'Товщина шрифту',
      borderWidth: 'Товщина рамки',
      borderColor: 'Колір рамки',
      radius: 'Радіус',
      shadow: 'Тінь'
    },
    category: {
      color: 'кольорів',
      spacing: 'відступів',
      fontSize: 'розмірів шрифту',
      fontWeight: 'товщини шрифту',
      radius: 'радіусів',
      shadow: 'тіней',
      borderWidth: 'товщини рамок'
    }
  }
}
