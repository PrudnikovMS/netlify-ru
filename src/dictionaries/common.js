const COMMON_DICT = {
  'save': 'Сохранить',
  'save changes': 'Сохранить изменения',
  'cancel': 'Отмена',
  'close': 'Закрыть',
  'ok': 'ОК',
  'confirm': 'Подтвердить',
  'continue': 'Продолжить',
  'apply': 'Применить',
  'reset': 'Сбросить',
  'create': 'Создать',
  'delete': 'Удалить',
  'rename': 'Переименовать',
  'remove': 'Удалить',
  'edit': 'Редактировать',
  'update': 'Обновить',
  'copy': 'Копировать',
  'copied': 'Скопировано',
  'copied!': 'Скопировано!',
  'paste': 'Вставить',
  'find': 'Найти',
  'filter': 'Фильтр',
  'search': 'Поиск',
  'search…': 'Поиск…',
  'search...': 'Поиск…',
  'clear': 'Очистить',
  'clear all': 'Очистить всё',
  'refresh': 'Обновить',
  'reload': 'Перезагрузить',
  'retry': 'Повторить',
  'download': 'Скачать',
  'upload': 'Загрузить',
  'export': 'Экспорт',
  'import': 'Импорт',
  'back': 'Назад',
  'next': 'Далее',
  'previous': 'Назад',
  'done': 'Готово',
  'finish': 'Завершить',
  'skip': 'Пропустить',
  'submit': 'Отправить',
  'add': 'Добавить',
  'new': 'Создать',
  'view': 'Открыть',
  'view all': 'Показать все',
  'show more': 'Показать больше',
  'show less': 'Показать меньше',
  'hide': 'Скрыть',
  'show': 'Показать',
  'enable': 'Включить',
  'disable': 'Отключить',
  'enabled': 'Включено',
  'disabled': 'Отключено',
  'active': 'Активно',
  'inactive': 'Неактивно',
  'pending': 'Ожидание',
  'loading': 'Загрузка…',
  'loading…': 'Загрузка…',
  'loading...': 'Загрузка…',
  'learn more': 'Подробнее',
  'documentation': 'Документация',
  'docs': 'Документация',
  'help': 'Справка',
  'support': 'Поддержка',
  'feedback': 'Обратная связь',
  'status': 'Статус',
  'error': 'Ошибка',
  'warning': 'Предупреждение',
  'info': 'Информация',
  'success': 'Успешно',
  'default': 'По умолчанию',
  'custom': 'Пользовательский',
  'optional': 'Необязательно',
  'required': 'Обязательно',
  'none': 'Нет',
  'all': 'Все',
  'any': 'Любой',
  'other': 'Другое',
  'yes': 'Да',
  'no': 'Нет',
  'on': 'Вкл.',
  'off': 'Выкл.',
  'public': 'Публичный',
  'private': 'Приватный',
  'open': 'Открыт',
  'closed': 'Закрыт',
  'settings': 'Настройки',
  'options': 'Параметры',
  'preferences': 'Настройки',
  'account': 'Аккаунт',
  'accounts': 'Аккаунты',
  'profile': 'Профиль',
  'security': 'Безопасность',
  'notifications': 'Уведомления',
  'appearance': 'Внешний вид',
  'name': 'Название',
  'description': 'Описание',
  'email': 'Электронная почта',
  'password': 'Пароль',
  'path': 'Путь',
  'url': 'URL',
  'key': 'Ключ',
  'value': 'Значение',
  'type': 'Тип',
  'date': 'Дата',
  'time': 'Время',
  'created': 'Создано',
  'updated': 'Обновлено',
  'last updated': 'Последнее обновление',
  'repository': 'Репозиторий',
  'repositories': 'Репозитории',
  'branch': 'Ветка',
  'branches': 'Ветки',
  'commit': 'Коммит',
  'commits': 'Коммиты',
  'tag': 'Тег',
  'tags': 'Теги',
  'file': 'Файл',
  'files': 'Файлы',
  'directory': 'Каталог'
};

const COMMON_REGEX_RULES = [
  {
    pattern: /^(?:just\s+now|now|a\s+few\s+seconds\s+ago|less\s+than\s+a\s+minute\s+ago|a\s+minute\s+ago|an\s+hour\s+ago|a\s+day\s+ago|a\s+week\s+ago|a\s+month\s+ago|a\s+year\s+ago|yesterday|today|never|\d+\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\s+ago)$/i,
    replace: (m) => translateRelativeTime(m[0])
  },
  {
    pattern: /^Updated\s+(.+)$/i,
    replace: (m) => `Обновлено ${translateRelativeTime(m[1])}`
  },
  {
    pattern: /^Created\s+(.+)$/i,
    replace: (m) => `Создано ${translateRelativeTime(m[1])}`
  },
  {
    pattern: /^Last\s+updated\s+(.+)$/i,
    replace: (m) => `Последнее обновление: ${translateRelativeTime(m[1])}`
  },
  {
    pattern: /^(\d+)\s+commits?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'коммит', 'коммита', 'коммитов')}`;
    }
  },
  {
    pattern: /^(\d+)\s+branches?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'ветка', 'ветки', 'веток')}`;
    }
  },
  {
    pattern: /^(\d+)\s+tags?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'тег', 'тега', 'тегов')}`;
    }
  },
  {
    pattern: /^(\d+)\s+files?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'файл', 'файла', 'файлов')}`;
    }
  },
  {
    pattern: /^(\d+)\s+errors?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'ошибка', 'ошибки', 'ошибок')}`;
    }
  },
  {
    pattern: /^(\d+)\s+warnings?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'предупреждение', 'предупреждения', 'предупреждений')}`;
    }
  }
];
