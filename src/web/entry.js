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
