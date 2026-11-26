// ==UserScript==
// @name         Netlify RU — Русификатор app.netlify.com
// @namespace    https://github.com/PrudnikovMS/netlify-ru
// @version      1.0.0
// @description  Полная русская локализация панели управления app.netlify.com с мгновенным переключателем EN | RU (MIT License, by prud)
// @author       prud (PrudnikovMS)
// @license      MIT
// @match        https://app.netlify.com/*
// @homepageURL  https://github.com/PrudnikovMS/netlify-ru
// @supportURL   https://github.com/PrudnikovMS/netlify-ru/issues
// @downloadURL  https://raw.githubusercontent.com/PrudnikovMS/netlify-ru/main/dist/userscript/netlify-ru.user.js
// @updateURL    https://raw.githubusercontent.com/PrudnikovMS/netlify-ru/main/dist/userscript/netlify-ru.user.js
// @grant        none
// @run-at       document-idle
// ==/UserScript==

// Netlify RU — app.netlify.com Russian Localization v1.0.0 (MIT License, by prud / PrudnikovMS)
(() => {
  'use strict';

  // --- core/translator.js ---
function normalizeKey(str) {
  if (!str) return '';
  return String(str)
    .replace(/&([^&])/g, '$1')
    .replace(/[\s\u00a0\u2007\u202f\r\n\t]+/g, ' ')
    .trim()
    .toLowerCase();
}

function pluralize(count, one, two, five) {
  const n = Math.abs(count) % 100;
  const n1 = n % 10;
  if (n > 10 && n < 20) return five;
  if (n1 > 1 && n1 < 5) return two;
  if (n1 === 1) return one;
  return five;
}

function translateRelativeTime(str) {
  if (!str) return str;
  let res = String(str).trim();
  if (/^(?:just\s+)?now$/i.test(res)) return 'только что';
  if (/^a few seconds ago$/i.test(res)) return 'несколько секунд назад';
  if (/^less than a minute ago$/i.test(res)) return 'меньше минуты назад';
  if (/^a minute ago$/i.test(res)) return 'минуту назад';
  if (/^an hour ago$/i.test(res)) return 'час назад';
  if (/^a day ago$/i.test(res)) return 'день назад';
  if (/^a week ago$/i.test(res)) return 'неделю назад';
  if (/^a month ago$/i.test(res)) return 'месяц назад';
  if (/^a year ago$/i.test(res)) return 'год назад';
  if (/^yesterday$/i.test(res)) return 'вчера';
  if (/^today$/i.test(res)) return 'сегодня';
  if (/^never$/i.test(res)) return 'никогда';

  res = res.replace(/^(\d+)\s+seconds?\s+ago$/i, (_, p1) => {
    const n = parseInt(p1, 10);
    return `${n} ${pluralize(n, 'секунду', 'секунды', 'секунд')} назад`;
  });
  res = res.replace(/^(\d+)\s+minutes?\s+ago$/i, (_, p1) => {
    const n = parseInt(p1, 10);
    return `${n} ${pluralize(n, 'минуту', 'минуты', 'минут')} назад`;
  });
  res = res.replace(/^(\d+)\s+hours?\s+ago$/i, (_, p1) => {
    const n = parseInt(p1, 10);
    return `${n} ${pluralize(n, 'час', 'часа', 'часов')} назад`;
  });
  res = res.replace(/^(\d+)\s+days?\s+ago$/i, (_, p1) => {
    const n = parseInt(p1, 10);
    return `${n} ${pluralize(n, 'день', 'дня', 'дней')} назад`;
  });
  res = res.replace(/^(\d+)\s+weeks?\s+ago$/i, (_, p1) => {
    const n = parseInt(p1, 10);
    return `${n} ${pluralize(n, 'неделю', 'недели', 'недель')} назад`;
  });
  res = res.replace(/^(\d+)\s+months?\s+ago$/i, (_, p1) => {
    const n = parseInt(p1, 10);
    return `${n} ${pluralize(n, 'месяц', 'месяца', 'месяцев')} назад`;
  });
  res = res.replace(/^(\d+)\s+years?\s+ago$/i, (_, p1) => {
    const n = parseInt(p1, 10);
    return `${n} ${pluralize(n, 'год', 'года', 'лет')} назад`;
  });
  return res;
}

function createTranslator(exactDict, regexRules) {
  function translateString(raw) {
    if (!raw || typeof raw !== 'string') return raw;
    const key = normalizeKey(raw);
    if (!key) return raw;

    if (Object.prototype.hasOwnProperty.call(exactDict, key)) {
      const lead = raw.match(/^\s*/)[0];
      const trail = raw.match(/\s*$/)[0];
      return lead + exactDict[key] + trail;
    }

    const clean = raw.replace(/&([^&])/g, '$1').trim();
    for (const rule of regexRules) {
      const m = clean.match(rule.pattern);
      if (m) {
        const out = rule.replace(m);
        if (out && out !== clean) {
          const lead = raw.match(/^\s*/)[0];
          const trail = raw.match(/\s*$/)[0];
          return lead + out + trail;
        }
      }
    }
    return raw;
  }

  function translatePlaceholder(raw) {
    return translateString(raw);
  }

  return { translateString, translatePlaceholder };
}

  // --- core/dom-engine.js ---
function createDomEngine(config) {
  const {
    translateString,
    translatePlaceholder,
    excludedSelector,
    switcherId,
    isEnglishMode,
    getRootElement,
    handleAccessText = false,
    translatedAttrs = ['placeholder', 'title', 'aria-label']
  } = config;

  const originalTextMap = new WeakMap();
  const originalAttrMap = new WeakMap();
  const accessTextOriginalMap = new WeakMap();

  let isApplying = false;
  let scheduledRaf = 0;

  function isExcludedElement(el) {
    if (!el || el.nodeType !== 1) return false;
    try {
      return typeof el.closest === 'function' && !!el.closest(excludedSelector);
    } catch (e) {
      return false;
    }
  }

  function isAccessTextSpan(el) {
    if (!handleAccessText || !el || el.nodeType !== 1 || el.tagName !== 'SPAN') return false;
    let hasSrOnly = false;
    let hasHidden = false;
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
      if (c.classList && c.classList.contains('sr-only')) hasSrOnly = true;
      else if (c.getAttribute('aria-hidden') === 'true') hasHidden = true;
    }
    return hasSrOnly && hasHidden;
  }

  function applyAccessTextElement(el, toEnglish) {
    if (isExcludedElement(el)) return;
    let srNode = null;
    const hiddenNodes = [];
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
      if (c.classList && c.classList.contains('sr-only')) {
        if (c.firstChild && c.firstChild.nodeType === 3) srNode = c.firstChild;
      } else if (c.getAttribute('aria-hidden') === 'true') {
        if (c.firstChild && c.firstChild.nodeType === 3) hiddenNodes.push(c.firstChild);
      }
    }
    if (!srNode || hiddenNodes.length === 0) return;

    let rec = accessTextOriginalMap.get(el);
    if (!rec || (srNode.nodeValue !== rec.lastRu && srNode.nodeValue !== rec.origSr)) {
      rec = {
        origSr: srNode.nodeValue,
        origHidden: hiddenNodes.map((n) => ({ node: n, orig: n.nodeValue })),
        lastRu: null
      };
      accessTextOriginalMap.set(el, rec);
    }

    if (toEnglish) {
      if (srNode.nodeValue !== rec.origSr) srNode.nodeValue = rec.origSr;
      for (const h of rec.origHidden) {
        if (h.node.nodeValue !== h.orig) h.node.nodeValue = h.orig;
      }
      return;
    }

    const translated = translateString(rec.origSr);
    if (translated !== rec.origSr) {
      rec.lastRu = translated;
      if (srNode.nodeValue !== translated) srNode.nodeValue = translated;
      if (hiddenNodes[0].nodeValue !== translated) hiddenNodes[0].nodeValue = translated;
      for (let i = 1; i < hiddenNodes.length; i++) {
        if (hiddenNodes[i].nodeValue !== '') hiddenNodes[i].nodeValue = '';
      }
    }
  }

  function applyTextNode(node, toEnglish) {
    const parent = node.parentElement;
    if (!parent || isExcludedElement(parent)) return;
    if (handleAccessText && parent.closest && parent.closest('[data-nl-ru-access]')) return;

    let rec = originalTextMap.get(node);
    const cur = node.nodeValue;
    if (!rec) {
      rec = { orig: cur, lastRu: null };
      originalTextMap.set(node, rec);
    } else if (cur !== rec.orig && cur !== rec.lastRu) {
      rec.orig = cur;
      rec.lastRu = null;
    }

    if (toEnglish) {
      if (node.nodeValue !== rec.orig) node.nodeValue = rec.orig;
      return;
    }

    const translated = translateString(rec.orig);
    if (translated !== rec.orig) {
      rec.lastRu = translated;
      if (node.nodeValue !== translated) node.nodeValue = translated;
    }
  }

  function applyElementAttrs(el, toEnglish) {
    if (!el || el.nodeType !== 1) return;
    if (switcherId && (el.id === switcherId || (el.closest && el.closest('#' + switcherId)))) return;

    const tag = el.tagName;
    const isField = tag === 'INPUT' || tag === 'TEXTAREA';
    if (!isField && isExcludedElement(el)) return;

    let attrMap = originalAttrMap.get(el);
    if (!attrMap) {
      attrMap = {};
      originalAttrMap.set(el, attrMap);
    }

    for (const attr of translatedAttrs) {
      if (!el.hasAttribute(attr)) continue;
      const cur = el.getAttribute(attr);
      let rec = attrMap[attr];
      if (!rec) {
        rec = { orig: cur, lastRu: null };
        attrMap[attr] = rec;
      } else if (cur !== rec.orig && cur !== rec.lastRu) {
        rec.orig = cur;
        rec.lastRu = null;
      }

      if (toEnglish) {
        if (cur !== rec.orig) el.setAttribute(attr, rec.orig);
      } else {
        const next = attr === 'placeholder' ? translatePlaceholder(rec.orig) : translateString(rec.orig);
        if (next !== rec.orig) {
          rec.lastRu = next;
          if (cur !== next) el.setAttribute(attr, next);
        }
      }
    }
  }

  function processSubtree(root, toEnglish) {
    if (!root) return;
    if (root.nodeType === 3) {
      applyTextNode(root, toEnglish);
      return;
    }
    if (root.nodeType !== 1) return;
    if (switcherId && root.id === switcherId) return;

    const accessSpans = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === 1 && switcherId && node.id === switcherId) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    let cur = root;
    while (cur) {
      if (cur.nodeType === 1) {
        applyElementAttrs(cur, toEnglish);
        if (isAccessTextSpan(cur)) {
          cur.setAttribute('data-nl-ru-access', '1');
          accessSpans.push(cur);
        }
      } else if (cur.nodeType === 3) {
        applyTextNode(cur, toEnglish);
      }
      cur = walker.nextNode();
    }

    for (const sp of accessSpans) {
      applyAccessTextElement(sp, toEnglish);
    }
  }

  function applyAll() {
    if (!document.body || isApplying) return;
    isApplying = true;
    try {
      const toEnglish = isEnglishMode();
      const root = (typeof getRootElement === 'function' ? getRootElement() : null) || document.body;
      processSubtree(root, toEnglish);
    } finally {
      isApplying = false;
    }
  }

  function scheduleApply() {
    if (scheduledRaf) return;
    scheduledRaf = requestAnimationFrame(() => {
      scheduledRaf = 0;
      applyAll();
    });
  }

  function startObserver(observerFlagKey) {
    if (!document.body || window[observerFlagKey]) return;
    const observer = new MutationObserver((mutations) => {
      if (isApplying) return;
      for (const m of mutations) {
        if (
          switcherId &&
          m.target &&
          (m.target.id === switcherId || (m.target.closest && m.target.closest('#' + switcherId)))
        ) {
          continue;
        }
        scheduleApply();
        break;
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: translatedAttrs
    });
    window[observerFlagKey] = observer;
  }

  return { applyAll, scheduleApply, startObserver };
}

  // --- dictionaries/common.js ---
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

  // --- dictionaries/web.js ---
const WEB_DICT = Object.assign({}, COMMON_DICT, {
  // 1. Global header & team sidebar
  'team overview': 'Обзор команды',
  'overview': 'Обзор',
  'projects': 'Проекты',
  'sites': 'Сайты',
  'builds': 'Сборки',
  'extensions': 'Расширения',
  'domains': 'Домены',
  'members': 'Участники',
  'team settings': 'Настройки команды',
  'billing': 'Оплата и тарифы',
  'audit log': 'Журнал аудита',
  'visual editor': 'Визуальный редактор',
  'agent runners': 'Агенты (Agent Runners)',
  'ai gateway': 'AI-шлюз (AI Gateway)',
  'add new project': 'Добавить новый проект',
  'add new site': 'Добавить новый сайт',
  'import an existing project': 'Импортировать существующий проект',
  'start from a template': 'Начать с шаблона',
  'deploy manually': 'Развернуть вручную',
  'log in': 'Войти',
  'sign in': 'Войти',
  'sign up': 'Регистрация',
  'log out': 'Выйти',
  'sign out': 'Выйти',
  'user settings': 'Настройки пользователя',
  'switch team': 'Переключить команду',
  'create new team': 'Создать команду',
  'search netlify': 'Поиск в Netlify',
  'search projects': 'Поиск проектов',
  'search sites': 'Поиск сайтов',
  'what\'s new': 'Что нового',
  'changelog': 'Список изменений',
  'community': 'Сообщество',
  'pricing': 'Тарифы',
  'upgrade': 'Улучшить тариф',
  'upgrade plan': 'Улучшить тариф',
  'contact sales': 'Связаться с отделом продаж',
  'get started': 'Начать работу',
  'system status': 'Состояние сервисов',

  // 2. Project / Site sidebar
  'project overview': 'Обзор проекта',
  'site overview': 'Обзор сайта',
  'deploys': 'Деплои',
  'logs': 'Логи',
  'metrics': 'Метрики',
  'analytics': 'Аналитика',
  'domain management': 'Управление доменами',
  'forms': 'Формы',
  'identity': 'Идентификация (Identity)',
  'blobs': 'Хранилище Blobs',
  'database': 'База данных',
  'functions': 'Функции',
  'edge functions': 'Edge-функции',
  'background functions': 'Фоновые функции',
  'scheduled functions': 'Запланированные функции',
  'image cdn': 'CDN изображений',
  'server': 'Сервер',
  'integrations': 'Интеграции',
  'plugins': 'Плагины',
  'project configuration': 'Конфигурация проекта',
  'site configuration': 'Конфигурация сайта',
  'general': 'Основные',
  'build & deploy': 'Сборка и деплой',
  'environment variables': 'Переменные окружения',
  'access & security': 'Доступ и безопасность',
  'post processing': 'Постобработка',
  'emails': 'Письма',
  'danger zone': 'Опасная зона',
  'split testing': 'Сплит-тестирование',
  'large media': 'Крупные медиафайлы',
  'asset optimization': 'Оптимизация ресурсов',
  'prerendering': 'Предварительный рендеринг',
  'snippet injection': 'Вставка фрагментов кода',

  // 3. Overview & Usage cards
  'production deploys': 'Продакшн-деплои',
  'latest deploy': 'Последний деплой',
  'published deploy': 'Опубликованный деплой',
  'current deploy': 'Текущий деплой',
  'production': 'Продакшн',
  'deploy previews': 'Предпросмотры деплоев',
  'branch deploys': 'Деплои веток',
  'preview': 'Предпросмотр',
  'open production deploy': 'Открыть продакшн-деплой',
  'open site': 'Открыть сайт',
  'visit site': 'Перейти на сайт',
  'view site': 'Открыть сайт',
  'site details': 'Сведения о сайте',
  'project details': 'Сведения о проекте',
  'site information': 'Информация о сайте',
  'project information': 'Информация о проекте',
  'site name': 'Название сайта',
  'project name': 'Название проекта',
  'site id': 'ID сайта',
  'project id': 'ID проекта',
  'owner': 'Владелец',
  'team': 'Команда',
  'last published': 'Последняя публикация',
  'connected to git': 'Подключено к Git',
  'link to git': 'Привязать к Git',
  'change site name': 'Изменить название сайта',
  'change project name': 'Изменить название проекта',
  'delete this site': 'Удалить этот сайт',
  'delete this project': 'Удалить этот проект',
  'delete site': 'Удалить сайт',
  'delete project': 'Удалить проект',
  'quick links': 'Быстрые ссылки',
  'recent deploys': 'Недавние деплои',
  'usage': 'Использование ресурсов',
  'bandwidth': 'Трафик',
  'build minutes': 'Минуты сборки',
  'concurrent builds': 'Параллельные сборки',
  'function invocations': 'Вызовы функций',
  'edge function invocations': 'Вызовы Edge-функций',
  'form submissions': 'Отправки форм',
  'web requests': 'Веб-запросы',
  'credits': 'Кредиты',
  'monthly usage': 'Использование за месяц',
  'view usage': 'Посмотреть использование',

  // 4. Deploys & Build Logs UI
  'trigger deploy': 'Запустить деплой',
  'deploy site': 'Развернуть сайт',
  'deploy project': 'Развернуть проект',
  'clear cache and deploy site': 'Очистить кэш и развернуть сайт',
  'clear cache and deploy project': 'Очистить кэш и развернуть проект',
  'clear cache and retry deploy': 'Очистить кэш и повторить деплой',
  'retry deploy': 'Повторить деплой',
  'retry with latest branch commit': 'Повторить с последним коммитом ветки',
  'cancel deploy': 'Отменить деплой',
  'lock to stop auto publishing': 'Заблокировать автопубликацию',
  'unlock to start auto publishing': 'Разблокировать автопубликацию',
  'auto publishing is on': 'Автопубликация включена',
  'auto publishing is off': 'Автопубликация отключена',
  'published': 'Опубликован',
  'publishing': 'Публикация',
  'building': 'Сборка',
  'enqueued': 'В очереди',
  'queued': 'В очереди',
  'starting up': 'Запуск',
  'initializing': 'Инициализация',
  'uploading': 'Загрузка',
  'processing': 'Обработка',
  'failed': 'Ошибка',
  'canceled': 'Отменён',
  'cancelled': 'Отменён',
  'skipped': 'Пропущен',
  'ready': 'Готово',
  'live': 'В работе',
  'locked': 'Заблокирован',
  'rollback': 'Откатить',
  'publish deploy': 'Опубликовать деплой',
  'preview deploy': 'Предпросмотр деплоя',
  'deploy summary': 'Сводка деплоя',
  'deploy log': 'Журнал деплоя',
  'build log': 'Журнал сборки',
  'download deploy': 'Скачать деплой',
  'browse deploy files': 'Просмотр файлов деплоя',
  'copy deploy log': 'Копировать журнал деплоя',
  'go to latest deploy': 'Перейти к последнему деплою',
  'deploy settings': 'Настройки деплоя',
  'deploy notifications': 'Уведомления о деплоях',
  'deploy hooks': 'Хуки деплоя',
  'deploy contexts': 'Контексты деплоя',
  'stop builds': 'Остановить сборки',
  'start builds': 'Запустить сборки',
  'build status': 'Статус сборки',
  'build time': 'Время сборки',
  'deploy time': 'Время деплоя',
  'no deploys yet': 'Деплоев пока нет',
  'all deploys': 'Все деплои',
  'filter deploys': 'Фильтр деплоев',
  'context': 'Контекст',
  'duration': 'Длительность',
  'triggered by': 'Запущено',
  'manual deploy': 'Ручной деплой',
  'drag and drop your site output folder here': 'Перетащите папку со сборкой сайта сюда',
  'browse to upload': 'Выбрать для загрузки',
  'deploy file browser': 'Проводник файлов деплоя',

  // 5. Build & Deploy configuration
  'continuous deployment': 'Непрерывный деплой',
  'build settings': 'Настройки сборки',
  'manage repository': 'Управление репозиторием',
  'link to a different repository': 'Привязать другой репозиторий',
  'unlink repository': 'Отвязать репозиторий',
  'configure': 'Настроить',
  'edit settings': 'Изменить настройки',
  'runtime': 'Среда выполнения',
  'base directory': 'Базовый каталог',
  'package directory': 'Каталог пакета',
  'build command': 'Команда сборки',
  'publish directory': 'Каталог публикации',
  'functions directory': 'Каталог функций',
  'active builds': 'Активные сборки',
  'stopped builds': 'Остановленные сборки',
  'branches and deploy contexts': 'Ветки и контексты деплоя',
  'production branch': 'Продакшн-ветка',
  'let me add individual branches': 'Указать отдельные ветки вручную',
  'automatically build deploy previews': 'Автоматически собирать предпросмотры деплоев',
  'don\'t deploy pull requests': 'Не разворачивать Pull Request\'ы',
  'collaboration tools': 'Инструменты совместной работы',
  'netlify drawer': 'Панель Netlify Drawer',
  'add notification': 'Добавить уведомление',
  'outgoing webhook': 'Исходящий вебхук',
  'email notification': 'Email-уведомление',
  'slack integration': 'Интеграция со Slack',
  'github commit statuses': 'Статусы коммитов GitHub',
  'github pull request comments': 'Комментарии в Pull Request GitHub',
  'build hooks': 'Хуки сборки (Build hooks)',
  'add build hook': 'Добавить хук сборки',
  'build hook name': 'Название хука сборки',
  'branch to build': 'Ветка для сборки',
  'dependency management': 'Управление зависимостями',
  'build image selection': 'Выбор образа сборки',
  'node.js version': 'Версия Node.js',
  'form detection': 'Распознавание форм',
  'enable form detection': 'Включить распознавание форм',
  'disable form detection': 'Отключить распознавание форм',

  // 6. Environment variables
  'add a variable': 'Добавить переменную',
  'add a single variable': 'Добавить одну переменную',
  'import from a .env file': 'Импортировать из .env файла',
  'new environment variable': 'Новая переменная окружения',
  'values': 'Значения',
  'scopes': 'Области применения',
  'all scopes': 'Все области',
  'specific scopes': 'Выбранные области',
  'same value for all deploy contexts': 'Одинаковое значение для всех контекстов деплоя',
  'different value for each deploy context': 'Разные значения для каждого контекста деплоя',
  'local development': 'Локальная разработка',
  'contains secret values': 'Содержит секретные значения',
  'secret': 'Секрет',
  'reveal value': 'Показать значение',
  'hide value': 'Скрыть значение',
  'edit variable': 'Редактировать переменную',
  'delete variable': 'Удалить переменную',
  'create variable': 'Создать переменную',
  'search environment variables': 'Поиск переменных окружения',
  'filter by scope': 'Фильтр по области',
  'filter by context': 'Фильтр по контексту',
  'shared environment variables': 'Общие переменные окружения',
  'team environment variables': 'Переменные окружения команды',
  'no environment variables': 'Переменных окружения нет',

  // 7. Domains, DNS, SSL/TLS
  'production domains': 'Продакшн-домены',
  'domain aliases': 'Псевдонимы доменов',
  'add a domain': 'Добавить домен',
  'add domain': 'Добавить домен',
  'add domain alias': 'Добавить псевдоним домена',
  'add custom domain': 'Добавить свой домен',
  'buy a new domain': 'Купить новый домен',
  'register a new domain': 'Зарегистрировать новый домен',
  'check availability': 'Проверить доступность',
  'verify': 'Проверить',
  'set as primary domain': 'Сделать основным доменом',
  'primary domain': 'Основной домен',
  'netlify subdomain': 'Поддомен Netlify',
  'awaiting external dns': 'Ожидание внешнего DNS',
  'netlify dns': 'Netlify DNS',
  'set up netlify dns': 'Настроить Netlify DNS',
  'go to dns panel': 'Перейти в панель DNS',
  'dns records': 'DNS-записи',
  'add new record': 'Добавить запись',
  'record type': 'Тип записи',
  'ttl': 'TTL',
  'priority': 'Приоритет',
  'weight': 'Вес',
  'port': 'Порт',
  'name servers': 'DNS-серверы имён',
  'dns zones': 'DNS-зоны',
  'add or register domain': 'Добавить или зарегистрировать домен',
  'https': 'HTTPS',
  'ssl/tls certificate': 'Сертификат SSL/TLS',
  'verify dns configuration': 'Проверить конфигурацию DNS',
  'renew certificate': 'Продлить сертификат',
  'provide your own certificate': 'Загрузить собственный сертификат',
  'force https': 'Принудительный HTTPS',
  'automatic tls certificates': 'Автоматические TLS-сертификаты',
  'certificate': 'Сертификат',
  'domains covered': 'Охваченные домены',
  'expires': 'Истекает',
  'auto-renews': 'Автопродление',
  'remove domain': 'Удалить домен',
  'delete dns zone': 'Удалить DNS-зону',

  // 8. Logs, Metrics, Forms, Identity, Blobs, Database, AI, Extensions
  'function logs': 'Логи функций',
  'edge function logs': 'Логи Edge-функций',
  'deploy logs': 'Логи деплоя',
  'traffic logs': 'Логи трафика',
  'log drains': 'Потоки логов (Log drains)',
  'add log drain': 'Добавить поток логов',
  'real-time': 'В реальном времени',
  'last hour': 'За последний час',
  'last 24 hours': 'За 24 часа',
  'last 7 days': 'За 7 дней',
  'last 30 days': 'За 30 дней',
  'filter logs': 'Фильтр логов',
  'clear filters': 'Сбросить фильтры',
  'level': 'Уровень',
  'all levels': 'Все уровни',
  'warn': 'Предупреждение',
  'debug': 'Отладка',
  'invocations': 'Вызовы',
  'average duration': 'Средняя длительность',
  'endpoint': 'Конечная точка',
  'region': 'Регион',
  'memory': 'Память',
  'timeout': 'Таймаут',
  'active forms': 'Активные формы',
  'verified submissions': 'Проверенные отправки',
  'spam submissions': 'Спам-отправки',
  'mark as spam': 'Отметить как спам',
  'mark as not spam': 'Отметить как не спам',
  'export as csv': 'Экспортировать в CSV',
  'form notifications': 'Уведомления о формах',
  'delete submission': 'Удалить отправку',
  'no submissions yet': 'Отправок пока нет',
  'enable identity': 'Включить Identity',
  'invite users': 'Пригласить пользователей',
  'registration': 'Регистрация',
  'invite only': 'Только по приглашениям',
  'external providers': 'Внешние провайдеры',
  'stores': 'Хранилища',
  'keys': 'Ключи',
  'size': 'Размер',
  'migrations': 'Миграции',
  'tables': 'Таблицы',
  'requests': 'Запросы',
  'pageviews': 'Просмотры страниц',
  'unique visitors': 'Уникальные посетители',
  'top pages': 'Популярные страницы',
  'top sources': 'Основные источники',
  'top not found': 'Частые ошибки 404',
  'cache hit rate': 'Процент попаданий в кэш',
  'cache status': 'Статус кэша',
  'purge cache': 'Сбросить кэш',
  'new task': 'Новая задача',
  'run agent': 'Запустить агента',
  'prompt': 'Промпт',
  'model': 'Модель',
  'installed extensions': 'Установленные расширения',
  'browse extensions': 'Обзор расширений',
  'install': 'Установить',
  'uninstall': 'Удалить',
  'configure extension': 'Настроить расширение',
  'manage': 'Управление',

  // 9. Access & Security, Team, Members, Billing, User Settings
  'visitor access': 'Доступ для посетителей',
  'password protection': 'Защита паролем',
  'site protection': 'Защита сайта',
  'project protection': 'Защита проекта',
  'set password': 'Установить пароль',
  'remove password': 'Удалить пароль',
  'oauth': 'OAuth',
  'oauth applications': 'OAuth-приложения',
  'saml sso': 'SAML SSO',
  'single sign-on': 'Единый вход (SSO)',
  'firewall': 'Межсетевой экран',
  'traffic rules': 'Правила трафика',
  'rate limiting': 'Ограничение частоты запросов',
  'secrets scanning': 'Сканирование секретов',
  'headers': 'Заголовки',
  'redirects': 'Перенаправления',
  'team members': 'Участники команды',
  'invite members': 'Пригласить участников',
  'invite a member': 'Пригласить участника',
  'pending invitations': 'Ожидающие приглашения',
  'role': 'Роль',
  'developer': 'Разработчик',
  'billing admin': 'Администратор биллинга',
  'reviewer': 'Ревьюер',
  'collaborator': 'Участник',
  'remove member': 'Удалить участника',
  'change role': 'Изменить роль',
  'team details': 'Сведения о команде',
  'team name': 'Название команды',
  'team slug': 'Идентификатор (slug) команды',
  'team id': 'ID команды',
  'transfer site': 'Передать сайт',
  'transfer project': 'Передать проект',
  'delete team': 'Удалить команду',
  'current plan': 'Текущий тариф',
  'plan details': 'Детали тарифа',
  'usage & billing': 'Использование и оплата',
  'billing details': 'Платёжные реквизиты',
  'payment method': 'Способ оплаты',
  'add payment method': 'Добавить способ оплаты',
  'invoices': 'Счета',
  'billing history': 'История платежей',
  'download invoice': 'Скачать счёт',
  'subscription': 'Подписка',
  'change plan': 'Изменить тариф',
  'cancel plan': 'Отменить тариф',
  'free': 'Бесплатный',
  'starter': 'Стартовый',
  'pro': 'Pro',
  'enterprise': 'Корпоративный',
  'applications': 'Приложения',
  'personal access tokens': 'Персональные токены доступа',
  'new access token': 'Новый токен доступа',
  'authorized applications': 'Авторизованные приложения',
  'connected accounts': 'Подключённые аккаунты',
  'theme': 'Тема оформления',
  'light': 'Светлая',
  'dark': 'Тёмная',
  'system': 'Системная',
  'two-factor authentication': 'Двухфакторная аутентификация',
  'enable two-factor authentication': 'Включить двухфакторную аутентификацию',
  'passkeys': 'Ключи доступа (Passkeys)',
  'change password': 'Изменить пароль',
  'delete account': 'Удалить аккаунт',
  'export audit log': 'Экспортировать журнал аудита',
  'action': 'Действие',
  'actor': 'Инициатор',
  'timestamp': 'Время'
});

const WEB_REGEX_RULES = COMMON_REGEX_RULES.concat([
  {
    pattern: /^Published\s+(.+)$/i,
    replace: (m) => `Опубликовано ${translateRelativeTime(m[1])}`
  },
  {
    pattern: /^Deployed\s+in\s+(.+)$/i,
    replace: (m) => `Развёрнуто за ${m[1]}`
  },
  {
    pattern: /^Deployed\s+(.+)$/i,
    replace: (m) => `Развёрнуто ${translateRelativeTime(m[1])}`
  },
  {
    pattern: /^Last\s+published\s+(.+)$/i,
    replace: (m) => `Последняя публикация: ${translateRelativeTime(m[1])}`
  },
  {
    pattern: /^Last\s+deployed\s+(.+)$/i,
    replace: (m) => `Последний деплой: ${translateRelativeTime(m[1])}`
  },
  {
    pattern: /^Built\s+in\s+(.+)$/i,
    replace: (m) => `Собрано за ${m[1]}`
  },
  {
    pattern: /^(\d+)\s+deploys?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'деплой', 'деплоя', 'деплоев')}`;
    }
  },
  {
    pattern: /^(\d+)\s+projects?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'проект', 'проекта', 'проектов')}`;
    }
  },
  {
    pattern: /^(\d+)\s+sites?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'сайт', 'сайта', 'сайтов')}`;
    }
  },
  {
    pattern: /^(\d+)\s+domains?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'домен', 'домена', 'доменов')}`;
    }
  },
  {
    pattern: /^(\d+)\s+members?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'участник', 'участника', 'участников')}`;
    }
  },
  {
    pattern: /^(\d+)\s+functions?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'функция', 'функции', 'функций')}`;
    }
  },
  {
    pattern: /^(\d+)\s+forms?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'форма', 'формы', 'форм')}`;
    }
  },
  {
    pattern: /^(\d+)\s+submissions?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'отправка', 'отправки', 'отправок')}`;
    }
  },
  {
    pattern: /^(\d+)\s+environment\s+variables?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'переменная окружения', 'переменные окружения', 'переменных окружения')}`;
    }
  },
  {
    pattern: /^(\d+)\s+variables?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'переменная', 'переменные', 'переменных')}`;
    }
  },
  {
    pattern: /^(\d+)\s+extensions?$/i,
    replace: (m) => {
      const n = parseInt(m[1], 10);
      return `${n} ${pluralize(n, 'расширение', 'расширения', 'расширений')}`;
    }
  },
  {
    pattern: /^Showing\s+(\d+)\s+of\s+(\d+)$/i,
    replace: (m) => `Показано ${m[1]} из ${m[2]}`
  },
  {
    pattern: /^Page\s+(\d+)\s+of\s+(\d+)$/i,
    replace: (m) => `Страница ${m[1]} из ${m[2]}`
  },
  {
    pattern: /^Deploy\s+Preview\s+#(\d+)$/i,
    replace: (m) => `Предпросмотр деплоя #${m[1]}`
  },
  {
    pattern: /^Production:\s*(.+)$/i,
    replace: (m) => `Продакшн: ${m[1]}`
  },
  {
    pattern: /^Branch\s+deploy:\s*(.+)$/i,
    replace: (m) => `Деплой ветки: ${m[1]}`
  }
]);

  // --- web/entry.js ---
const STORAGE_KEY = 'nl_ru_web_lang';

function getLang() {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    return v === 'en' ? 'en' : 'ru';
  } catch (e) {
    return 'ru';
  }
}

function setLang(lang) {
  const next = lang === 'en' ? 'en' : 'ru';
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, next);
    }
  } catch (e) {}
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ [STORAGE_KEY]: next });
    }
  } catch (e) {}
  return next;
}

function isEnglishMode() {
  return getLang() === 'en';
}

const { translateString, translatePlaceholder } = createTranslator(WEB_DICT, WEB_REGEX_RULES);

const WEB_EXCLUDED = [
  'code', 'pre', 'kbd', 'samp', 'var', 'textarea', 'input', 'script', 'style', 'svg', 'noscript',
  '#nl-ru-web-switcher',
  '[contenteditable="true"]',
  '.markdown-body',
  '.deploy-log', '.build-log', '.log-lines', '.log-line', '.terminal', '.xterm',
  '.CodeMirror', '.cm-editor', '.monaco-editor', '.hljs', '.prism-code',
  '[role="log"]',
  '[data-testid="deploy-log"]', '[data-testid="log-viewer"]', '[data-testid="function-log"]',
  '[data-testid="site-name"]', '[data-testid="project-name"]', '[data-testid="domain-name"]',
  '[data-testid="env-var-key"]', '[data-testid="env-var-value"]', '[data-testid="deploy-commit-message"]',
  '.commit-message', '.git-ref', '.branch-name', '.site-name', '.project-name', '.domain-name',
  '.env-var-key', '.env-var-value'
].join(',');

const engine = createDomEngine({
  translateString,
  translatePlaceholder,
  excludedSelector: WEB_EXCLUDED,
  switcherId: 'nl-ru-web-switcher',
  isEnglishMode,
  getRootElement: () => document.body,
  handleAccessText: false
});

function updateSwitcherUi() {
  const enBtn = document.getElementById('nl-ru-web-btn-en');
  const ruBtn = document.getElementById('nl-ru-web-btn-ru');
  if (!enBtn || !ruBtn) return;
  const isEn = isEnglishMode();
  enBtn.classList.toggle('active', isEn);
  ruBtn.classList.toggle('active', !isEn);
}

function injectSwitcher() {
  if (!document.head || !document.body) return;
  if (!document.getElementById('nl-ru-web-style')) {
    const style = document.createElement('style');
    style.id = 'nl-ru-web-style';
    style.textContent = `
      #nl-ru-web-switcher {
        position: fixed;
        bottom: 16px;
        right: 16px;
        height: 28px;
        z-index: 2147483647;
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 2px;
        border-radius: 9999px;
        border: 1px solid rgba(0, 199, 183, 0.35);
        background: rgba(14, 30, 37, 0.92);
        color: #f0f8fa;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
        backdrop-filter: blur(8px);
        user-select: none;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        font-size: 11px;
        line-height: 1;
        box-sizing: border-box;
      }
      #nl-ru-web-switcher button {
        border: none;
        background: transparent;
        color: #9eb6c0;
        height: 22px;
        padding: 0 9px;
        border-radius: 9999px;
        cursor: pointer;
        font-size: 11px;
        font-weight: 600;
        line-height: 22px;
        margin: 0;
      }
      #nl-ru-web-switcher button:hover:not(.active) {
        color: #ffffff;
        background: rgba(0, 199, 183, 0.16);
      }
      #nl-ru-web-switcher button.active {
        background: #008f84;
        color: #ffffff;
      }
    `;
    document.head.appendChild(style);
  }

  if (!document.getElementById('nl-ru-web-switcher')) {
    const box = document.createElement('div');
    box.id = 'nl-ru-web-switcher';
    box.title = 'Netlify RU: переключить язык (EN / RU)';

    const enBtn = document.createElement('button');
    enBtn.id = 'nl-ru-web-btn-en';
    enBtn.type = 'button';
    enBtn.textContent = 'EN';
    enBtn.addEventListener('click', () => {
      setLang('en');
      updateSwitcherUi();
      engine.applyAll();
    });

    const ruBtn = document.createElement('button');
    ruBtn.id = 'nl-ru-web-btn-ru';
    ruBtn.type = 'button';
    ruBtn.textContent = 'RU';
    ruBtn.addEventListener('click', () => {
      setLang('ru');
      updateSwitcherUi();
      engine.applyAll();
    });

    box.appendChild(enBtn);
    box.appendChild(ruBtn);
    document.body.appendChild(box);
    updateSwitcherUi();
  }
}

function bindExtensionBridge() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get([STORAGE_KEY], (res) => {
        if (res && (res[STORAGE_KEY] === 'en' || res[STORAGE_KEY] === 'ru')) {
          try { localStorage.setItem(STORAGE_KEY, res[STORAGE_KEY]); } catch (e) {}
          updateSwitcherUi();
          engine.applyAll();
        }
      });
    }
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local' || !changes || !changes[STORAGE_KEY]) return;
        const next = changes[STORAGE_KEY].newValue === 'en' ? 'en' : 'ru';
        try { localStorage.setItem(STORAGE_KEY, next); } catch (e) {}
        updateSwitcherUi();
        engine.applyAll();
      });
    }
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'NL_RU_SET_LANG') {
          setLang(msg.lang);
          updateSwitcherUi();
          engine.applyAll();
          if (typeof sendResponse === 'function') sendResponse({ ok: true, lang: getLang() });
        } else if (msg.type === 'NL_RU_GET_LANG') {
          if (typeof sendResponse === 'function') sendResponse({ lang: getLang() });
        }
      });
    }
  } catch (e) {}
}

function bindSpaEvents() {
  if (window.__nlRuWebSpaBound) return;
  window.__nlRuWebSpaBound = true;
  const onNav = () => {
    injectSwitcher();
    engine.scheduleApply();
  };
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('popstate', onNav);
    window.addEventListener('hashchange', onNav);
  }
}

function boot() {
  if (!document.body || !document.head) return false;
  injectSwitcher();
  bindExtensionBridge();
  bindSpaEvents();
  engine.applyAll();
  engine.startObserver('__nlRuWebObserver');
  return true;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.__nlRuWeb = {
    translateString,
    applyAll: engine.applyAll,
    getLang,
    setLang
  };
  if (!boot()) {
    const timer = setInterval(() => {
      if (boot()) clearInterval(timer);
    }, 50);
  }
}

})();
