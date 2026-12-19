import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Check} from 'lucide-react';
import type {AppView, InspectorTab, SubtitleSettings} from './types';
import {DEFAULT_SUBTITLE_SETTINGS, MOVIE_SCENES} from './data/movies';
import {buildSrtContent, findActiveCueIndex, getLanguageByCode} from './utils/subtitles';
import {downloadExtensionZip} from './utils/extensionBuilder';
import {TopBar} from './components/TopBar';
import {MoviePlayer} from './components/MoviePlayer';
import {InspectorPanel} from './components/InspectorPanel';
import {ExtensionFilesView} from './components/ExtensionFilesView';
import {InstallGuideView} from './components/InstallGuideView';

const SETTINGS_STORAGE_KEY = 'subflow.settings.v1';

function loadSavedSettings(): SubtitleSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SUBTITLE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SubtitleSettings>;
    return {
      ...DEFAULT_SUBTITLE_SETTINGS,
      ...parsed,
      bottomOffset: Math.max(68, Number(parsed.bottomOffset ?? DEFAULT_SUBTITLE_SETTINGS.bottomOffset)),
      bgOpacity: Math.round(Number(parsed.bgOpacity ?? DEFAULT_SUBTITLE_SETTINGS.bgOpacity) / 5) * 5,
    };
  } catch {
    return DEFAULT_SUBTITLE_SETTINGS;
  }
}

function buildInitialCache(): Record<string, string[]> {
  const initial: Record<string, string[]> = {};
  for (const scene of MOVIE_SCENES) {
    for (const [lang, lines] of Object.entries(scene.seedTranslations)) {
      initial[`${scene.id}:${lang}`] = lines;
    }
  }
  return initial;
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('studio');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('controls');
  const [settings, setSettings] = useState<SubtitleSettings>(loadSavedSettings);
  const [activeSceneId, setActiveSceneId] = useState<string>(MOVIE_SCENES[0].id);
  const [currentTime, setCurrentTime] = useState<number>(2);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [translationCache, setTranslationCache] = useState<Record<string, string[]>>(buildInitialCache);
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [customLine, setCustomLine] = useState<{original: string; translated: string} | null>(null);

  const [downloading, setDownloading] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const translateSeqRef = useRef<number>(0);

  const activeScene = useMemo(
    () => MOVIE_SCENES.find((s) => s.id === activeSceneId) ?? MOVIE_SCENES[0],
    [activeSceneId],
  );

  const cacheKey = `${activeScene.id}:${settings.targetLang}`;
  const translatedLines = translationCache[cacheKey] ?? [];
  const activeCueIndex = findActiveCueIndex(activeScene.cues, currentTime);
  const activeCue = activeScene.cues[activeCueIndex] ?? activeScene.cues[0];

  const endpointOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota issues in restricted browsing modes
    }
  }, [settings]);

  // Advance simulated YouTube movie playback when playing
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + 0.1;
        return next >= activeScene.durationSec ? 0 : next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [isPlaying, activeScene.durationSec]);

  const requestSceneTranslation = useCallback(
    async (sceneId: string, targetLangCode: string, forceRefresh = false) => {
      const scene = MOVIE_SCENES.find((s) => s.id === sceneId);
      if (!scene) return;
      const key = `${scene.id}:${targetLangCode}`;
      if (!forceRefresh && translationCache[key]) {
        setTranslationError(null);
        return;
      }

      const langMeta = getLanguageByCode(targetLangCode);
      const seq = ++translateSeqRef.current;
      setIsTranslating(true);
      setTranslationError(null);

      try {
        const response = await fetch('/api/translate', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            texts: scene.cues.map((c) => c.original),
            targetLang: targetLangCode,
            targetLangName: langMeta.name,
            sourceLang: scene.sourceLang,
          }),
        });
        const data = (await response.json()) as {translations?: string[]; error?: string};
        if (seq !== translateSeqRef.current) return;

        if (!response.ok || !Array.isArray(data.translations)) {
          throw new Error(data.error || 'Could not translate captions.');
        }

        setTranslationCache((prev) => ({
          ...prev,
          [key]: data.translations!,
        }));
      } catch (err) {
        if (seq !== translateSeqRef.current) return;
        setTranslationError(err instanceof Error ? err.message : 'Translation request failed.');
      } finally {
        if (seq === translateSeqRef.current) {
          setIsTranslating(false);
        }
      }
    },
    [translationCache],
  );

  // Trigger real-time translation automatically when switching to an uncached language/scene
  useEffect(() => {
    if (!translationCache[cacheKey]) {
      void requestSceneTranslation(activeScene.id, settings.targetLang);
    } else {
      setTranslationError(null);
    }
  }, [activeScene.id, settings.targetLang, cacheKey, translationCache, requestSceneTranslation]);

  const handleUpdateSettings = useCallback((patch: Partial<SubtitleSettings>) => {
    setSettings((prev) => ({...prev, ...patch}));
    if (patch.targetLang) {
      setCustomLine(null);
    }
  }, []);

  const handleSelectScene = useCallback((sceneId: string) => {
    setActiveSceneId(sceneId);
    setCurrentTime(0);
    setCustomLine(null);
    setTranslationError(null);
  }, []);

  const handleStepCue = useCallback(
    (direction: -1 | 1) => {
      setCustomLine(null);
      const nextIdx = Math.max(
        0,
        Math.min(activeScene.cues.length - 1, activeCueIndex + direction),
      );
      setCurrentTime(activeScene.cues[nextIdx].startSec);
    },
    [activeScene.cues, activeCueIndex],
  );

  const handleJumpToCue = useCallback(
    (index: number) => {
      setCustomLine(null);
      const cue = activeScene.cues[index];
      if (cue) setCurrentTime(cue.startSec);
    },
    [activeScene.cues],
  );

  const handleTranslateCustomLine = useCallback(
    async (line: string) => {
      const langMeta = getLanguageByCode(settings.targetLang);
      setTranslationError(null);
      setIsPlaying(false);

      try {
        const response = await fetch('/api/translate', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            texts: [line],
            targetLang: settings.targetLang,
            targetLangName: langMeta.name,
            sourceLang: 'auto',
          }),
        });
        const data = (await response.json()) as {translations?: string[]; error?: string};
        if (!response.ok || !Array.isArray(data.translations) || !data.translations[0]) {
          throw new Error(data.error || 'Could not translate that line.');
        }

        setCustomLine({
          original: line,
          translated: data.translations[0],
        });
        setSettings((prev) => ({...prev, enabled: true}));
        showToast(`Translated live to ${langMeta.name}`);
      } catch (err) {
        setTranslationError(err instanceof Error ? err.message : 'Translation request failed.');
      }
    },
    [settings.targetLang, showToast],
  );

  const handleDownloadExtension = useCallback(async () => {
    setDownloading(true);
    try {
      const filename = await downloadExtensionZip(settings, endpointOrigin);
      showToast(`Downloaded ${filename}`);
    } catch {
      setTranslationError('Failed to generate extension ZIP package.');
    } finally {
      setDownloading(false);
    }
  }, [settings, endpointOrigin, showToast]);

  const handleExportSrt = useCallback(() => {
    const srt = buildSrtContent(activeScene.cues, translatedLines);
    const blob = new Blob([srt], {type: 'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${activeScene.id}-${settings.targetLang}.srt`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported ${activeScene.id}-${settings.targetLang}.srt`);
  }, [activeScene, translatedLines, settings.targetLang, showToast]);

  const activeOriginal = customLine ? customLine.original : activeCue?.original ?? '';
  const activeTranslated = customLine
    ? customLine.translated
    : translatedLines[activeCueIndex] ?? '';

  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#E8EBF0]">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        onDownload={handleDownloadExtension}
        downloading={downloading}
      />

      <main>
        {activeView === 'studio' && (
          <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_348px] lg:items-start">
              <MoviePlayer
                scenes={MOVIE_SCENES}
                activeScene={activeScene}
                onSelectScene={handleSelectScene}
                currentTime={currentTime}
                isPlaying={isPlaying}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onSeek={(sec) => {
                  setCustomLine(null);
                  setCurrentTime(sec);
                }}
                onStepCue={handleStepCue}
                activeOriginal={activeOriginal}
                activeTranslated={activeTranslated}
                settings={settings}
                onToggleEnabled={() =>
                  handleUpdateSettings({enabled: !settings.enabled})
                }
                isTranslating={isTranslating}
                translationError={translationError}
                onTranslateCustomLine={handleTranslateCustomLine}
                customLineActive={Boolean(customLine)}
                onClearCustomLine={() => setCustomLine(null)}
              />

              <InspectorPanel
                tab={inspectorTab}
                onChangeTab={setInspectorTab}
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                scene={activeScene}
                translatedLines={translatedLines}
                activeCueIndex={activeCueIndex}
                onJumpToCue={handleJumpToCue}
                isTranslating={isTranslating}
                onRetranslateScene={() =>
                  void requestSceneTranslation(activeScene.id, settings.targetLang, true)
                }
                onExportSrt={handleExportSrt}
              />
            </div>
          </div>
        )}

        {activeView === 'files' && (
          <ExtensionFilesView
            settings={settings}
            endpointOrigin={endpointOrigin}
            onDownload={handleDownloadExtension}
            downloading={downloading}
          />
        )}

        {activeView === 'guide' && (
          <InstallGuideView
            onDownload={handleDownloadExtension}
            downloading={downloading}
          />
        )}
      </main>

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-md border border-white/[0.12] bg-[#1C2028] px-4 py-2.5 text-sm text-[#E8EBF0] shadow-lg"
        >
          <Check className="h-4 w-4 text-[#E5A93C]" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
