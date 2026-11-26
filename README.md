# 🇷🇺 Netlify RU — Русификатор панели управления app.netlify.com

![Netlify RU Banner](assets/banner.svg)

[![Version](https://img.shields.io/badge/version-v1.0.0-blue.svg)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Chrome%20%7C%20Edge%20%7C%20Firefox%20%7C%20Tampermonkey-00c7b7.svg)](#installation)

> **Открытая русская локализация для панели управления Netlify (`app.netlify.com`)** (браузерное расширение Manifest V3 + скрипт Tampermonkey / Violentmonkey).  
> Работает без телеметрии и внешних зависимостей, бережно сохраняет оригиналы DOM-узлов React/SPA и позволяет переключать язык **`EN | RU`** в один клик.

---

## ✨ Возможности

- **🌐 Локализация панели управления `https://app.netlify.com/*`**:
  - Перевод навигации команды и проекта/сайта (`Обзор команды`, `Проекты`, `Сайты`, `Сборки`, `Расширения`, `Домены`, `Участники`, `Оплата и тарифы`, `Обзор проекта`, `Деплои`, `Логи`, `Метрики`, `Аналитика`, `Переменные окружения`, `Доступ и безопасность`, `Функции`, `Edge-функции`, `Формы`, `База данных`, `Хранилище Blobs`).
  - Поддержка как нового именования (**Project**), так и классического (**Site**).
  - Корректное русское склонение счётчиков (`1 деплой`, `3 деплоя`, `5 деплоев`; `21 сайт`, `5 проектов`) и перевод относительного времени (`Опубликовано 5 минут назад`, `Развёрнуто за ...`).
  - Полная поддержка SPA-навигации Netlify и динамических подгрузок React.
  - Компактная плавающая кнопка **`EN | RU`** в правом нижнем углу + popup-переключатель на иконке расширения.
- **🛡️ Безопасность для логов, секретов и пользовательских данных**:
  - Никогда не трогает логи сборок и функций (`.deploy-log`, `.build-log`, `[role="log"]`, `pre`, `code`), значения переменных окружения (`[data-testid="env-var-value"]`), названия сайтов/проектов/доменов, сообщения коммитов и поля ввода.
  - Работает строго на `https://app.netlify.com/*` и не вмешивается в ваши сайты на `*.netlify.app`.
  - Полная обратимость: при переключении на **`EN`** все оригинальные строки восстанавливаются из памяти (`WeakMap`) без перезагрузки страницы.

---

<a id="installation"></a>
## 🚀 Установка

### 1. Браузерное расширение (Chrome, Edge, Яндекс Браузер, Opera, Brave, Firefox)

1. Скачайте репозиторий (**Code → Download ZIP**) или соберите локально (`npm run build`).
2. Откройте страницу расширений в вашем браузере:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Яндекс / Opera: `browser://extensions` / `opera://extensions`
3. Включите **Режим разработчика (Developer mode)**.
4. Нажмите **Загрузить распакованное расширение (Load unpacked)** и выберите папку [`dist/extension`](dist/extension).
5. Откройте `https://app.netlify.com` — интерфейс сразу станет русским, а в правом нижнем углу и на иконке расширения появится переключатель **`EN | RU`**.

---

### 2. Userscript (Tampermonkey / Violentmonkey)

1. Установите расширение [Tampermonkey](https://www.tampermonkey.net/) или [Violentmonkey](https://violentmonkey.github.io/).
2. Установите скрипт из [`dist/userscript/netlify-ru.user.js`](dist/userscript/netlify-ru.user.js) (или по прямой ссылке после публикации репозитория: **[Установить netlify-ru.user.js](https://raw.githubusercontent.com/PrudnikovMS/netlify-ru/main/dist/userscript/netlify-ru.user.js)**).

---

## 🗂️ Архитектура проекта

| Путь | Назначение |
| :--- | :--- |
| [`src/core/translator.js`](src/core/translator.js) | Нормализация ключей, русское склонение, перевод времени, поиск по словарям и regex-правилам. |
| [`src/core/dom-engine.js`](src/core/dom-engine.js) | React/SPA-безопасный движок перевода DOM через `WeakMap` + `MutationObserver`. |
| [`src/dictionaries/`](src/dictionaries/) | Модульные словари: `common.js` (общие элементы), `web.js` (панель `app.netlify.com`). |
| [`src/web/entry.js`](src/web/entry.js) | Точка входа для `app.netlify.com` (SPA-навигация, исключения логов/кода/секретов, плавающий виджет). |
| [`scripts/build.cjs`](scripts/build.cjs) | Zero-dependency сборщик `dist/extension/` (MV3) и `dist/userscript/` с проверкой синтаксиса через `vm.Script`. |
| [`dist/`](dist/) | Готовые к использованию сборки: `extension/` (MV3) и `userscript/`. |
| [`test/run-tests.cjs`](test/run-tests.cjs) | Автоматические проверки сборки, манифеста, PNG-иконок и mock-DOM рантайма. |

---

## 🛠️ Локальная разработка и тестирование

Требуется только **Node.js** (внешние npm-пакеты не нужны):

```bash
npm run build   # Собрать dist/extension и dist/userscript
npm test        # Прогнать синтаксические, манифестные и DOM-тесты
```

---

## ❓ Частые вопросы: обновления и безопасность

- **Не сломает ли это панель `app.netlify.com` после обновлений Netlify?**  
  Нет. Движок в [`src/core/dom-engine.js`](src/core/dom-engine.js) не перестраивает DOM и не трогает `innerHTML` — он аккуратно меняет только существующие текстовые узлы и атрибуты `placeholder`/`title`/`aria-label`. Если в Netlify появятся новые кнопки, они просто останутся на английском до обновления словаря.

- **Могут ли перевестись логи сборки, переменные окружения или мой сайт на `*.netlify.app`?**  
  Нет. Расширение и userscript запускаются строго на `https://app.netlify.com/*`. Логи (`.deploy-log`, `.build-log`, `[role="log"]`, `pre`, `code`), значения переменных окружения, названия сайтов/проектов/доменов, сообщения коммитов и поля ввода жёстко исключены из перевода. Переключатель **`EN | RU`** мгновенно возвращает оригинальные строки из памяти.

---

## 🇬🇧 English Summary

**Netlify RU** is an open-source, zero-dependency Russian localization suite for the **Netlify Dashboard (`app.netlify.com`)** (Manifest V3 Browser Extension & Tampermonkey Userscript).  
- Preserves build/deploy logs, code blocks, environment variable keys/values, site/project/domain names, commit messages, and user inputs untouched, with an instant **`EN | RU`** toggle.
- Safe across updates and instant rollback: never alters DOM structure or `innerHTML`, restores exact original strings from `WeakMap`, and targets `https://app.netlify.com/*` exclusively.

---

## 📄 Лицензия и примечание

- Распространяется под открытой лицензией **[MIT License](LICENSE)** — автор **prud ([PrudnikovMS](https://github.com/PrudnikovMS))**.
- Это независимый проект сообщества; не является официальным продуктом Netlify, Inc.
