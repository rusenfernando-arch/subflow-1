import JSZip from 'jszip';
import type {ExtensionPackage, SubtitleSettings} from '../types';
import {SUPPORTED_LANGUAGES} from '../data/movies';
import {generateBrandIconPng} from './iconPng';
import {getLanguageByCode} from './subtitles';

export function buildExtensionPackage(
  settings: SubtitleSettings,
  translationEndpointUrl: string,
): ExtensionPackage {
  const cleanEndpoint = translationEndpointUrl.replace(/\/+$/, '');
  const selectedLang = getLanguageByCode(settings.targetLang);

  const manifest = {
    manifest_version: 3,
    name: 'SubFlow — YouTube Live Caption Translator',
    version: '1.0.0',
    description:
      'Translate live YouTube movie captions into your native language with customizable dual subtitles and instant styling.',
    permissions: ['storage', 'activeTab'],
    host_permissions: [
      'https://www.youtube.com/*',
      'https://translate.googleapis.com/*',
      `${cleanEndpoint}/*`,
    ],
    icons: {
      '16': 'icons/icon16.png',
      '48': 'icons/icon48.png',
      '128': 'icons/icon128.png',
    },
    action: {
      default_title: 'SubFlow Subtitle Translator',
      default_popup: 'popup.html',
      default_icon: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
      },
    },
    background: {
      service_worker: 'background.js',
    },
    content_scripts: [
      {
        matches: ['https://www.youtube.com/*'],
        js: ['content.js'],
        css: ['content.css'],
        run_at: 'document_idle',
      },
    ],
  };

  const defaultsJson = JSON.stringify(
    {
      ...settings,
      translationEndpoint: `${cleanEndpoint}/api/translate`,
      engine: 'auto',
    },
    null,
    2,
  );

  const backgroundJs = `const DEFAULT_SETTINGS = ${defaultsJson};

const cache = new Map();
const MAX_CACHE = 800;

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.sync.get(null);
  const next = { ...DEFAULT_SETTINGS, ...stored };
  await chrome.storage.sync.set(next);
});

function setCached(key, value) {
  if (cache.size >= MAX_CACHE) {
    const oldestKey = cache.keys().next().value;
    cache.delete(oldestKey);
  }
  cache.set(key, value);
}

async function translateViaServerEndpoint(text, targetLang, targetLangName, endpoint) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      texts: [text],
      targetLang,
      targetLangName,
      sourceLang: 'auto',
    }),
  });
  if (!res.ok) {
    throw new Error('Server endpoint returned ' + res.status);
  }
  const data = await res.json();
  if (!Array.isArray(data.translations) || !data.translations[0]) {
    throw new Error('Invalid translation payload');
  }
  return String(data.translations[0]).trim();
}

async function translateViaPublicGtx(text, targetLang) {
  const url =
    'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=' +
    encodeURIComponent(targetLang) +
    '&dt=t&q=' +
    encodeURIComponent(text);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Public translation returned ' + res.status);
  }
  const json = await res.json();
  if (!Array.isArray(json) || !Array.isArray(json[0])) {
    throw new Error('Unexpected response format');
  }
  return json[0].map((seg) => seg[0]).join('').trim();
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'SUBFLOW_TRANSLATE') {
    return false;
  }

  const text = String(message.text || '').trim();
  const targetLang = String(message.targetLang || DEFAULT_SETTINGS.targetLang);
  const targetLangName = String(message.targetLangName || targetLang);
  const endpoint = String(message.endpoint || DEFAULT_SETTINGS.translationEndpoint);

  if (!text) {
    sendResponse({ ok: true, translated: '' });
    return false;
  }

  const cacheKey = targetLang + '::' + text;
  if (cache.has(cacheKey)) {
    sendResponse({ ok: true, translated: cache.get(cacheKey), cached: true });
    return false;
  }

  (async () => {
    try {
      let translated = '';
      if (endpoint && endpoint.startsWith('http')) {
        try {
          translated = await translateViaServerEndpoint(text, targetLang, targetLangName, endpoint);
        } catch (_serverErr) {
          translated = await translateViaPublicGtx(text, targetLang);
        }
      } else {
        translated = await translateViaPublicGtx(text, targetLang);
      }
      setCached(cacheKey, translated);
      sendResponse({ ok: true, translated });
    } catch (err) {
      sendResponse({ ok: false, error: err && err.message ? err.message : 'Translation failed' });
    }
  })();

  return true;
});
`;

  const langListJson = JSON.stringify(
    SUPPORTED_LANGUAGES.map((l) => ({
      code: l.code,
      name: l.name,
      nativeName: l.nativeName,
      rtl: Boolean(l.rtl),
    })),
    null,
    2,
  );

  const contentJs = `(() => {
  const DEFAULT_SETTINGS = ${defaultsJson};
  const LANGUAGES = ${langListJson};

  const COLOR_MAP = {
    white: '#FFFFFF',
    amber: '#F6D365',
    ice: '#A5F3FC',
  };

  let settings = { ...DEFAULT_SETTINGS };
  let overlayEl = null;
  let translatedEl = null;
  let originalEl = null;
  let lastCaption = '';
  let currentTranslation = '';
  let requestSeq = 0;
  let captionObserver = null;
  let playerObserver = null;

  function isRtl(code) {
    const base = String(code || '').toLowerCase().split('-')[0];
    return ['ar', 'he', 'fa', 'ur'].includes(base);
  }

  function getLangName(code) {
    const match = LANGUAGES.find((l) => l.code === code);
    return match ? match.name : code;
  }

  function cleanText(raw) {
    return String(raw || '')
      .replace(/[\\u200B-\\u200D\\uFEFF]/g, '')
      .replace(/\\s+/g, ' ')
      .trim();
  }

  function ensureOverlay() {
    const player = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
    if (!player) return null;

    if (!overlayEl) {
      overlayEl = document.createElement('div');
      overlayEl.id = 'subflow-overlay';
      overlayEl.setAttribute('aria-live', 'polite');

      translatedEl = document.createElement('div');
      translatedEl.className = 'subflow-line subflow-translated';

      originalEl = document.createElement('div');
      originalEl.className = 'subflow-line subflow-original';

      overlayEl.appendChild(translatedEl);
      overlayEl.appendChild(originalEl);
    }

    if (overlayEl.parentElement !== player) {
      player.appendChild(overlayEl);
    }

    applyOverlayStyles();
    return overlayEl;
  }

  function applyOverlayStyles() {
    if (!overlayEl) return;
    const player = overlayEl.parentElement;
    if (player) {
      player.classList.toggle('subflow-hide-native', Boolean(settings.enabled && settings.displayMode !== 'original'));
    }

    overlayEl.style.bottom = settings.bottomOffset + 'px';
    overlayEl.style.display = settings.enabled ? 'flex' : 'none';

    const bgAlpha = Math.max(0, Math.min(1, Number(settings.bgOpacity) / 100));
    const fgColor = COLOR_MAP[settings.colorPreset] || COLOR_MAP.white;
    const weight = settings.fontWeight === 'medium' ? '500' : '600';
    const rtl = isRtl(settings.targetLang);

    if (translatedEl) {
      translatedEl.style.fontSize = settings.fontSize + 'px';
      translatedEl.style.color = fgColor;
      translatedEl.style.fontWeight = weight;
      translatedEl.style.backgroundColor = 'rgba(10, 12, 16, ' + bgAlpha.toFixed(2) + ')';
      translatedEl.dir = rtl ? 'rtl' : 'ltr';
      translatedEl.style.display =
        settings.displayMode === 'original' || !currentTranslation ? 'none' : 'inline-block';
    }

    if (originalEl) {
      originalEl.style.fontSize = Math.max(12, Math.round(settings.fontSize * 0.7)) + 'px';
      originalEl.style.backgroundColor = 'rgba(10, 12, 16, ' + (bgAlpha * 0.85).toFixed(2) + ')';
      originalEl.style.display =
        (settings.displayMode === 'dual' || settings.displayMode === 'original') && lastCaption
          ? 'inline-block'
          : 'none';
    }
  }

  function renderText() {
    ensureOverlay();
    if (!translatedEl || !originalEl) return;
    translatedEl.textContent = currentTranslation;
    originalEl.textContent = lastCaption;
    applyOverlayStyles();
  }

  function readYouTubeCaptionText() {
    const segments = document.querySelectorAll('.ytp-caption-segment');
    if (!segments || segments.length === 0) return '';
    const joined = Array.from(segments)
      .map((el) => el.textContent || '')
      .join(' ');
    return cleanText(joined);
  }

  function handleCaptionUpdate() {
    if (!settings.enabled) {
      renderText();
      return;
    }

    const text = readYouTubeCaptionText();
    if (!text) {
      lastCaption = '';
      currentTranslation = '';
      renderText();
      return;
    }

    if (text === lastCaption) return;
    lastCaption = text;

    if (settings.displayMode === 'original') {
      currentTranslation = '';
      renderText();
      return;
    }

    renderText();

    const seq = ++requestSeq;
    chrome.runtime.sendMessage(
      {
        type: 'SUBFLOW_TRANSLATE',
        text,
        targetLang: settings.targetLang,
        targetLangName: getLangName(settings.targetLang),
        endpoint: settings.translationEndpoint,
      },
      (res) => {
        if (seq !== requestSeq) return;
        if (res && res.ok && res.translated) {
          currentTranslation = res.translated;
          renderText();
        }
      },
    );
  }

  function attachCaptionObserver() {
    const container = document.querySelector('.ytp-caption-window-container');
    if (!container) return;

    if (captionObserver) captionObserver.disconnect();
    captionObserver = new MutationObserver(() => handleCaptionUpdate());
    captionObserver.observe(container, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    handleCaptionUpdate();
  }

  function watchPlayer() {
    ensureOverlay();
    attachCaptionObserver();

    if (playerObserver) playerObserver.disconnect();
    playerObserver = new MutationObserver(() => {
      ensureOverlay();
      if (!document.querySelector('.ytp-caption-window-container')) return;
      if (!captionObserver) attachCaptionObserver();
    });
    playerObserver.observe(document.body, { childList: true, subtree: true });
  }

  function bindShortcuts() {
    window.addEventListener('keydown', (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === 't') {
        e.preventDefault();
        updateSettings({ enabled: !settings.enabled });
      } else if (key === 'd') {
        e.preventDefault();
        updateSettings({ displayMode: settings.displayMode === 'dual' ? 'translated' : 'dual' });
      } else if (e.key === ']') {
        e.preventDefault();
        updateSettings({ fontSize: Math.min(34, settings.fontSize + 2) });
      } else if (e.key === '[') {
        e.preventDefault();
        updateSettings({ fontSize: Math.max(14, settings.fontSize - 2) });
      } else if (key === 'o') {
        e.preventDefault();
        const nextOpacity = settings.bgOpacity >= 80 ? 35 : settings.bgOpacity + 20;
        updateSettings({ bgOpacity: nextOpacity });
      }
    });
  }

  function updateSettings(patch) {
    settings = { ...settings, ...patch };
    chrome.storage.sync.set(patch);
    if (patch.targetLang) {
      lastCaption = '';
      handleCaptionUpdate();
    } else {
      applyOverlayStyles();
    }
  }

  chrome.storage.sync.get(null, (stored) => {
    settings = { ...DEFAULT_SETTINGS, ...stored };
    watchPlayer();
    bindShortcuts();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    let needsRetranslate = false;
    for (const [key, { newValue }] of Object.entries(changes)) {
      settings[key] = newValue;
      if (key === 'targetLang') needsRetranslate = true;
    }
    if (needsRetranslate) {
      const prev = lastCaption;
      lastCaption = '';
      if (prev) handleCaptionUpdate();
    } else {
      applyOverlayStyles();
    }
  });

  document.addEventListener('yt-navigate-finish', () => {
    lastCaption = '';
    currentTranslation = '';
    setTimeout(watchPlayer, 600);
  });
})();
`;

  const contentCss = `.html5-video-player.subflow-hide-native .ytp-caption-window-container {
  opacity: 0 !important;
  pointer-events: none !important;
}

#subflow-overlay {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  width: min(88%, 920px);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-align: center;
  pointer-events: none;
  z-index: 60;
  transition: opacity 150ms cubic-bezier(0.16, 1, 0.3, 1);
}

#subflow-overlay .subflow-line {
  max-width: 100%;
  padding: 5px 14px;
  border-radius: 6px;
  line-height: 1.38;
  font-family: "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.75);
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
  word-wrap: break-word;
}

#subflow-overlay .subflow-original {
  color: rgba(232, 235, 240, 0.88);
  font-weight: 400;
}
`;

  const popupHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>SubFlow</title>
    <link rel="stylesheet" href="popup.css" />
  </head>
  <body>
    <header class="sf-header">
      <div class="sf-brand">SubFlow</div>
      <label class="sf-toggle">
        <input type="checkbox" id="sf-enabled" />
        <span>Active</span>
      </label>
    </header>

    <main class="sf-body">
      <div class="sf-field">
        <label for="sf-lang">Native subtitle language</label>
        <select id="sf-lang"></select>
      </div>

      <div class="sf-field">
        <label>Display mode</label>
        <div class="sf-segmented" id="sf-mode">
          <button type="button" data-mode="translated">Translated</button>
          <button type="button" data-mode="dual">Dual</button>
          <button type="button" data-mode="original">Original</button>
        </div>
      </div>

      <div class="sf-field">
        <div class="sf-row">
          <label for="sf-size">Font size</label>
          <span id="sf-size-val" class="sf-mono">22px</span>
        </div>
        <input id="sf-size" type="range" min="14" max="32" step="1" />
      </div>

      <div class="sf-field">
        <div class="sf-row">
          <label for="sf-opacity">Background opacity</label>
          <span id="sf-opacity-val" class="sf-mono">72%</span>
        </div>
        <input id="sf-opacity" type="range" min="0" max="90" step="5" />
      </div>

      <div class="sf-field">
        <label>Subtitle color</label>
        <div class="sf-swatches" id="sf-colors">
          <button type="button" data-color="white" style="background:#FFFFFF" aria-label="White"></button>
          <button type="button" data-color="amber" style="background:#F6D365" aria-label="Cinema Yellow"></button>
          <button type="button" data-color="ice" style="background:#A5F3FC" aria-label="Soft Cyan"></button>
        </div>
      </div>
    </main>

    <footer class="sf-footer">
      Shortcuts: Alt+T toggle · Alt+D dual mode
    </footer>
    <script src="popup.js"></script>
  </body>
</html>
`;

  const popupCss = `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  width: 312px;
  background: #0d0f12;
  color: #e8ebf0;
  font-family: "Segoe UI", system-ui, sans-serif;
  font-size: 13px;
}

.sf-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.sf-brand {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.sf-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #9aa3b2;
  font-size: 12px;
  cursor: pointer;
}

.sf-body {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sf-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sf-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

label {
  color: #9aa3b2;
  font-size: 12px;
  font-weight: 500;
}

.sf-mono {
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-variant-numeric: tabular-nums;
  color: #e8ebf0;
  font-size: 12px;
}

select {
  width: 100%;
  background: #15181e;
  color: #e8ebf0;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 6px;
  padding: 8px 10px;
  font-size: 13px;
}

.sf-segmented {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  background: #15181e;
  padding: 3px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.sf-segmented button {
  background: transparent;
  color: #9aa3b2;
  border: none;
  border-radius: 4px;
  padding: 6px 4px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.sf-segmented button.active {
  background: #e5a93c;
  color: #0d0f12;
  font-weight: 600;
}

input[type="range"] {
  width: 100%;
  accent-color: #e5a93c;
}

.sf-swatches {
  display: flex;
  gap: 10px;
}

.sf-swatches button {
  width: 24px;
  height: 24px;
  border-radius: 999px;
  border: 2px solid transparent;
  cursor: pointer;
}

.sf-swatches button.active {
  outline: 2px solid #e5a93c;
  outline-offset: 2px;
}

.sf-footer {
  padding: 10px 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  color: #9aa3b2;
  font-size: 11px;
  text-align: center;
}
`;

  const popupJs = `const DEFAULT_SETTINGS = ${defaultsJson};
const LANGUAGES = ${langListJson};

const enabledEl = document.getElementById('sf-enabled');
const langEl = document.getElementById('sf-lang');
const modeContainer = document.getElementById('sf-mode');
const sizeEl = document.getElementById('sf-size');
const sizeVal = document.getElementById('sf-size-val');
const opacityEl = document.getElementById('sf-opacity');
const opacityVal = document.getElementById('sf-opacity-val');
const colorsContainer = document.getElementById('sf-colors');

for (const lang of LANGUAGES) {
  const opt = document.createElement('option');
  opt.value = lang.code;
  opt.textContent = lang.name + ' (' + lang.nativeName + ')';
  langEl.appendChild(opt);
}

function render(s) {
  enabledEl.checked = Boolean(s.enabled);
  langEl.value = s.targetLang;
  sizeEl.value = s.fontSize;
  sizeVal.textContent = s.fontSize + 'px';
  opacityEl.value = s.bgOpacity;
  opacityVal.textContent = s.bgOpacity + '%';

  modeContainer.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === s.displayMode);
  });
  colorsContainer.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.color === s.colorPreset);
  });
}

function save(patch) {
  chrome.storage.sync.set(patch);
}

chrome.storage.sync.get(null, (stored) => {
  render({ ...DEFAULT_SETTINGS, ...stored });
});

enabledEl.addEventListener('change', () => save({ enabled: enabledEl.checked }));
langEl.addEventListener('change', () => save({ targetLang: langEl.value }));
sizeEl.addEventListener('input', () => {
  const v = Number(sizeEl.value);
  sizeVal.textContent = v + 'px';
  save({ fontSize: v });
});
opacityEl.addEventListener('input', () => {
  const v = Number(opacityEl.value);
  opacityVal.textContent = v + '%';
  save({ bgOpacity: v });
});
modeContainer.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  save({ displayMode: btn.dataset.mode });
  modeContainer.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
});
colorsContainer.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  save({ colorPreset: btn.dataset.color });
  colorsContainer.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
});
`;

  const readme = `# SubFlow — YouTube Live Caption Translator

Pre-configured defaults exported from SubFlow Studio:
- Native Language: ${selectedLang.name} (${selectedLang.code})
- Display Mode: ${settings.displayMode}
- Font Size: ${settings.fontSize}px
- Background Opacity: ${settings.bgOpacity}%
- Subtitle Color: ${settings.colorPreset}

## Install in Chrome, Edge, Brave, or Arc

1. Unzip this folder somewhere permanent on your computer.
2. Open \`chrome://extensions\` (or \`edge://extensions\` / \`brave://extensions\`).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select this unzipped folder.
5. Open any YouTube movie or video, turn on YouTube captions (**CC** button), and click the **SubFlow** toolbar icon to adjust settings anytime.

## Keyboard Shortcuts on YouTube

- \`Alt + T\` — Toggle translation on/off
- \`Alt + D\` — Switch between Dual Subtitles and Translated Only
- \`Alt + ]\` / \`Alt + [\` — Increase or decrease font size
- \`Alt + O\` — Cycle subtitle background opacity

## Translation Routing

The service worker (\`background.js\`) attempts to use your configured server endpoint first, and gracefully falls back to the public translate endpoint so subtitles keep working offline from your studio tab.
`;

  return {
    textFiles: [
      {
        path: 'manifest.json',
        language: 'json',
        description: 'Chrome Manifest V3 configuration, permissions, and YouTube content script registration.',
        content: JSON.stringify(manifest, null, 2),
      },
      {
        path: 'content.js',
        language: 'javascript',
        description: 'Watches YouTube caption mutations, manages SPA navigation, and renders the live overlay.',
        content: contentJs,
      },
      {
        path: 'content.css',
        language: 'css',
        description: 'Cinema subtitle overlay layout, scrim contrast, RTL handling, and native CC masking.',
        content: contentCss,
      },
      {
        path: 'background.js',
        language: 'javascript',
        description: 'Manifest V3 service worker with LRU translation caching and dual-endpoint routing.',
        content: backgroundJs,
      },
      {
        path: 'popup.html',
        language: 'html',
        description: 'Extension toolbar popup markup for instant language and style switching.',
        content: popupHtml,
      },
      {
        path: 'popup.css',
        language: 'css',
        description: 'Dark cinema styling for the toolbar popup.',
        content: popupCss,
      },
      {
        path: 'popup.js',
        language: 'javascript',
        description: 'Syncs popup controls with chrome.storage.sync across active YouTube tabs.',
        content: popupJs,
      },
      {
        path: 'README.md',
        language: 'markdown',
        description: 'Quick-start unpacked installation guide and keyboard shortcuts.',
        content: readme,
      },
    ],
    binaryFiles: [
      {path: 'icons/icon16.png', data: generateBrandIconPng(16)},
      {path: 'icons/icon48.png', data: generateBrandIconPng(48)},
      {path: 'icons/icon128.png', data: generateBrandIconPng(128)},
    ],
  };
}

export async function downloadExtensionZip(
  settings: SubtitleSettings,
  translationEndpointUrl: string,
): Promise<string> {
  const pkg = buildExtensionPackage(settings, translationEndpointUrl);
  const zip = new JSZip();

  for (const file of pkg.textFiles) {
    zip.file(file.path, file.content);
  }
  for (const bin of pkg.binaryFiles) {
    zip.file(bin.path, bin.data);
  }

  const blob = await zip.generateAsync({type: 'blob'});
  const filename = `subflow-youtube-translator-${settings.targetLang}.zip`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
