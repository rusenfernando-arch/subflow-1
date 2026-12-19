import {useState} from 'react';
import {
  Captions,
  ChevronLeft,
  ChevronRight,
  Film,
  Loader2,
  Pause,
  Play,
  Send,
} from 'lucide-react';
import type {MovieScene, SubtitleSettings} from '../types';
import {
  formatTimecode,
  getLanguageByCode,
  getSubtitleColorHex,
  isRtlLanguage,
} from '../utils/subtitles';

interface MoviePlayerProps {
  scenes: MovieScene[];
  activeScene: MovieScene;
  onSelectScene: (sceneId: string) => void;
  currentTime: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
  onStepCue: (direction: -1 | 1) => void;
  activeOriginal: string;
  activeTranslated: string;
  settings: SubtitleSettings;
  onToggleEnabled: () => void;
  isTranslating: boolean;
  translationError: string | null;
  onTranslateCustomLine: (line: string) => Promise<void>;
  customLineActive: boolean;
  onClearCustomLine: () => void;
}

export function MoviePlayer({
  scenes,
  activeScene,
  onSelectScene,
  currentTime,
  isPlaying,
  onTogglePlay,
  onSeek,
  onStepCue,
  activeOriginal,
  activeTranslated,
  settings,
  onToggleEnabled,
  isTranslating,
  translationError,
  onTranslateCustomLine,
  customLineActive,
  onClearCustomLine,
}: MoviePlayerProps) {
  const [customInput, setCustomInput] = useState('');
  const [submittingCustom, setSubmittingCustom] = useState(false);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  const targetLang = getLanguageByCode(settings.targetLang);
  const rtl = isRtlLanguage(settings.targetLang);
  const fgColor = getSubtitleColorHex(settings.colorPreset);
  const bgAlpha = Math.max(0, Math.min(1, settings.bgOpacity / 100));
  const progressPct = activeScene.durationSec > 0
    ? Math.min(100, Math.max(0, (currentTime / activeScene.durationSec) * 100))
    : 0;

  async function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = customInput.trim();
    if (!trimmed) return;
    setSubmittingCustom(true);
    try {
      await onTranslateCustomLine(trimmed);
      setCustomInput('');
    } finally {
      setSubmittingCustom(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* 16:9 YouTube cinema player viewport */}
      <div
        className="relative aspect-video w-full overflow-hidden rounded-lg border border-white/[0.08] bg-[#08090C] select-none"
        data-testid="movie-player-viewport"
      >
        {!imgErrors[activeScene.id] ? (
          <img
            src={activeScene.stillUrl}
            alt={`Film frame from ${activeScene.title}`}
            referrerPolicy="no-referrer"
            onError={() => setImgErrors((prev) => ({...prev, [activeScene.id]: true}))}
            className="h-full w-full object-cover transition-opacity duration-200"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#15181E] via-[#101319] to-[#08090C] text-[#9AA3B2]">
            <Film className="h-10 w-10 opacity-60" aria-hidden="true" />
            <span className="font-display text-lg text-[#E8EBF0]">{activeScene.title}</span>
          </div>
        )}

        {/* Measured bottom scrim for subtitle and control legibility */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/90 via-black/45 to-transparent"
          aria-hidden="true"
        />

        {/* Live Subtitle Overlay mirroring content.js + content.css */}
        {settings.enabled && (
          <div
            className="subflow-stage-overlay pointer-events-none absolute inset-x-0 flex flex-col items-center gap-1 sm:gap-1.5 px-3 sm:px-8 text-center transition-opacity duration-150"
            style={{'--sf-bottom': `${settings.bottomOffset}px`} as React.CSSProperties}
            aria-live="polite"
            data-testid="subtitle-overlay"
          >
            {settings.displayMode !== 'original' && (isTranslating ? (
              <div
                className="inline-flex items-center gap-2 rounded-md px-3 py-1 text-xs sm:text-sm text-[#E8EBF0]"
                style={{backgroundColor: `rgba(10, 12, 16, ${Math.max(0.6, bgAlpha).toFixed(2)})`}}
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5A93C]" aria-hidden="true" />
                <span>Translating to {targetLang.name}...</span>
              </div>
            ) : activeTranslated ? (
              <p
                dir={rtl ? 'rtl' : 'ltr'}
                data-testid="subtitle-translated"
                className={`subflow-stage-translated max-w-[92%] rounded-md px-3 sm:px-3.5 py-0.5 sm:py-1 leading-snug tracking-[0.01em] ${
                  settings.fontWeight === 'medium' ? 'font-medium' : 'font-semibold'
                }`}
                style={
                  {
                    '--sf-size': `${settings.fontSize}px`,
                    color: fgColor,
                    backgroundColor: `rgba(10, 12, 16, ${bgAlpha.toFixed(2)})`,
                    textShadow: '0 2px 6px rgba(0, 0, 0, 0.85)',
                  } as React.CSSProperties
                }
              >
                {activeTranslated}
              </p>
            ) : null)}

            {(settings.displayMode === 'dual' || settings.displayMode === 'original') &&
              activeOriginal && (
                <p
                  data-testid="subtitle-original"
                  className="subflow-stage-original max-w-[90%] rounded-md px-2.5 sm:px-3 py-0.5 font-normal leading-snug text-[#E8EBF0]/90"
                  style={
                    {
                      '--sf-size-orig': `${Math.max(12, Math.round(settings.fontSize * 0.68))}px`,
                      backgroundColor: `rgba(10, 12, 16, ${(bgAlpha * 0.85).toFixed(2)})`,
                      textShadow: '0 1px 4px rgba(0, 0, 0, 0.85)',
                    } as React.CSSProperties
                  }
                >
                  {activeOriginal}
                </p>
              )}
          </div>
        )}

        {/* YouTube-style bottom playback bar */}
        <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col gap-1 px-3 pb-2.5 pt-2 sm:px-4">
          <div className="relative flex h-4 items-center">
            <div className="pointer-events-none h-1 w-full overflow-hidden rounded-full bg-white/25">
              <div
                className="h-full bg-[#E5A93C]"
                style={{width: `${progressPct}%`}}
              />
            </div>
            <input
              type="range"
              aria-label="Playback timeline"
              min={0}
              max={activeScene.durationSec}
              step={0.1}
              value={currentTime}
              onChange={(e) => onSeek(Number(e.target.value))}
              className="player-scrubber absolute inset-0 w-full"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[#E8EBF0]">
            <div className="flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/15 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4 fill-current ml-0.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => onStepCue(-1)}
                aria-label="Previous caption cue"
                className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/15 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onStepCue(1)}
                aria-label="Next caption cue"
                className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/15 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <span className="ml-1 font-mono text-xs tabular-nums text-[#E8EBF0]/90">
                {formatTimecode(currentTime)} / {formatTimecode(activeScene.durationSec)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleEnabled}
                aria-label={settings.enabled ? 'Hide translated captions' : 'Show translated captions'}
                aria-pressed={settings.enabled}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] ${
                  settings.enabled
                    ? 'bg-white/15 text-[#F6D365]'
                    : 'text-[#E8EBF0]/70 hover:bg-white/10 hover:text-[#E8EBF0]'
                }`}
              >
                <Captions className="h-4 w-4" aria-hidden="true" />
                <span className="whitespace-nowrap">{targetLang.code.toUpperCase()}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Movie title and unboxed metadata */}
      <div className="flex flex-col gap-1 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#E8EBF0] text-balance">
            {activeScene.title}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#9AA3B2]">
            <span>{activeScene.channelName}</span>
            <span aria-hidden="true">·</span>
            <span>{activeScene.genre}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{activeScene.year}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{activeScene.viewsLabel}</span>
          </div>
        </div>

        {customLineActive && (
          <button
            type="button"
            onClick={onClearCustomLine}
            className="self-start sm:self-auto text-xs font-medium text-[#E5A93C] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Return to movie cues
          </button>
        )}
      </div>

      {translationError && (
        <div
          role="alert"
          className="rounded-md border border-[#DC2626]/40 bg-[#DC2626]/10 px-4 py-2.5 text-sm text-[#FCA5A5]"
        >
          {translationError}
        </div>
      )}

      {/* Custom live caption test form */}
      <form onSubmit={handleCustomSubmit} className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="custom-caption-input" className="sr-only">
          Test a custom movie dialogue line
        </label>
        <input
          id="custom-caption-input"
          type="text"
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          placeholder={`Type any dialogue line to translate live into ${targetLang.name}...`}
          className="flex-1 rounded-md border border-white/[0.1] bg-[#15181E] px-3.5 py-2.5 text-sm text-[#E8EBF0] placeholder:text-[#9AA3B2]/60 focus:border-[#E5A93C] focus:outline-none focus:ring-1 focus:ring-[#E5A93C]"
        />
        <button
          type="submit"
          disabled={submittingCustom || !customInput.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-white/[0.12] bg-[#1C2028] px-4 py-2.5 text-sm font-medium text-[#E8EBF0] transition-colors hover:border-[#E5A93C]/60 hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
        >
          {submittingCustom ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-4 w-4" aria-hidden="true" />
          )}
          Translate line
        </button>
      </form>

      {/* Scene selector strip */}
      <div>
        <h2 className="mb-2.5 text-xs font-medium text-[#9AA3B2]">Preview movie scenes</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {scenes.map((scene) => {
            const isSelected = scene.id === activeScene.id;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => onSelectScene(scene.id)}
                className={`group flex flex-col overflow-hidden rounded-lg border text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] ${
                  isSelected
                    ? 'border-[#E5A93C] bg-[#15181E]'
                    : 'border-white/[0.08] bg-[#15181E]/60 hover:border-white/20 hover:bg-[#15181E]'
                }`}
              >
                <div className="aspect-video w-full overflow-hidden bg-[#08090C]">
                  <img
                    src={scene.stillUrl}
                    alt={scene.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="px-3 py-2.5">
                  <div className="truncate text-sm font-medium text-[#E8EBF0]">{scene.title}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#9AA3B2]">
                    <span>{scene.genre}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatTimecode(scene.durationSec)}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
