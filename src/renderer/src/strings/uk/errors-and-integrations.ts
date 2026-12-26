import type { Translation } from '../t'
import type { KeysOf } from '../groups'

export const errorsAndIntegrations: Pick<Translation<'uk'>, KeysOf<'errors-and-integrations'>> = {
  higgsfield: {
    title: 'Higgsfield',
    unknown: 'Цього підключення Higgsfield більше немає.',
    empty: 'Підключень поки немає.',
    connected: 'Підключено',
    signedOut: 'Вхід не виконано',
    unreachable: 'Higgsfield недоступний',
    add: 'Додати підключення',
    none: 'Немає',
    removeConfirm: 'Прибрати це підключення й відключити його в усіх просторах?',
    waiting: 'Чекаємо на вхід у браузері…',
    cancelled: 'Вхід у Higgsfield скасовано.',
    timedOut: 'Час на вхід у Higgsfield вичерпано. Спробуйте ще раз.',
    callbackFailed: 'Не вдалося увійти в Higgsfield. Поверніться в Moly і спробуйте ще раз.',
    returnToApp: 'Тепер можна повернутися в Moly.',
    signInFailed: 'Не вдалося увійти в Higgsfield. Спробуйте ще раз.',
    storageFailed: 'Не вдалося зберегти вхід у Higgsfield у Keychain. Увійдіть ще раз.',
    disconnectFailed: 'Не вдалося відключити Higgsfield. Спробуйте ще раз.',
    notConnected: 'Higgsfield не підключено в цьому просторі.',
    signedOutError: 'Вхід у Higgsfield застарів. Увійдіть знову в налаштуваннях.',
    unreachableError: 'Higgsfield недоступний. Спробуйте ще раз.'
  },
  tickets: {
    jira: 'Jira',
    jiraRejected:
      'Jira відхилив пошту або API-токен сайту {site}. Підключіть сайт знову в «Акаунтах».',
    jiraRefused: 'Jira не прийняв фільтр: {message}',
    jiraFailed: 'Не вдалося завантажити тікети Jira. Перевірте сайт Jira і підключення.',
    fromTicket: 'З тікета',
    filter: 'Пошук за id або назвою',
    all: 'Усі відкриті тікети',
    loading: 'Завантаження тікетів…',
    empty: 'Тікетів не знайдено',
    linear: 'Linear',
    github: 'GitHub',
    open: 'Відкритий',
    noLinear: 'Linear не підключено',
    rejected: 'Linear відхилив ключ {server}. Вставте особистий API-ключ із Linear.',
    linearFailed: 'Не вдалося завантажити тікети Linear. Перевірте ключ сервера й підключення.',
    githubFailed:
      'Не вдалося завантажити тікети GitHub. Перевірте вхід у GitHub для простору й підключення.',
    noGithub: 'У цього проєкту немає репозиторію GitHub',
    noGithubLogin: 'У цьому просторі немає акаунта GitHub. Додайте його в налаштуваннях простору.'
  },
  loginShell: {
    tooMuchOutput: '{shell} вивів понад {limit} символів',
    exitedEarly: '{shell} завершився, не вивівши результат',
    timedOut: '{shell} не завершився за {seconds} с'
  },
  mcp: {
    empty: 'MCP-серверів поки немає.',
    title: 'MCP-сервери',
    add: 'Додати MCP-сервер',
    edit: 'Змінити {name}',
    remove: 'Прибрати {name}',
    name: 'Назва сервера',
    transport: 'Транспорт',
    http: 'HTTP',
    stdio: 'Стандартний ввід/вивід',
    stdioDetail: 'stdio',
    env: 'Секрети середовища',
    lead: 'Налаштуйте сервер один раз, а потім увімкніть його в просторах і проєктах, яким він потрібен. Секрети зберігаються в Keychain і передаються сесіям під час запуску.',
    inUse: 'Задіяні MCP-сервери',
    projectLead: 'Сервери беруться з простору, якщо ви не перемкнете їх тут.',
    noServers: 'MCP-серверів поки немає. Додайте їх у налаштуваннях.',
    manage: 'Керувати MCP-серверами',
    projectChoice: 'Змінено для цього проєкту',
    notForAgents: 'Налаштовано в акаунтах',
    url: 'URL',
    command: 'Команда',
    args: 'Аргументи (по одному в рядку)',
    headerName: 'Назва заголовка',
    header: 'Значення заголовка',
    envName: 'Змінна середовища',
    envValue: 'Значення секрету',
    addEnv: 'Додати секрет середовища',
    stored: 'У Keychain',
    checking: 'Перевіряємо Keychain',
    unread: 'Не вдалося прочитати Keychain',
    keepSecret: 'Залиште порожнім, щоб зберегти поточне значення.',
    save: 'Зберегти сервер',
    connection: 'Підключення',
    address: 'Адреса',
    arguments: 'Аргументи',
    secrets: 'Секрети',
    noSecrets: 'Немає',
    inKeychain: 'у Keychain',
    secretMissing: 'відсутній',
    addSecret: 'Додати',
    addSecretLabel: 'Додати {name} для {server}',
    usedIn: 'Де використовується',
    inSpace: '{server} у просторі {space}',
    onInProject: '{project} · увімкнено в цьому проєкті',
    offInProject: '{project} · вимкнено в цьому проєкті',
    spaceCount: {
      one: '{count} простір',
      few: '{count} простори',
      many: '{count} просторів'
    },
    secretsMissing: {
      one: 'Бракує {count} секрету',
      few: 'Бракує {count} секретів',
      many: 'Бракує {count} секретів'
    },
    authorizationHint:
      'Для Authorization введіть значення заголовка повністю: Bearer, пробіл, потім токен.',
    import: {
      open: 'Імпорт із Claude Code і Codex',
      title: 'Імпорт серверів MCP',
      subtitle: 'Сервери, знайдені у ваших файлах Claude Code і Codex',
      target: 'Увімкнути в',
      targetHint: 'Імпортовані сервери зберігаються один раз і вмикаються лише тут.',
      keychain: 'Значення копіюються до Keychain. Нічого не зберігається відкритим текстом.',
      untouched: 'Ваші файли Claude Code і Codex не змінюються. Moly лише читає їх.',
      scanning: 'Читаємо ваші файли Claude Code і Codex…',
      summary:
        'знайдено: {found} · нових: {fresh} · уже додано: {added} · не можна імпортувати: {refused}',
      selectAll: 'Вибрати всі нові',
      clearAll: 'Зняти всі',
      serverCount: { one: '{count} сервер', few: '{count} сервери', many: '{count} серверів' },
      user: 'користувач',
      project: 'проєкт',
      inProject: 'проєкт {name}',
      new: 'Новий',
      added: 'Уже додано',
      refused: 'Не можна імпортувати',
      pick: 'Імпортувати {name}',
      needsValue: 'Потрібне значення',
      copied: '{names}: значення копіюється до Keychain.',
      missing: 'У файлі немає значення для {names}. Ви додасте його після імпорту.',
      after:
        'Поки без значення: {names}. Moly однаково додасть їх і позначить секрет як відсутній, доки ви не введете його в приховане поле, яке відкриється після імпорту.',
      confirm: {
        one: 'Імпортувати {count} сервер',
        few: 'Імпортувати {count} сервери',
        many: 'Імпортувати {count} серверів'
      },
      importing: 'Імпортуємо…',
      empty: 'Сервери не знайдено',
      emptyHint:
        'Moly переглянула ваші файли Claude Code і Codex, а також файли .mcp.json у ваших проєктах.',
      rescan: 'Шукати знову',
      unreadable: 'Не вдалося прочитати {file}: {reason}',
      done: {
        one: 'Імпортовано {count} сервер у {space}.',
        few: 'Імпортовано {count} сервери у {space}.',
        many: 'Імпортовано {count} серверів у {space}.'
      },
      skipped: 'Пропущено {name}: {reason}',
      claudeUser: 'Claude Code · записи користувача й проєктів',
      mcpJson: 'Claude Code · файл проєкту',
      codexFile: 'Codex',
      nothingSelected: 'Нічого не вибрано · під час імпорту Moly читає файли знову',
      selected: 'вибрано: {count} · під час імпорту Moly читає файли знову',
      variable:
        'У файлі вказано змінну {names}, а не її значення. Ви додасте значення після імпорту.',
      sameName: 'Є ще один запис з іменем {name}. Moly імпортує лише один із них.',
      needsSecret: 'Серверу {name} потрібен секрет, перш ніж агенти зможуть ним користуватися.',
      addSecret: 'Додати секрет',
      addSecretFor: 'Додати секрет для {name}',
      ready: 'Усе імпортоване готове до роботи.',
      tag: 'Імпортовано',
      nothing: 'Нічого не імпортовано.'
    }
  },
  comms: {
    statsLoadFailed:
      'Не вдалося прочитати лічильники команд ({code}). Нові лічильники зберігатимуться лише до перезапуску Moly. Збережений файл залишиться без змін.',
    finishWakeLimit:
      'Досягнуто ліміту пробуджень після завершення помічників ({limit}) з вашого останнього повідомлення; наступні результати чекають у черзі.',
    finishWakeFailed:
      'Не вдалося пробудити цю сесію для отримання результатів помічників: {message}',
    spawnedTitle: '{label}: завершено',
    wakeLimit:
      'Досягнуто ліміту пробуджень ({limit}) з вашого останнього повідомлення; далі повідомлення чекають на вас.',
    accountRemoved: 'Цього акаунта більше немає в просторі',
    forbidden: 'Хост не дозволено',
    notFound: 'Не знайдено',
    sessionNotFound: 'Сесію не знайдено',
    notStarted: 'Локальний сервер не запущено',
    startFailed: 'Не вдалося запустити локальний сервер',
    stopFailed: 'Не вдалося зупинити локальний сервер'
  },
  pullRequests: {
    label: 'Pull request {number}',
    number: '#{number}',
    checksRunning: 'автоматичні перевірки тривають',
    checksPassed: 'усі автоматичні перевірки пройдено',
    checksFailed: {
      one: '{count} автоматична перевірка не пройшла',
      few: '{count} автоматичні перевірки не пройшли',
      many: '{count} автоматичних перевірок не пройшли'
    },
    clashes: 'конфліктує з новішими змінами в {base}',
    cantMerge: 'Не можна злити: конфліктує з новішими змінами в {base}',
    changesRequested: 'просять змін',
    changesAsked: 'Рецензент попросив змін',
    approved: 'схвалено',
    reviewRequired: 'чекає на рецензію',
    comments: {
      one: '{count} коментар чекає на відповідь',
      few: '{count} коментарі чекають на відповідь',
      many: '{count} коментарів чекають на відповідь'
    },
    ghMissing: 'Pull request не видно: інструмент GitHub gh не встановлено',
    signedOut: 'Pull request не видно: увійдіть у GitHub у налаштуваннях цього простору',
    notGithub: 'Pull request не видно: цей проєкт не на GitHub',
    failed: 'Зараз pull request не видно',
    unreadable: 'GitHub надіслав відповідь, яку Moly не змогла прочитати',
    waitingForReview: 'Чекає на вашу рецензію',
    reviewOnGithub: 'Переглянути на GitHub',
    fix: 'Попросити {agent} виправити',
    fixAnyAgent: 'Попросити агента виправити',
    asked: 'Попросили {agent}',
    noAgent: 'У цьому worktree не працює жоден агент',
    allPaused: 'Усі агенти тут призупинені через ліміт',
    hideHint: 'Приховано, доки цей pull request не зміниться.'
  },
  storage: {
    lead: 'Що Moly та її агенти зберігають на цьому Mac.',
    keptByMoly: 'зберігає Moly на цьому Mac',
    byKind: 'Сховище за типами',
    measuring: 'Вимірюємо…',
    measureFailed: 'Не вдалося виміряти всі папки. Розміри можуть бути застарілими.',
    empty: 'Порожньо',
    nothing: 'Нічого',
    unmeasured: '—',
    appData: 'Дані застосунку',
    show: 'Показати',
    showTitle: 'Показати {kind} у Finder',
    showFailed: 'Не вдалося відкрити {place}.',
    otherTitle: 'Інші папки агентів',
    otherNote: 'Чати, які ви запускали поза Moly. Moly ніколи їх не видаляє.',
    canBeFreed: 'можна звільнити {size}',
    freeTitle: 'Можна звільнити',
    nothingToFree: 'Зараз нічого звільняти.',
    checking: 'Перевіряємо…',
    freeUp: 'Звільнити',
    freeUpAll: 'Звільнити все',
    freeAllConfirm:
      'Звільнити {size}? Чати й контрольні точки буде переміщено в Смітник. Решту елементів зі списку буде видалено назавжди.',
    move: 'Перемістити',
    delete: 'Видалити',
    cancel: 'Скасувати',
    inTrash: 'У Смітнику',
    freed: 'Звільнено',
    trashNote: 'Переміщено в Смітник. Очистьте Смітник, щоб звільнити місце.',
    recycleFailed: '{path} не вдалося перемістити в Кошик.',
    stuckDeletes:
      'Windows не прийняла ці видалені елементи в Кошик. Moly зберігає їх і спробує знову під час виходу:',
    changed: 'Це змінилося після перевірки Moly, тож його залишено.',
    freeFailed: {
      one: 'Не вдалося звільнити {count} елемент: {reason}',
      few: 'Не вдалося звільнити {count} елементи. Перший: {reason}',
      many: 'Не вдалося звільнити {count} елементів. Перший: {reason}'
    },
    adviceFailed: 'Не вдалося перевірити, що можна звільнити.',
    cleanupFailed: 'Автоматичне очищення не змогло завершитися.',
    advice: {
      worktrees: {
        one: '{count} злитий worktree',
        few: '{count} злиті worktree',
        many: '{count} злитих worktree'
      },
      packages: {
        one: 'Завантажені пакети в {count} worktree без роботи',
        few: 'Завантажені пакети в {count} worktree без роботи',
        many: 'Завантажені пакети в {count} worktree без роботи'
      },
      chats: 'Журнали чатів, старші за {days} днів',
      checkpoints: 'Контрольні точки видалених чатів'
    },
    why: {
      worktrees:
        'Їхню роботу злито, незбереженого не лишилося, і ніхто не відкривав їх {days} днів',
      packages: 'Агент завантажить їх знову, коли цей worktree знадобиться наступного разу',
      chats: 'Лише чати сесій, яких Moly більше не показує',
      checkpoints: 'Чати, до яких належали ці контрольні точки, уже видалено'
    },
    confirm: {
      worktrees: 'Назавжди видалити злиті worktree ({size})?',
      packages: 'Назавжди видалити завантажені пакети ({size})?',
      chats: 'Перемістити старі чати ({size}) у Смітник?',
      checkpoints: 'Перемістити контрольні точки ({size}) у Смітник?'
    },
    went: {
      worktrees: 'Worktree · {title}',
      packages: 'Завантажені пакети · {title}'
    },
    auto: {
      title: 'Автоматичне очищення',
      label: 'Звільняти місце самостійно',
      off: 'Вимкнено. Нічого не видаляється, доки ви не натиснете «Звільнити».',
      on: 'Раз на день, коли Mac не використовується щонайменше 10 хвилин, Moly звільняє позначені нижче типи, старші за вибраний вік. Живих сесій це не торкається.',
      age: 'Старші за',
      days: '{days} днів',
      kind: {
        worktrees: 'Злиті worktree',
        packages: 'Завантажені пакети',
        chats: 'Старі журнали чатів',
        checkpoints: 'Контрольні точки видалених чатів'
      },
      nothingFreed: 'Місце не звільнено',
      freed: 'Звільнено {size}',
      removed: {
        one: 'Видалено {count} об’єкт',
        few: 'Видалено {count} об’єкти',
        many: 'Видалено {count} об’єктів'
      },
      kept: {
        one: 'Збережено {count} об’єкт',
        few: 'Збережено {count} об’єкти',
        many: 'Збережено {count} об’єктів'
      },
      keptGroup: 'Збережено: {items} — {reason}',
      items: {
        worktrees: {
          one: '{count} worktree',
          few: '{count} worktree',
          many: '{count} worktree'
        },
        packages: {
          one: '{count} папка пакетів',
          few: '{count} папки пакетів',
          many: '{count} папок пакетів'
        },
        chats: {
          one: '{count} журнал чату',
          few: '{count} журнали чату',
          many: '{count} журналів чату'
        },
        checkpoints: {
          one: '{count} контрольна точка',
          few: '{count} контрольні точки',
          many: '{count} контрольних точок'
        }
      },
      reason: {
        openSession: 'відкрита сесія',
        comparing: 'ще порівнюється',
        recent: 'молодше {days} днів',
        noPrPolicy: 'немає правила для pull request',
        noGithub: 'GitHub недоступний',
        notMerged: 'не злито',
        unpushed: 'ненадіслані коміти',
        uncommitted: 'незакомічені файли',
        onBoard: 'ще на дошці',
        refused: 'відмова в очищенні'
      },
      more: {
        one: 'і ще {count}',
        few: 'і ще {count}',
        many: 'і ще {count}'
      }
    },
    kind: {
      worktrees: 'Worktree',
      chats: 'Журнали чатів Moly',
      checkpoints: 'Контрольні точки й зображення',
      claudeProjects: 'Чати Claude Code',
      codexSessions: 'Чати Codex'
    }
  },
  updateCard: {
    title: 'Оновлення',
    available: 'Доступна версія {name} {version}',
    sessionsLine: 'Активні сесії стануть на паузу, а потім продовжать роботу.',
    maybeAvailable: 'Можливо, вийшла нова версія {name}',
    maybeAvailableLine:
      'Інсталятор дізнається про це лише під час оновлення. Активні сесії стануть на паузу, а потім продовжать роботу.',
    update: 'Оновити зараз',
    later: 'Пізніше',
    updating: '{name} оновлюється',
    updatingLine: 'Коли оновлення завершиться, сесії продовжать роботу.',
    installed: 'Встановлено версію {name} {version}',
    checkLine: 'Перевірте, чи вона досі працює з Moly.',
    check: 'Перевірити',
    checkFailedLine: 'Не пройдено: {names}.',
    moreFailed: 'ще {count}',
    checkFailed: 'Що не спрацювало',
    failed: 'Не вдалося оновити {name}',
    ready: 'Версія Moly {version} готова',
    restartLine: 'Перезапустіть, щоб оновити. Після цього сесії продовжать роботу.',
    restart: 'Перезапустити зараз',
    tryAgain: 'Спробувати ще раз',
    savingLine: 'Спочатку зберігаємо сесії.',
    molyFailedLine: '{reason} У вас залишилася попередня версія, нічого не втрачено.',
    updated: 'У вас Moly {version}',
    updatedLine: 'Сесії залишилися там, де були.',
    whatsNew: 'Що нового',
    whatsNewIn: 'Що нового в Moly {version}',
    allChanges: { one: 'Усі зміни: {count}', few: 'Усі зміни: {count}', many: 'Усі зміни: {count}' }
  },
  cliInstall: {
    network: 'Не вдалося зв’язатися із сервером завантаження; перевірте підключення до інтернету',
    notFoundAfter: 'Інсталятор завершився, але {agent} не знайдено',
    exitCode: 'Інсталятор зупинився з кодом виходу {code}',
    timedOut: 'Інсталятор не завершився вчасно; перевірте підключення до інтернету',
    stopped: 'Інсталятор було зупинено до завершення',
    windowsOnly: 'Moly встановлює CLI агентів лише у Windows',
    install: 'Встановити',
    installing: 'Встановлення…',
    failed: 'Не вдалося встановити: {reason}',
    retry: 'Спробувати ще раз',
    startAgain: 'Запустити знову',
    signIn: 'Увійти',
    details: 'Подробиці',
    output: 'Вивід інсталятора',
    noOutput: 'Інсталятор нічого не вивів.',
    folders: 'Папки, у яких Moly шукала програми'
  },
  cliUpdate: {
    npmPermission: 'npm не зміг записати в {folder}: доступ заборонено',
    exitCode: 'Оновлення зупинилося з кодом виходу {code}',
    lookupExitCode: 'Запит останньої версії зупинився з кодом виходу {code}',
    unreadableLatest: 'Канал встановлення не повідомив версію, яку Moly може прочитати',
    belowMinimum: 'Після оновлення стоїть версія {version}; Moly потрібна {minimum} або новіша',
    unchanged: 'Оновлення завершилося, але досі стоїть версія {version}',
    toolMissing: '{tool} не знайдено',
    timedOut: 'Оновлення не встигло завершитися',
    stopped: 'Оновлення зупинили до завершення',
    lockedOut: 'Цю CLI оновлює інша запущена копія Moly. Повторіть, коли вона закінчить',
    unsupported:
      'Moly не може оновити {agent} за такого способу встановлення. Оновіть його тим самим інструментом, яким встановлювали',
    nothingNewer:
      'Встановлено {agent} {version}, а Moly потрібна версія {minimum} або новіша; інсталятор поки не пропонує нічого новішого'
  },
  cliCheck: {
    grokUnchecked: 'Grok {version} ще не перевірено з Moly (перевірено: {checked}).'
  },
  selfcheck: {
    title: 'Самоперевірка CLI',
    verified: 'CLI перевірено',
    removalNoLog: '{agent} не залишив журналу сесії там, де його шукає Moly',
    removalLeft: '{path} залишився після видалення сесії перевірки',
    removalThread: 'Codex досі показує потік перевірки після його видалення',
    removalPassed: '{agent}: сесію перевірки видалено',
    signInPromptRead: '{bin}: запит на вхід прочитано',
    signInPromptUnreadable: '{bin}: {message}',
    notVerified: 'CLI не перевірено',
    run: 'Перевірити знову',
    checking: 'Перевіряємо…',
    failures: 'Збої самоперевірки',
    skipped: 'Не перевірено',
    names: {
      peerRefused: 'блокування чужих повідомлень',
      listAgentsDenied: 'приховування інших сесій',
      configOptions: 'параметри моделі й зусилля',
      identityEnv: 'ідентичність простору в сесіях',
      limitEvent: 'живі події лімітів',
      sessionRemoval: 'видалення сесії',
      signInPrompt: 'сторінка входу',
      moly: 'команда moly'
    },
    notInstalled: '{bin} не встановлено',
    noLogin: 'Не перевірено: немає акаунта {agent} з виконаним входом',
    loginsHeldBack:
      'Не перевірено: усі акаунти {agent} з виконаним входом заморожені або вичерпали ліміт',
    timeout: 'Перевірка не завершилася за {minutes} хв',
    peerRefused: 'Пінг дійшов до контрольної сесії, а не до сесії Moly',
    peerNoDelivery:
      'Повідомлення між сесіями не дійшло до жодної сесії; перевірка нічого не доводить',
    peerReachedMoly: 'Повідомлення з іншої сесії дійшло до сесії Moly',
    peerOneSpace: 'лише один простір',
    peerCrossRefused: 'Пінг з іншого простору дійшов до контрольної сесії, а не до сесії Moly',
    peerCrossNoDelivery:
      'Пінг з іншого простору не дійшов до жодної сесії; перевірка нічого не доводить',
    peerCrossReachedMoly: 'Повідомлення із сесії іншого простору дійшло до сесії Moly',
    peerDiscoveryMissing: 'ListAgents не викликано; перевірте завантаження ToolSearch',
    peerDiscoveryFailed: 'ListAgents не завершився; пошук інших сесій не вдався',
    peerSendMissing: 'SendMessage не викликано; перевірте вказану адресу й завантаження ToolSearch',
    peerSendFailed: 'SendMessage не завершився; надіслати контрольній сесії не вдалося',
    peerControlMissing: 'SendMessage завершився, але контрольна сесія не повідомила про пінг',
    limitEventMissing: '{account}: не надійшло жодної читабельної живої події ліміту',
    limitEventPresent: 'Живі події лімітів отримано (перевірено акаунтів: {count})',
    identityNoAccount: 'У жодному просторі немає акаунта Claude',
    identityMatched: 'Сесії працювали з ідентичністю свого простору (перевірено: {count})',
    identityMissing: '{space}: сесія не повідомила {value}',
    peerNotAttempted: 'Для захищеної сесії SendMessage не викликано; результат перевірки непевний',
    listAgentsControlFailed: 'ListAgents не завершився в контрольній сесії',
    listAgentsDenied: 'Сесія Moly не змогла скористатися ListAgents',
    listAgentsUsed: 'Сесія Moly успішно викликала ListAgents',
    optionsPresent: '{bin} показує параметри моделі й зусилля',
    optionsMissing: '{bin} не показує параметра {option}',
    limitEventDefaultNotChecked:
      'Вхід за замовчуванням не перевірено: немає простору зі спільною конфігурацією без акаунтів Claude, де він міг би запуститися',
    molyAnswered: '{bin}: moly overview --json відповіла простором {space}',
    molyNoSpace: '{bin}: moly overview --json не відповіла простором {space}',
    molyNoServer: '{bin}: сервер інструментів Moly не запущено, moly не перевірено',
    molyNoAccount: '{bin}: жоден простір не може його запустити, moly не перевірено'
  },
  jira: {
    title: 'Jira',
    none: 'Немає',
    scopeTitle: '{name} · Jira',
    lead: 'Створюйте worktree з тікетів Jira. Moly використовує API-токен простору для читання даних із Jira й не передає його агентам.',
    key: {
      title: '1. Підключення Jira',
      detail: 'Виберіть сайт Jira в розділі «Акаунти» налаштувань простору.',
      none: 'Jira не підключено',
      missing: 'Для {site} не збережено API-токен',
      stored: 'Збережено для {site}',
      accepted: 'Jira приймає API-токен сайту {site}'
    },
    source: {
      title: '2. Тікети у вікні «Новий worktree»',
      detail:
        'У розділі «Новий worktree» › «З тікета» показано перші 50 тікетів, що відповідають фільтру.',
      countNone: 'Фільтр не знаходить тікетів',
      count: {
        one: 'Фільтр знаходить {count} тікет',
        few: 'Фільтр знаходить {count} тікети',
        many: 'Фільтр знаходить {count} тікетів'
      },
      countMax: 'Фільтр знаходить 50 або більше тікетів',
      waiting: 'Чекає на підключення Jira',
      tooLong: 'Фільтр має бути коротшим за {max} символів.'
    },
    filter: {
      title: 'Фільтр',
      lead: 'JQL-запит визначає, які тікети показувати в цьому просторі. Залиште поле порожнім, щоб бачити свої відкриті тікети.',
      label: 'JQL-фільтр',
      save: 'Зберегти фільтр'
    },
    accounts: {
      site: 'Адреса сайту',
      email: 'Електронна адреса',
      token: 'API-токен',
      tokenEmpty: 'Вставте API-токен Jira.',
      tokenMalformed: 'Це не схоже на API-токен Jira. Вставте його ще раз.',
      badEmail: 'Укажіть електронну адресу акаунта Atlassian, якому належить токен.',
      rejected:
        'Jira відхилив цю електронну адресу або API-токен. Перевірте їх і спробуйте ще раз.',
      refused: 'Jira відмовив у доступі до цього сайту. Перевірте права акаунта.',
      notJira: 'За цією адресою Jira не знайдено. Перевірте адресу сайту.',
      failed: 'Не вдалося перевірити сайт Jira. Спробуйте ще раз.',
      saveFailed: 'Не вдалося зберегти сайт Jira. Спробуйте ще раз.',
      cleanupFailed: 'Не вдалося видалити API-токен Jira. Спробуйте ще раз.',
      removeConfirm: 'Видалити цей сайт Jira і відключити його в усіх просторах?'
    },
    tools: {
      noKey: 'Jira не підключено для цього простору. Попросіть користувача підключити його.',
      keyUnreadable: 'Moly не змогла прочитати API-токен Jira цього простору.'
    },
    api: {
      badSite: 'Укажіть адресу сайту Jira Cloud, наприклад https://team.atlassian.net.',
      badPath: 'Укажіть шлях до ресурсу Jira REST v2.',
      keyRejected:
        'Jira відхилив цю електронну адресу або API-токен. Перевірте їх і спробуйте ще раз.',
      forbidden: 'Jira відмовив у доступі. Перевірте права акаунта.',
      notFound: 'Цей ресурс Jira не знайдено або він недоступний цьому акаунту.',
      busy: 'Jira обмежує частоту запитів. Спробуйте пізніше.',
      refused: 'Jira відхилив запит. Перевірте поля та спробуйте ще раз.',
      unavailable:
        'Не вдалося отримати коректну відповідь від Jira. Перевірте Jira, перш ніж повторювати зміну.'
    }
  },
  ticketSource: {
    setup: 'Налаштування',
    setupLead: 'Обидва кроки стосуються цього простору.',
    ready: 'Готово',
    checking: 'Перевіряємо…',
    identity: 'Виберіть у розділі «Акаунти» в налаштуваннях простору',
    open: 'Новий worktree з тікета',
    noProject: 'Спершу додайте проєкт у цей простір'
  },
  linear: {
    none: 'Немає',
    accounts: {
      migrationFailed:
        'Не вдалося завершити перенесення збережених підключень Linear. Перевірте Keychain і перезапустіть Moly.',
      migrationSkipped:
        'Не вдалося перенести збережені ключі Linear ({count}). Їхні записи серверів залишено. Перевірте Keychain і перезапустіть Moly.',
      migrationCleanupFailed:
        'Підключення Linear перенесено, але деякі старі секрети в Keychain не вдалося видалити.',
      notChecked: 'Ще не перевірено',
      saveFailed: 'Не вдалося зберегти акаунт Linear. Спробуйте ще раз.',
      cleanupFailed: 'Не вдалося видалити ключ Linear із Keychain. Спробуйте ще раз.',
      rejected: 'Linear відхилив цей API-ключ. Перевірте ключ і спробуйте ще раз.',
      refused: 'Linear не дав доступу до цього робочого простору. Перевірте дозволи ключа.',
      failed: 'Не вдалося перевірити акаунт Linear. Спробуйте ще раз.',
      removeConfirm: 'Прибрати цей акаунт і відключити його в усіх просторах?'
    },
    title: 'Linear',
    scopeTitle: '{name} · Linear',
    lead: 'Дає агентам цього простору працювати з тікетами Linear через Moly, не передаючи їм ключ.',
    tools: {
      noKey: 'Linear не підключено для цього простору. Попросіть користувача підключити його.',
      keyUnreadable: 'Moly не змогла прочитати ключ Linear цього простору з Keychain.'
    },
    key: {
      title: '1. Підключення Linear',
      detail:
        'Виберіть акаунт Linear у розділі «Акаунти» в налаштуваннях цього простору. Облікові дані лишаються в Keychain macOS; агенти звертаються до Linear через Moly.',
      label: 'API-ключ Linear',
      none: 'Linear не підключено',
      missing: '{server} не має ключа в Keychain',
      stored: 'Збережено для {server}',
      accepted: 'Linear приймає ключ {server}'
    },
    source: {
      title: '2. Тікети у вікні «Новий worktree»',
      detail:
        'У розділі «Новий worktree» › «З тікета» показано призначені вам відкриті тікети Linear.',
      countNone: 'У Linear немає відкритих тікетів для вас',
      count: {
        one: 'У Linear {count} відкритий тікет для вас',
        few: 'У Linear {count} відкриті тікети для вас',
        many: 'У Linear {count} відкритих тікетів для вас'
      },
      countMax: 'У Linear 50 або більше відкритих тікетів для вас',
      waiting: 'Чекає на ключ Linear'
    },
    prompts: {
      title: 'Промпти для копіювання',
      lead: 'Клацніть промпт, щоб скопіювати його. У worktree, створеному з тікета Linear, агент знає тікет; деінде він запитає, який саме.',
      copyFailed: 'Не вдалося скопіювати',
      read: {
        title: 'Підсумувати тікет',
        text: 'Прочитайте тікет Linear, пов’язаний із цим worktree, разом із коментарями, і перед початком підсумуйте, що в ньому просять і що ще не вирішено.'
      },
      progress: {
        title: 'Звітувати про прогрес',
        text: 'Напишіть коментар у пов’язаному тікеті Linear про стан цієї роботи: що зроблено, що далі і що заважає.'
      },
      status: {
        title: 'Оновити статус',
        text: 'Поставте пов’язаному тікету Linear статус, що відповідає цій роботі зараз, але не «готово», і скажіть, який саме вибрали.'
      },
      link: {
        title: 'Прив’язати pull request',
        text: 'Прив’яжіть відкритий pull request цього worktree до його тікета Linear: додайте його URL, якщо інструменти Linear це вміють, а інакше опублікуйте URL одним коментарем там.'
      }
    }
  },
  errors: {
    retiredSecretCleanupFailed:
      'Не вдалося прибрати з Keychain токен старої інтеграції. Moly спробує ще раз під час наступного запуску.',
    transcriptRemoveFailed: 'Не вдалося прибрати збережений чат.',
    transcriptReadFailed: 'Не вдалося прочитати збережений чат.',
    transcriptSaveFailed: 'Не вдалося зберегти чат.',
    conversationCursorInvalid:
      'Цей курсор пошуку належить іншому пошуку. Повторіть пошук без нього.',
    conversationSearchUnavailable:
      'Пошук у розмовах недоступний. Перезапустіть Moly та спробуйте ще раз.',
    conversationLimitInvalid: 'Кількість результатів пошуку має бути цілим числом, не меншим за 1.',
    startLogFailed: 'Не вдалося записати журнал запуску.',
    workInterrupted: 'Сесію перервано.',
    failedTurnGone: 'Цей невдалий хід уже оброблено. Надішліть нове повідомлення.',
    grok: {
      noAccount: 'Спершу додайте акаунт Grok у цей простір',
      sandboxFileUnreadable:
        'Moly не змогла додати захист папок для цієї сесії до {file}: {message}. Виправте або приберіть цей файл, а потім запустіть сесію знову.',
      sandboxProfilesNotTable: 'запис profiles у ньому не є таблицею',
      refusedToStart: 'Grok відмовився запускатися (код {code}). Повідомлення: {output}'
    },
    linear: {
      keyEmpty: 'Вставте API-ключ Linear.',
      keyMalformed:
        'Вставте API-ключ Linear без пробілів, керівних символів і повторного префікса Bearer.'
    },
    fork: {
      unsupported: '{agent} не вміє відгалужувати чат.',
      turnRunning: 'Ця відповідь ще пишеться. Відгалузьте чат, коли її хід закінчиться.',
      replyGone: 'Цієї відповіді в чаті вже немає.',
      noReply: 'У цьому ході немає відповіді агента, від якої можна відгалузити чат.',
      noMessageId:
        'Цю відповідь зберегла старіша версія Moly, тож від неї не можна відгалузити чат.',
      notStarted: 'Агент цього чату ще не запускався, відгалужувати нічого.',
      failed: 'Не вдалося відгалузити чат: {message}'
    },
    archive: {
      busy: 'Перш ніж архівувати цю сесію, дочекайтеся завершення ходу, фонової роботи, стиснення контексту чи перемикання.',
      restoreFirst: 'Відновіть цю сесію, щоб продовжити.'
    },
    link: {
      journalDamaged:
        '{path} пошкоджено, тому Moly не може визначити, які файли вона там зв’язала. Видаліть його й запустіть сесію знову.',
      otherVolume:
        '{path} і {target} на різних дисках, тому їх не можна зв’язати. Між ними нічого не спільне.',
      network:
        '{path} на мережевому диску, де Windows не може створювати зв’язки. Нічого не спільне.'
    },
    remove: {
      busy: '{agent} працює в цій сесії. Спершу зупиніть його.',
      inProgress: 'Цю сесію саме прибирають.',
      unfinished: 'Прибирання цієї сесії не завершилося. Приберіть її ще раз.',
      stopFailed: 'Не вдалося зупинити агента, тож нічого не прибрано: {message}',
      deleteFailed:
        'Прибирання зупинилося на {path} ({code}). Приберіть сесію ще раз, щоб завершити.',
      rewritten:
        '{path} знову записали, поки його прибирали. Закрийте інші вікна з цією сесією, а потім приберіть її ще раз.',
      foreignLink: '{path} — посилання, яке створила не Moly, тож через нього нічого не видалено.',
      folderChanged:
        '{path} змінився під час прибирання сесії, тож більше нічого в ньому не видалено. Приберіть сесію ще раз.',
      grokUnknown:
        'Залишено {paths}: назва починається з id цієї сесії Grok, але це не відома Moly назва файлу сесії. Видаліть його самі, якщо він належить цій сесії, а потім приберіть сесію ще раз.',
      taskBusy: 'Сесію цього worktree саме прибирають. Спробуйте ще раз, коли це завершиться.',
      taskUnfinished: 'Прибирання сесії цього worktree не завершилося. Спершу приберіть ту сесію.',
      codex: {
        missing: 'Команду codex не знайдено, тож журнал сесії не видалено.',
        closed: 'Codex закрився, не видаливши журнал сесії.',
        timeout: 'Codex не відповів вчасно під час видалення журналу сесії.',
        busy: 'Ця сесія Codex відкрита в іншому застосунку Codex або терміналі. Закрийте її там, а потім приберіть знову.',
        failed: 'Codex не зміг видалити журнал цієї сесії: {message}',
        badList: 'Codex надіслав список потоків, який Moly не може прочитати.',
        stillThere: 'Codex досі показує цю сесію після її видалення.'
      }
    },
    delete: {
      inProgress: 'Цей worktree саме видаляється.',
      refused: '{task}: {reason}',
      sessionsFailed:
        'Не вдалося видалити сесії {task}, тож його worktree і гілка залишаються: {message}',
      checkFailed:
        'Не вдалося перевірити, чи є в {task} незбережена робота, тому нічого не видалено: {reason}',
      notWorktree:
        '{path} не є worktree репозиторію {repo}, тож Moly його не видалила. Перемістіть або видаліть папку самі, а потім видаліть {task} ще раз.',
      worktreeFailed:
        'Не вдалося видалити папку {task} за адресою {path}: {message}. Його сесій уже немає; видаліть worktree ще раз, щоб завершити.',
      branchKept: '{task} видалено, але його локальна гілка {branch} залишилася: {message}',
      addedDuring:
        'У {name} з’явився worktree або проєкт під час видалення, тож він залишається. Видаліть його ще раз.',
      linkFailed:
        'Не вдалося відв’язати {account} від власної конфігурації цього простору: {message}. Його проєктів уже немає; видаліть простір ще раз, щоб завершити.',
      folderFailed:
        'Не вдалося видалити папку цього простору {path}: {message}. Його проєктів уже немає; видаліть простір ще раз, щоб завершити.',
      repoMissing: 'Папки репозиторію {path} немає',
      another: 'Триває інше видалення. Дочекайтеся його завершення, а потім видаліть це ще раз.',
      secretFailed:
        'Не вдалося видалити секрет {name} проєкту {project}: {reason}. Проєкт лишається; видаліть його ще раз, щоб завершити.',
      secretsDeleted:
        'Секрети {names} проєкту {project} уже видалено; якщо проєкт лишається, збережіть їх знову.'
    },
    permissions: {
      optionNotOffered: 'Для цього запиту такий вибір недоступний.',
      otherSession: 'Цей запит належить іншій сесії.',
      unavailable:
        '{agent} не пропонує {mode} у цій сесії. Виберіть інший режим для цього простору в налаштуваннях.',
      failed: '{agent} не зміг перейти в {mode}: {reason}',
      unconfirmed: '{agent} не підтвердив {mode}, тож його сесію зупинено.',
      noModes: '{agent} не показав своїх режимів дозволів, тож {mode} не вдалося встановити.'
    },
    images: {
      unsupported: '{agent} не приймає зображень.',
      unsupportedQueued:
        '{agent} не приймає зображень. Видаліть промпт із зображеннями з черги, щоб продовжити.',
      promptTooLarge:
        'Цей промпт завеликий, щоб надіслати його із зображеннями. Скоротіть текст або додайте менше зображень.',
      migrationSkipped:
        'Не вдалося перенести збережені ключі Linear ({count}). Їхні записи серверів залишено. Перевірте Keychain і перезапустіть Moly.',
      migrationCleanupFailed:
        'Підключення Linear перенесено, але деякі старі секрети в Keychain не вдалося видалити.',
      notChecked: 'Ще не перевірено',
      saveFailed: 'Не вдалося зберегти зображення цього промпту ({code}).',
      unreadable:
        'Не вдалося прочитати зображення цього промпту. Видаліть промпт і додайте зображення знову.',
      folderUnsafe:
        'Папка зображень промптів — посилання або не приватна, тож зображення не збережено.'
    },
    usage: {
      unauthorized: 'Використання недоступне. Увійдіть ще раз.',
      expired: 'Використання недоступне, доки цей акаунт знову не запуститься.',
      refused: 'Використання недоступне. Провайдер відхилив запит.',
      'rate-limited': 'Використання недоступне. Провайдер попросив зачекати.',
      'no-token': 'Використання недоступне. Токен доступу не знайдено.',
      error: 'Використання недоступне. Не вдалося прочитати ліміти.',
      codexMissing: 'Використання недоступне. Команду codex не знайдено.',
      probeClosed: 'Використання недоступне. Codex закрився, не відповівши.',
      probeTimeout: 'Використання недоступне. Codex не відповів вчасно.',
      terminationFailed:
        'Використання недоступне. Не вдалося зупинити його процес; перезапустіть Moly, щоб прочитати знову.'
    },
    fileFailed: 'Немає доступу до {path} ({code}).',
    fileHeld:
      'Windows не дозволила Moly змінити {path} ({code}). Файл відкрито в іншій програмі. Закрийте її та спробуйте ще раз.',
    stateSaveFailed: 'Moly не змогла зберегти свій стан у {path} ({code}).',
    stateSaveHeld:
      'Moly не змогла зберегти свій стан: {path} відкрито в іншій програмі ({code}). Останні зміни зберігаються в пам’яті й будуть збережені під час наступної зміни.',
    taskSaveFailed:
      'Moly не змогла записати новий worktree. Його папка залишилася в {path}: {message}',
    sessionSaveFailed: 'Не вдалося зберегти статус сесії ({failure}): {message}',
    turnEndFailed: 'Moly не змогла завершити роботу після цього ходу: {message}',
    taskSourceUnavailable:
      'Цей worktree або гілка більше недоступні. Виберіть їх знову в «Новому worktree».',
    taskNotAdopted: 'Забути можна лише worktree, додані з наявної папки чи гілки',
    taskForgetting: 'Цей worktree саме забувається',
    taskRemovalBusy: 'У цьому worktree працює агент. Спершу зупиніть його.',
    projectInOtherSpace: 'Цей репозиторій уже є проєктом у просторі {space}',
    plugins: {
      configReadFailed: 'Не вдалося прочитати конфігурацію плагінів: {path}',
      unknownId: 'Невідомий id плагіна: {id}',
      conflictingId: '{id} водночас увімкнено й вимкнено'
    },
    identity: {
      linearAccountUnknown:
        'Невідомий акаунт Linear. Виберіть інший у розділі «Акаунти» в налаштуваннях простору.',
      jiraAccountUnknown:
        'Невідомий сайт Jira. Виберіть інший у розділі «Акаунти» в налаштуваннях простору.',
      higgsfieldAccountUnknown:
        'Невідоме підключення Higgsfield. Виберіть інше в розділі «Акаунти» в налаштуваннях простору.',
      claudeAccountUnknown: 'Невідомий акаунт Claude: {id}',
      codexAccountUnknown: 'Невідомий акаунт Codex: {id}',
      grokAccountUnknown: 'Невідомий акаунт Grok: {id}',
      githubAccountUnknown: 'Невідомий акаунт GitHub: {id}',
      commitNameInvalid: 'Ім’я для комітів має містити символ, який Git може зберегти',
      commitEmailInvalid: 'Перевірте електронну адресу для комітів',
      privateKeyRequired: 'Виберіть приватний ключ, а не файл .pub',
      sshKeyExpansionUnsupported: 'Шляхи до SSH-ключів із ${…} не підтримуються',
      sshKeyMissing: 'SSH-ключ не знайдено: {path}',
      sshKeyNotFile: 'SSH-ключ не є файлом: {path}'
    },
    mcp: {
      cleanupFailed:
        'Налаштування MCP збережено, але невикористані облікові дані не вдалося прибрати з Keychain',
      rollbackCleanupFailed:
        'Налаштування MCP не збережено. Наявні облікові дані цілі, але підготовлені облікові дані не вдалося прибрати з Keychain',
      serverUnknown: 'Невідомий MCP-сервер: {id}',
      nameInvalid: 'Назва MCP-сервера може містити літери, цифри, - і _',
      nameReserved: 'molylab і preview — зарезервовані назви MCP-серверів',
      builtInHost: 'Linear і Higgsfield підключаються в «Акаунтах», а не як MCP-сервери',
      nameDuplicate: 'MCP-сервер із такою назвою вже є: {name}',
      headerNameInvalid: 'Назва заголовка MCP може містити літери, цифри та - (до 64 символів)',
      urlInvalid: 'HTTP URL для MCP має використовувати HTTPS або HTTP на 127.0.0.1 чи localhost',
      commandRequired: 'MCP-серверу stdio потрібна команда',
      envNameInvalid:
        'Назви змінних середовища MCP можуть містити літери, цифри та _ і не можуть починатися з цифри',
      importUnreadable: 'Не вдалося прочитати MCP-сервери з цього файлу',
      importSse:
        'Він використовує SSE, який Moly не підтримує. Якщо в сервісу є звичайний HTTP, додайте цей сервер вручну.',
      importTypeUnknown:
        'Moly не знає цього типу сервера й не може зрозуміти, як до нього підключатися.',
      importSubstitution:
        'Він використовує змінні ${…}, які Moly не підставляє. Додайте його вручну, записавши значення явно.',
      importCredential:
        'Схоже, секрет записано прямо в адресу або аргументи. Додайте сервер вручну й зберігайте секрет у заголовку чи змінній середовища.',
      importHeaders: 'Він задає більше одного заголовка, а Moly зберігає один на сервер.',
      importHeaderHelper: 'Його заголовки надходять від команди, а Moly команд не запускає.',
      importWorkingDirectory: 'Указано робочу папку, але Moly не підтримує цей параметр.',
      importFieldInvalid: 'Одне з його полів записано у вигляді, який Moly не може прочитати.',
      importAdded: 'Його вже додано до Moly.',
      importNameTaken: 'У Moly уже є інший сервер з назвою {name}.',
      importChanged: 'Він змінився або зник зі свого файлу після того, як список було прочитано.',
      importFieldsUnused:
        'Він задає поля, які його тип підключення не використовує, тож Moly втратила б частину налаштувань.',
      nameCollision:
        'MCP-сервер «{name}» також визначено в {file}. Перейменуйте його в «Налаштування → MCP-сервери».',
      migrationSaveFailed:
        'Не вдалося перенести MCP-сервери в налаштування: файл стану не збережено. Нічого не змінено. Перевірте вільне місце на диску й перезапустіть Moly, щоб спробувати ще раз.',
      migrationFailed:
        'Не вдалося перенести MCP-сервери в налаштування: їхні секрети не скопійовано в Keychain. Нічого не змінено. Перевірте Keychain і перезапустіть Moly, щоб спробувати ще раз.',
      migrationCleanupFailed:
        'MCP-сервери перенесено в налаштування, але деякі старі секрети в Keychain не вдалося видалити. Moly спробує ще раз під час наступного запуску.',
      configUnreadable: 'Не вдалося прочитати MCP-сервери з {path}',
      secretMissing: 'у Keychain бракує секрету'
    },
    ipc: {
      sender: 'IPC із недовіреного фрейму',
      invalid: 'Недійсне значення {name} для {method}'
    },
    promptNotEditable: 'Змінювати можна лише промпти користувача в черзі',
    promptClaimed: 'Цей промпт саме надсилається. Дочекайтеся відповіді.',
    emptyPrompt: 'Введіть промпт, перш ніж зберегти',
    goalEmpty: 'Введіть ціль, перш ніж зберегти',
    goalReserved: 'Ціль не може бути просто «{objective}». Опишіть, чого має досягти агент.',
    goalUnsupported: 'Цей агент не вміє призупиняти чи відновлювати ціль',
    goalWaitFailed: 'Не вдалося призупинити чи відновити ціль. Спробуйте ще раз.',
    goalClearFailed: 'Не вдалося прибрати ціль. Спробуйте ще раз.',
    goalClearRefused: 'Зараз не вдалося прибрати ціль: {reason}',
    steerUnavailable: 'Скерування недоступне для цього промпту чи агента',
    steerFailed: 'Не вдалося скерувати цей промпт. Він лишається в черзі; спробуйте ще раз.',
    spacePolicyRefused: 'Не вдалося змінити дозволи: {message}',
    spacePolicyPartlyKept:
      'Не вдалося змінити дозволи: {message}. Деякі сесії не змогли повернутися назад і зберігають нове налаштування.',
    stopTaskFailed: 'Не вдалося зупинити це завдання. Спробуйте ще раз.',
    askTaskEnded: 'Це завдання вже завершилося.',
    taskOutputUnreadable: 'Не вдалося прочитати вивід цього завдання.',
    stopTaskStillRunning: 'Не вдалося зупинити {name}. Воно досі працює.',
    cancelStoppedAgent:
      'Агент не зупинився, тож Moly зупинила його процес. Промпти в черзі чекають, доки ви не надішлете промпт.',
    restartBusy:
      'Дочекайтеся завершення поточного ходу, помічників і фонових завдань, а потім перезапустіть сесію.',
    appFileMissing: 'Moly не вдалося знайти {file} у своєму встановленні. Перевстановіть Moly.',
    trayFailed:
      'Moly не вдалося додати значок до області сповіщень. Запустіть Moly ще раз, щоб повернути вікно.',
    keepAwakeFailed: 'Не вдалося не давати комп’ютеру заснути. Moly спробує ще раз.',
    lidHeldElsewhere:
      'Інша Moly досі тримає кришку для своїх агентів, тому дія кришки лишиться, доки не закінчиться її робота.',
    lidTestOverride:
      'MOLY_TEST_LID має бути JSON із полями powercfg, масивом рядків: спершу програма, потім її аргументи, і backupFile, шляхом до файлу.',
    lidCommandFailed:
      'Moly не вдалося прочитати або змінити дію під час закриття кришки у Windows (powercfg {code}).',
    lidOutputUnreadable: 'Moly не вдалося прочитати дію під час закриття кришки з виводу powercfg.',
    lidBackupUnreadable:
      'Moly не вдалося прочитати збережену дію під час закриття кришки в {path}. Перевірте «Дія під час закриття кришки» в параметрах живлення Windows і видаліть цей файл.',
    lidWatchdogArguments: 'Сторожу кришки потрібні id процесу Moly і файл журналу або --restore.',
    lidWatchdogNotStarted:
      'Moly не вдалося запустити помічника, який поверне дію під час закриття кришки, якщо Moly неочікувано закриється: {reason}',
    macUserNameUnsafe:
      'Moly не може дозволити вимикати сон для імені облікового запису «{user}»: правила sudo в macOS не можуть безпечно його містити.',
    macSleepUnreadable: 'Moly не вдалося зрозуміти з виводу pmset, чи вимкнено сон Mac.',
    macSleepPermissionFailed: 'macOS не змінила дозвіл Moly перемикати сон: {detail}',
    macSleepPermissionUnreadable:
      'Moly не змогла перевірити через sudo, чи має дозвіл керувати режимом сну Mac ({code}).',
    macSleepCommandFailed: 'Moly не вдалося прочитати або перемкнути сон Mac ({command} {code}).',
    macSleepNotSwitchedOn:
      'sudo не дозволив Moly знову ввімкнути сон Mac. Щоб увімкнути його, виконайте в Терміналі «sudo pmset -a disablesleep 0».',
    macSleepWatchdogStopped:
      'Помічник, який знову вмикає сон Mac, якщо Moly неочікувано закриється, не працює. Тоді Moly увімкне сон під час наступного запуску.',
    macSleepPromptOpen:
      'macOS уже запитує ваш пароль для Moly. Спершу дайте відповідь на цей запит.',
    macProcessStartUnreadable:
      'Moly не вдалося дізнатися, коли запустився процес {pid} (ps {code}).',
    notificationFailed:
      'Не вдалося показати сповіщення. Перевірте дозволи на сповіщення для Moly у системних параметрах.',
    notFoundOnPath: '{bin} не знайдено в PATH',
    notFoundInFolders: '{bin} не знайдено. Moly шукала у: {folders}',
    cliLauncherUnsupported:
      '{bin} у {path} — це скрипт-запускач, який Moly не може запустити. Установіть {bin} його власним інсталятором.',
    cliLauncherTargetMissing:
      '{bin} у {path} вказує на файл, якого не існує. Перевстановіть {bin}.',
    cliNeedsNode:
      '{bin} установлено через npm, і йому потрібен node.exe, але його не знайдено в Path.',
    gitBashMissing:
      'Git for Windows не знайдено. Установіть його з https://git-scm.com/download/win і перезапустіть Moly.',
    agentCommandOverride:
      'MOLY_AGENT_COMMAND має бути JSON-масивом рядків: спершу програма, потім її аргументи.',
    start: {
      unsupportedSystem:
        'Moly працює на macOS і Windows. На цій системі вона поки не запускається.',
      gitForWindowsMissing:
        'Moly потрібен Git for Windows, але його не вдалося знайти. Встановіть його з git-scm.com/download/win зі стандартними налаштуваннями й знову запустіть Moly.',
      getGit: 'Відкрити сторінку завантаження',
      quit: 'Вийти'
    },
    strict: {
      notOnWindows:
        'Суворий режим на Windows поки недоступний. Вимкніть його для цього простору, щоб запускати тут сесії.'
    },
    isolation: {
      unprotectedPath:
        'Moly не може закрити агентам доступ до {path}: захистити можна лише повний шлях на локальному диску, наприклад C:\\Users\\…. Тримайте домашню папку й папки Moly на локальному диску.',
      noAppData:
        'Windows не повідомила Moly, де папки AppData, тож збережені облікові дані не захистити. Перезапустіть Moly.'
    },
    keychain: {
      notOwned: 'Сервіс Keychain має починатися з molylab:',
      unsafeName:
        'Сервіс і акаунт Keychain не можуть містити лапок, зворотних скісних рисок, розривів рядка чи нульових символів',
      tooLong: 'Секрет задовгий для команди Keychain macOS',
      notVerified: 'Не вдалося перевірити запис у Keychain',
      timeout: 'Keychain не відповів (можливо, він заблокований?)',
      writeFailed: 'Не вдалося записати в Keychain (код виходу {code})',
      commandFailed: 'Команда Keychain не вдалася (код виходу {code})',
      commandFailedWithDetail: 'Команда Keychain не вдалася (код виходу {code}): {detail}'
    },
    secrets: {
      encryptionUnavailable:
        'Windows зараз не може шифрувати секрети цього користувача, тому Moly не зберегла цей секрет. Нічого не записано.',
      undecryptable:
        'Moly не змогла розшифрувати цей збережений секрет. Його зберіг інший користувач Windows або інший комп’ютер. Введіть його знову.',
      vaultDamaged:
        'Сховище секретів Moly не читається й відкладене поруч як {name}. Введіть збережені ключі знову.',
      notReady: 'Сховище секретів ще не готове.',
      notVerified:
        'Moly не змогла перевірити цей секрет після шифрування, тому не зберегла його. Нічого не записано.',
      decryptionUnavailable:
        'Windows зараз не може розшифрувати секрети цього користувача. Вийдіть із Windows, увійдіть знову й повторіть.'
    },
    worktreeIncludeFailed:
      'Не вдалося скопіювати локальні файли worktree з {path}. Worktree створено.',
    worktreeIncludeLimit:
      'Копіювання локальних файлів worktree зупинилося на ліміті 1 000 файлів або 50 МБ.',
    gitBusy: 'Git у цьому репозиторії зайнятий, спробуйте ще раз',
    gitFailed: 'Операція Git не вдалася',
    morePaths: '{named} і ще {count}',
    gitFetchStopFailed: '{remote} не відповів за {seconds} с, і fetch не вдалося зупинити',
    gitFetchTimeout: '{remote} не відповів за {seconds} с',
    gitFetchFailed:
      'Не вдалося отримати {remote}; гілка починається з локальної копії. Git: {reason}',
    gitNoMergeBase: '{branch} не має спільної історії з гілкою за замовчуванням',
    gitNoCommits: 'У репозиторії ще немає комітів',
    gitNoBranch: 'У репозиторії немає гілки, з якої можна почати',
    gitNoBaseRef: 'Не вдалося знайти гілку за замовчуванням на origin',
    cliTooOld: 'Потрібен {bin} {minimum} або новіший',
    cliVersionFailed: '{bin} --version не вдалося',
    cliRunFailed: 'Не вдалося запустити {bin}',
    cliTimedOut: '{bin} не відповів вчасно',
    signInAddress: 'Неочікувана адреса входу від {bin}: {host}',
    ghLoginUnusable:
      'Moly не може використати вхід {login} із gh на цьому комп’ютері. Додайте акаунт через браузер.',
    signInUnreadable: 'Moly не змогла прочитати дані входу від {bin}. Спробуйте ще раз.',
    signInLaunch: 'Не вдалося запустити {bin}',
    signInInput: 'Не вдалося передати код до {bin}',
    signInBrowser: 'Не вдалося відкрити браузер',
    signInCopy: 'Не вдалося скопіювати код входу',
    signInCodeIncomplete: 'Вставте весь код зі сторінки входу',
    accountLoginEnded: 'Вхід перервався, перш ніж вдалося увійти в акаунт.',
    signInNotReady: 'Сторінка входу ще не готова',
    signInNoCode: 'Для цього входу код не потрібен',
    cliStatusUnreadable: '{bin} вивів статус, який не вдалося прочитати',
    accountNameEmpty: 'Введіть назву акаунта.',
    accountNameUnreadable:
      'Назва акаунта не може містити розривів рядка чи інших керівних символів.',
    accountNameTooLong: 'Назва акаунта може мати щонайбільше {max} символів.',
    accountNameTaken: 'Інший акаунт цього агента вже має таку назву.',
    accountLoginBusy: 'Спершу завершіть поточний вхід',
    accountLoginTimeout: 'Вхід не завершився вчасно. Спробуйте ще раз.',
    accountIdentityUnreadable:
      'Не вдалося прочитати дані цього акаунта. Увійдіть знову в розділі «Акаунти».',
    accountCredentialsRemoveFailed: 'Не вдалося видалити облікові дані цього акаунта з Keychain',
    accountAlreadyAdded: 'Уже додано як {login}',
    accountSigningIn: 'Завершіть вхід у цей акаунт, перш ніж прибирати його',
    accountSignInNotStopped:
      'Вхід у цей акаунт не вдалося зупинити, тож його папка досі використовується',
    accountInUse: 'Акаунт використовує запущена сесія',
    accountRemoved: 'AI-акаунт цієї сесії прибрано. Почніть нову сесію.',
    accountFolderMissing: 'Папки акаунта немає: {path}. Увійдіть знову в розділі «Акаунти».',
    githubSignedOut: 'Акаунт GitHub {login} вийшов. Увійдіть знову в розділі «Акаунти».',
    agentProcessInspectionFailed:
      'Moly не змогла перевірити, чи досі працюють агенти з її останнього запуску, тож не запустилася.',
    processTableUnreadable: 'Moly не змогла отримати від Windows список запущених процесів.',
    agentStopTimeout: 'Процеси агентів не зупинилися після примусового завершення.',
    agentStartTimeout: '{agent} не запустився за {minutes} хв',
    replayEndTimeout: '{agent} не завершив завантаження сесії',
    agentExited: 'Процес агента завершився (код {code})',
    projectFolderMissing: 'Папки проєкту немає: {path}',
    projectFolderUnreadable:
      'Не вдається прочитати папку проєкту: {path}. Виберіть доступну для читання папку або змініть її дозволи.',
    projectFolderUnwritable:
      'Не вдається записати в папку проєкту: {path}. Виберіть доступну для запису папку або змініть її дозволи.',
    taskFolderMissing: 'Папки worktree немає: {path}',
    accountFolderRemoveFailed: 'Акаунт прибрано, але його папку не вдалося видалити: {reason}',
    accountFolderOutsideRoot: 'Відмовлено у видаленні поза папкою акаунтів',
    codexConfigInvalid:
      'Не вдалося скопіювати {path}: недійсний TOML у рядку {line}, стовпці {column}',
    projectGitLeftover:
      '{path} не є робочим репозиторієм Git. Відновіть або приберіть його й спробуйте ще раз.',
    quitting: 'Moly завершує роботу',
    optionRejected:
      'Агент не прийняв {value} для {option}, тож це налаштування відкинуто: {message}',
    unknown: {
      login: 'Невідомий вхід {id}',
      project: 'Невідомий проєкт {id}',
      space: 'Невідомий простір {id}',
      task: 'Невідомий worktree {id}',
      comparison: 'Невідоме порівняння {id}',
      session: 'Невідома сесія {id}',
      prompt: 'Невідомий промпт {id}',
      account: 'Невідомий акаунт {id}',
      orchestrator: 'Немає оркестратора для проєкту {id}',
      goal: 'Невідома ціль {id}',
      orchestratorTask: 'Невідоме завдання оркестратора {id}',
      planTask: 'У плані немає завдання {id}',
      question: 'Невідоме запитання {id}',
      stop: 'Невідома зупинка {id}',
      lesson: 'Невідомий урок {id}'
    },
    orchestrator: {
      alreadyAnswered: 'На це запитання вже відповіли',
      alreadyResolved: 'Цю зупинку вже вирішено',
      alreadyFinished: 'Ціль {id} уже завершено',
      alreadyLeft: 'Ціль {id} уже вийшла з черги',
      notPlanned: 'Ціль {id} не має плану, який можна замінити',
      goalStarted: 'Ціль {id} має завдання, які вже почалися, тож її не можна видалити',
      alreadyDecided: 'Цей урок уже збережено або пропущено',
      notPutAside: '{title} не відкладено, тож його не можна видалити',
      onHold: '{title} на паузі разом із ціллю; спершу зніміть ціль з паузи',
      alreadyHeld: 'Ціль {id} уже на паузі',
      notHeld: 'Ціль {id} не на паузі',
      duplicate: {
        goal: 'Оркестратор уже має ціль {id}',
        orchestratorTask: 'Оркестратор уже має завдання {id}',
        question: 'Оркестратор уже має запитання {id}',
        stop: 'Оркестратор уже має зупинку {id}',
        lesson: 'Оркестратор уже має урок {id}'
      },
      goalPlace: 'Ціль можна перемістити на місце від 1 до {count}',
      notPlanning: 'Ціль {id} зараз не планується',
      notFailed: 'Ціль {id} не чекає на повторне планування',
      noProposal: 'Ціль {id} не має плану, що чекає на схвалення',
      notChecking: '{title} зараз не на перевірці, тож жоден раунд його тестів не може провалитися',
      planNotChecked: 'План цілі {id} зараз не перевіряється',
      noPull: '{title} не має pull request',
      noSent: 'Moly не відкривала pull request #{number} із завданнями, готовими до надсилання',
      notSent: 'Завдання {id} немає в pull request #{number}',
      notReadyToSend: '{title} не чекає в гілці готових до надсилання',
      notStuck: '{title} не застрягло, тож немає чого пробувати ще раз',
      autoTriesUsed: '{title} вичерпало автоматичні спроби, тож чекає на автора',
      noCheckForConflict: 'У {title} немає перевірок, щоб передати його виконавцю конфлікт з main',
      noStopToNote: '{title} не застрягло на записаній зупинці, тож main до нього не прив’язати',
      noChangeNotReady: '{title} не готове, тож не може чекати без змін у коді',
      noChangeNotWaiting: '{title} не чекає на ваше рішення щодо роботи без змін у коді',
      mergeBatch: {
        running: 'Завдання вже перевіряються разом перед злиттям',
        none: 'Зараз жодні завдання не перевіряються разом перед злиттям',
        members:
          'Разом перевіряти можна лише готові завдання та завдання, що знову проганяють тести перед злиттям',
        tooSmall: 'Одне завдання не розділити: лишається те, що провалилося',
        notLanded: 'Не всі завдання, що перевіряються разом, уже в main'
      },
      notMerged: '{title} не злито, тож немає злиття, яке можна скасувати',
      fullRunGoing: 'Повний прогін тестів уже триває',
      noFullRun: 'Повний прогін тестів зараз не триває',
      invalidEvent: 'Moly відхилила зміну оркестратора, яку не змогла б зберегти',
      saveFailed: 'Moly не змогла зберегти оркестратор у {path} ({code}).',
      archiveUnreadable: 'Не вдалося прочитати архів оркестратора {path} ({reason}).',
      archiveLine: 'рядок не є подією',
      recovered:
        'Збережений стан оркестратора не вдалося прочитати ({reason}), тож його переміщено в {path}. Оркестратор почав з чистого аркуша.',
      rejected: {
        notJson: 'файл не є JSON',
        backlog: 'збережений беклог не вдалося перетворити на цілі',
        otherProject: 'файл належить іншому проєкту',
        root: 'файл',
        version: 'файл з іншої версії Moly',
        field: '{field}: не пройдено перевірку — {check}',
        expected: 'очікувалося {expected}',
        oneOf: 'очікувалося одне з: {values}',
        format: 'очікувався коректний {format}',
        unknownKind: 'невідомий {discriminator}, можливо, записаний новішою збіркою',
        noShape: 'не відповідає жодній з дозволених форм',
        range: 'поза допустимим діапазоном',
        rule: 'порушує правило своєї схеми'
      },
      projectId: 'Moly не може вести оркестратор для проєкту {id}',
      olderThanData: 'Ця Moly старіша за ваші дані. Закрийте її й відкрийте встановлену.',
      nothingSetAside: 'У цього оркестратора немає відкладеної дошки для відновлення',
      restoreBusy:
        'На дошці зараз є робота. Відновлення замінило б її, тож краще почніть спочатку.',
      restoreMissing: 'Відкладеної дошки немає в {path}, тож її не можна відновити.',
      restoreUnreadable: 'Відкладену дошку досі не вдається прочитати ({reason}).'
    },
    freezeElsewhere: 'Цей акаунт заморожено в іншому просторі. Спершу розморозьте його.',
    freezeInvalid: 'Виберіть простір і період, які ще не минули.',
    dataNewer: 'Ця Moly старіша за ваші дані. Закрийте її й відкрийте встановлену.',
    stateRestored:
      'Moly не змогла прочитати збережений стан, тож повернулася до резервної копії від {time}. Пізніших змін у ній немає.',
    stateRecovered:
      'Moly не змогла прочитати ні збережений стан, ні його резервні копії, тож почала з чистого аркуша.',
    stateDamagedFile: 'Нечитабельний файл розташований тут: {path}.',
    stateFilesKept:
      'Файли, які Moly більше не може пов’язати із сесією чи простором, збережено, а автоматичне очищення вимкнено.',
    startupFailed: 'Moly не змогла запуститися',
    quitStateNotSaved: 'Moly не змогла зберегти стан своїх сесій під час завершення роботи',
    windowPlaceNotSaved: 'Moly не змогла зберегти розмір і місце свого вікна: {detail}'
  }
}
