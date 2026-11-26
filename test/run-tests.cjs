#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

function makeMockEnv() {
  const store = new Map();
  function makeNode(nodeType, tagOrVal) {
    const node = {
      nodeType,
      childNodes: [],
      parentElement: null,
      attributes: {},
      classList: {
        _set: new Set(),
        add(...xs) { xs.forEach((x) => this._set.add(x)); },
        contains(x) { return this._set.has(x); },
        toggle(x, force) { force ? this._set.add(x) : this._set.delete(x); }
      },
      get firstChild() { return this.childNodes[0] || null; },
      get firstElementChild() { return this.childNodes.find((c) => c.nodeType === 1) || null; },
      get nextElementSibling() {
        if (!this.parentElement) return null;
        const sibs = this.parentElement.childNodes.filter((c) => c.nodeType === 1);
        const i = sibs.indexOf(this);
        return i >= 0 ? (sibs[i + 1] || null) : null;
      },
      appendChild(c) { c.parentElement = this; this.childNodes.push(c); return c; },
      setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'id') this.id = String(v); },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; },
      hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k); },
      addEventListener() {},
      closest(sel) {
        const parts = sel.split(',').map((s) => s.trim());
        let cur = this;
        while (cur) {
          for (const p of parts) {
            if (p.startsWith('#') && cur.id === p.slice(1)) return cur;
            if (p.startsWith('.') && cur.classList.contains(p.slice(1))) return cur;
            const attrMatch = p.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
            if (attrMatch) {
              const [, attrName, attrVal] = attrMatch;
              if (attrVal !== undefined) {
                if (cur.getAttribute(attrName) === attrVal) return cur;
              } else if (cur.hasAttribute(attrName)) {
                return cur;
              }
            }
            if (/^[a-z]+$/i.test(p) && cur.tagName === p.toUpperCase()) return cur;
          }
          cur = cur.parentElement;
        }
        return null;
      }
    };
    if (nodeType === 3) node.nodeValue = tagOrVal;
    else node.tagName = tagOrVal.toUpperCase();
    return node;
  }

  const head = makeNode(1, 'head');
  const body = makeNode(1, 'body');
  const doc = {
    head,
    body,
    getElementById(id) {
      const find = (n) => {
        if (n.id === id) return n;
        for (const c of n.childNodes) {
          if (c.nodeType === 1) {
            const f = find(c);
            if (f) return f;
          }
        }
        return null;
      };
      return find(head) || find(body);
    },
    createElement: (t) => makeNode(1, t),
    createTreeWalker(root, _what, filter) {
      const list = [];
      const walk = (n) => {
        for (const c of n.childNodes) {
          if (filter.acceptNode(c) === 1) {
            list.push(c);
            if (c.nodeType === 1) walk(c);
          }
        }
      };
      walk(root);
      let idx = -1;
      return { nextNode: () => (++idx < list.length ? list[idx] : null) };
    },
    addEventListener() {}
  };

  return { store, makeNode, head, body, doc };
}

// 1. Artifact syntax, manifest, userscript header & icon checks
const jsFiles = [
  'extension/content.js',
  'extension/popup.js',
  'userscript/netlify-ru.user.js'
];
for (const rel of jsFiles) {
  const full = path.join(DIST, rel);
  assert.ok(fs.existsSync(full), `Missing build artifact: ${rel}`);
  new vm.Script(fs.readFileSync(full, 'utf8'), { filename: rel });
}

const manifestPath = path.join(DIST, 'extension', 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
assert.strictEqual(manifest.manifest_version, 3);
assert.ok(manifest.host_permissions.includes('https://app.netlify.com/*'), 'host_permissions must include app.netlify.com');
assert.strictEqual(manifest.content_scripts[0].js[0], 'content.js');
assert.deepStrictEqual(manifest.content_scripts[0].matches, ['https://app.netlify.com/*']);

const userscriptCode = fs.readFileSync(path.join(DIST, 'userscript', 'netlify-ru.user.js'), 'utf8');
assert.ok(userscriptCode.includes('// @match        https://app.netlify.com/*'), 'Userscript @match must target app.netlify.com');
assert.ok(userscriptCode.includes('// @grant        none'), 'Userscript @grant must be none');

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
for (const sz of [16, 48, 128]) {
  const buf = fs.readFileSync(path.join(DIST, 'extension', 'icons', `icon${sz}.png`));
  assert.ok(buf.subarray(0, 8).equals(PNG_SIG), `Invalid PNG signature for icon${sz}.png`);
}

// 2. Web bundle runtime test
function testWeb() {
  const { store, makeNode, body, doc } = makeMockEnv();
  const messageListeners = [];
  const chromeMock = {
    storage: {
      local: {
        get: (_keys, cb) => cb({ nl_ru_web_lang: 'ru' }),
        set: () => {}
      },
      onChanged: {
        addListener: () => {}
      }
    },
    runtime: {
      onMessage: {
        addListener: (fn) => messageListeners.push(fn)
      }
    }
  };

  // Translated UI nodes
  const navOverview = makeNode(1, 'span');
  const navOverviewText = makeNode(3, 'Project overview');
  navOverview.appendChild(navOverviewText);
  body.appendChild(navOverview);

  const navDeploys = makeNode(1, 'span');
  const navDeploysText = makeNode(3, 'Deploys');
  navDeploys.appendChild(navDeploysText);
  body.appendChild(navDeploys);

  const navEnv = makeNode(1, 'span');
  const navEnvText = makeNode(3, 'Environment variables');
  navEnv.appendChild(navEnvText);
  body.appendChild(navEnv);

  const btnTrigger = makeNode(1, 'button');
  btnTrigger.setAttribute('aria-label', 'Trigger deploy');
  const btnTriggerText = makeNode(3, 'Trigger deploy');
  btnTrigger.appendChild(btnTriggerText);
  body.appendChild(btnTrigger);

  const btnClear = makeNode(1, 'button');
  const btnClearText = makeNode(3, 'Clear cache and deploy site');
  btnClear.appendChild(btnClearText);
  body.appendChild(btnClear);

  const inputSearch = makeNode(1, 'input');
  inputSearch.setAttribute('placeholder', 'Search projects');
  body.appendChild(inputSearch);

  // Regex & pluralization nodes
  const deploysCountEl = makeNode(1, 'span');
  const deploysCountText = makeNode(3, '3 deploys');
  deploysCountEl.appendChild(deploysCountText);
  body.appendChild(deploysCountEl);

  const sitesCountEl = makeNode(1, 'span');
  const sitesCountText = makeNode(3, '21 sites');
  sitesCountEl.appendChild(sitesCountText);
  body.appendChild(sitesCountEl);

  const projectsCountEl = makeNode(1, 'span');
  const projectsCountText = makeNode(3, '5 projects');
  projectsCountEl.appendChild(projectsCountText);
  body.appendChild(projectsCountEl);

  const previewBadgeEl = makeNode(1, 'span');
  const previewBadgeText = makeNode(3, 'Deploy Preview #42');
  previewBadgeEl.appendChild(previewBadgeText);
  body.appendChild(previewBadgeEl);

  const publishedTimeEl = makeNode(1, 'span');
  const publishedTimeText = makeNode(3, 'Published 5 minutes ago');
  publishedTimeEl.appendChild(publishedTimeText);
  body.appendChild(publishedTimeEl);

  const showingEl = makeNode(1, 'span');
  const showingText = makeNode(3, 'Showing 10 of 25');
  showingEl.appendChild(showingText);
  body.appendChild(showingEl);

  // Excluded nodes (must remain untouched)
  const deployLog = makeNode(1, 'div');
  deployLog.classList.add('deploy-log');
  const deployLogText = makeNode(3, 'Deploys');
  deployLog.appendChild(deployLogText);
  body.appendChild(deployLog);

  const preEl = makeNode(1, 'pre');
  const preText = makeNode(3, 'Project overview');
  preEl.appendChild(preText);
  body.appendChild(preEl);

  const codeEl = makeNode(1, 'code');
  const codeText = makeNode(3, 'Environment variables');
  codeEl.appendChild(codeText);
  body.appendChild(codeEl);

  const roleLogEl = makeNode(1, 'div');
  roleLogEl.setAttribute('role', 'log');
  const roleLogText = makeNode(3, 'Published 5 minutes ago');
  roleLogEl.appendChild(roleLogText);
  body.appendChild(roleLogEl);

  const envValEl = makeNode(1, 'span');
  envValEl.setAttribute('data-testid', 'env-var-value');
  const envValText = makeNode(3, 'Production');
  envValEl.appendChild(envValText);
  body.appendChild(envValEl);

  const siteNameEl = makeNode(1, 'span');
  siteNameEl.setAttribute('data-testid', 'site-name');
  const siteNameText = makeNode(3, 'Deploys');
  siteNameEl.appendChild(siteNameText);
  body.appendChild(siteNameEl);

  const sandbox = {
    window: null,
    document: doc,
    chrome: chromeMock,
    NodeFilter: { SHOW_ELEMENT: 1, SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 },
    MutationObserver: class { observe() {} },
    requestAnimationFrame: (fn) => fn(),
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v))
    },
    setInterval: () => 0,
    clearInterval: () => {},
    addEventListener: () => {}
  };
  sandbox.window = sandbox;

  const code = fs.readFileSync(path.join(DIST, 'extension', 'content.js'), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: 'dist/extension/content.js' });

  // Verify Russian translations
  assert.strictEqual(navOverviewText.nodeValue, 'Обзор проекта');
  assert.strictEqual(navDeploysText.nodeValue, 'Деплои');
  assert.strictEqual(navEnvText.nodeValue, 'Переменные окружения');
  assert.strictEqual(btnTriggerText.nodeValue, 'Запустить деплой');
  assert.strictEqual(btnTrigger.getAttribute('aria-label'), 'Запустить деплой');
  assert.strictEqual(btnClearText.nodeValue, 'Очистить кэш и развернуть сайт');
  assert.strictEqual(inputSearch.getAttribute('placeholder'), 'Поиск проектов');

  // Verify regex & pluralization
  assert.strictEqual(deploysCountText.nodeValue, '3 деплоя');
  assert.strictEqual(sitesCountText.nodeValue, '21 сайт');
  assert.strictEqual(projectsCountText.nodeValue, '5 проектов');
  assert.strictEqual(previewBadgeText.nodeValue, 'Предпросмотр деплоя #42');
  assert.strictEqual(publishedTimeText.nodeValue, 'Опубликовано 5 минут назад');
  assert.strictEqual(showingText.nodeValue, 'Показано 10 из 25');

  // Verify exclusions
  assert.strictEqual(deployLogText.nodeValue, 'Deploys', '.deploy-log must remain untouched');
  assert.strictEqual(preText.nodeValue, 'Project overview', '<pre> must remain untouched');
  assert.strictEqual(codeText.nodeValue, 'Environment variables', '<code> must remain untouched');
  assert.strictEqual(roleLogText.nodeValue, 'Published 5 minutes ago', '[role="log"] must remain untouched');
  assert.strictEqual(envValText.nodeValue, 'Production', '[data-testid="env-var-value"] must remain untouched');
  assert.strictEqual(siteNameText.nodeValue, 'Deploys', '[data-testid="site-name"] must remain untouched');

  // Verify floating switcher injected
  assert.ok(doc.getElementById('nl-ru-web-switcher'), 'Floating switcher must be injected');

  // Verify EN toggle restores original strings cleanly
  sandbox.__nlRuWeb.setLang('en');
  sandbox.__nlRuWeb.applyAll();
  assert.strictEqual(navOverviewText.nodeValue, 'Project overview');
  assert.strictEqual(navDeploysText.nodeValue, 'Deploys');
  assert.strictEqual(navEnvText.nodeValue, 'Environment variables');
  assert.strictEqual(btnTriggerText.nodeValue, 'Trigger deploy');
  assert.strictEqual(btnTrigger.getAttribute('aria-label'), 'Trigger deploy');
  assert.strictEqual(btnClearText.nodeValue, 'Clear cache and deploy site');
  assert.strictEqual(inputSearch.getAttribute('placeholder'), 'Search projects');
  assert.strictEqual(deploysCountText.nodeValue, '3 deploys');
  assert.strictEqual(publishedTimeText.nodeValue, 'Published 5 minutes ago');

  // Verify switching back to RU via chrome.runtime.onMessage
  assert.strictEqual(messageListeners.length, 1, 'Extension message listener must be registered');
  let msgResp = null;
  messageListeners[0]({ type: 'NL_RU_SET_LANG', lang: 'ru' }, null, (r) => { msgResp = r; });
  assert.ok(msgResp, 'NL_RU_SET_LANG must send response');
  assert.strictEqual(msgResp.ok, true);
  assert.strictEqual(msgResp.lang, 'ru');
  assert.strictEqual(navOverviewText.nodeValue, 'Обзор проекта');
  assert.strictEqual(btnTrigger.getAttribute('aria-label'), 'Запустить деплой');

  let getLangResp = null;
  messageListeners[0]({ type: 'NL_RU_GET_LANG' }, null, (r) => { getLangResp = r; });
  assert.ok(getLangResp, 'NL_RU_GET_LANG must send response');
  assert.strictEqual(getLangResp.lang, 'ru');
}

Promise.resolve()
  .then(testWeb)
  .then(() => {
    console.log('ALL_BUILD_AND_RUNTIME_TESTS_PASSED');
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
