import {Download, Loader2, RefreshCw} from 'lucide-react';
import type {
  DisplayMode,
  InspectorTab,
  MovieScene,
  SubtitleColorPreset,
  SubtitleSettings,
} from '../types';
import {SUPPORTED_LANGUAGES} from '../data/movies';
import {formatTimecode, getLanguageByCode, isRtlLanguage} from '../utils/subtitles';

interface InspectorPanelProps {
  tab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  settings: SubtitleSettings;
  onUpdateSettings: (patch: Partial<SubtitleSettings>) => void;
  scene: MovieScene;
  translatedLines: string[];
  activeCueIndex: number;
  onJumpToCue: (index: number) => void;
  isTranslating: boolean;
  onRetranslateScene: () => void;
  onExportSrt: () => void;
}

const DISPLAY_MODES: Array<{id: DisplayMode; label: string}> = [
  {id: 'translated', label: 'Translated'},
  {id: 'dual', label: 'Dual'},
  {id: 'original', label: 'Original'},
];

const COLOR_PRESETS: Array<{id: SubtitleColorPreset; label: string; hex: string}> = [
  {id: 'white', label: 'White', hex: '#FFFFFF'},
  {id: 'amber', label: 'Cinema Yellow', hex: '#F6D365'},
  {id: 'ice', label: 'Soft Cyan', hex: '#A5F3FC'},
];

export function InspectorPanel({
  tab,
  onChangeTab,
  settings,
  onUpdateSettings,
  scene,
  translatedLines,
  activeCueIndex,
  onJumpToCue,
  isTranslating,
  onRetranslateScene,
  onExportSrt,
}: InspectorPanelProps) {
  const targetLang = getLanguageByCode(settings.targetLang);
  const rtl = isRtlLanguage(settings.targetLang);

  return (
    <aside className="flex flex-col rounded-lg border border-white/[0.08] bg-[#15181E] lg:sticky lg:top-[76px] lg:max-h-[calc(100vh-96px)]">
      {/* Segmented Inspector Tabs */}
      <div className="border-b border-white/[0.08] p-3">
        <div
          className="grid grid-cols-3 gap-1 rounded-md bg-[#0D0F12] p-1"
          role="tablist"
          aria-label="Subtitle inspector panels"
        >
          {(
            [
              {id: 'controls', label: 'Controls'},
              {id: 'transcript', label: 'Transcript'},
              {id: 'popup', label: 'Popup'},
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeTab(item.id)}
                className={`rounded-[5px] px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] ${
                  active
                    ? 'bg-[#1C2028] text-[#E8EBF0]'
                    : 'text-[#9AA3B2] hover:text-[#E8EBF0]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body */}
      <div className="cinema-scroll flex-1 overflow-y-auto p-4 sm:p-5">
        {tab === 'controls' && (
          <div className="flex flex-col gap-5">
            {/* Native language selector */}
            <div className="flex flex-col gap-2">
              <label htmlFor="native-language-select" className="text-xs font-medium text-[#9AA3B2]">
                Native subtitle language
              </label>
              <select
                id="native-language-select"
                value={settings.targetLang}
                onChange={(e) => onUpdateSettings({targetLang: e.target.value})}
                className="w-full rounded-md border border-white/[0.12] bg-[#0D0F12] px-3 py-2.5 text-sm text-[#E8EBF0] focus:border-[#E5A93C] focus:outline-none focus:ring-1 focus:ring-[#E5A93C]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.nativeName})
                  </option>
                ))}
              </select>
            </div>

            {/* Display mode */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-[#9AA3B2]">Subtitle display mode</span>
              <div className="grid grid-cols-3 gap-1 rounded-md border border-white/[0.08] bg-[#0D0F12] p-1">
                {DISPLAY_MODES.map((mode) => {
                  const active = settings.displayMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onUpdateSettings({displayMode: mode.id})}
                      aria-pressed={active}
                      className={`rounded-[5px] py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] ${
                        active
                          ? 'bg-[#E5A93C] font-semibold text-[#0D0F12]'
                          : 'text-[#9AA3B2] hover:text-[#E8EBF0]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-px bg-white/[0.08]" />

            {/* Style sliders */}
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="font-size-slider" className="font-medium text-[#9AA3B2]">
                    Font size
                  </label>
                  <span className="font-mono tabular-nums text-[#E8EBF0]">{settings.fontSize}px</span>
                </div>
                <input
                  id="font-size-slider"
                  type="range"
                  min={14}
                  max={32}
                  step={1}
                  value={settings.fontSize}
                  onChange={(e) => onUpdateSettings({fontSize: Number(e.target.value)})}
                  className="studio-slider w-full"
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="bg-opacity-slider" className="font-medium text-[#9AA3B2]">
                    Background opacity
                  </label>
                  <span className="font-mono tabular-nums text-[#E8EBF0]">{settings.bgOpacity}%</span>
                </div>
                <input
                  id="bg-opacity-slider"
                  type="range"
                  min={0}
                  max={90}
                  step={5}
                  value={settings.bgOpacity}
                  onChange={(e) => onUpdateSettings({bgOpacity: Number(e.target.value)})}
                  className="studio-slider w-full"
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="bottom-offset-slider" className="font-medium text-[#9AA3B2]">
                    Bottom position
                  </label>
                  <span className="font-mono tabular-nums text-[#E8EBF0]">{settings.bottomOffset}px</span>
                </div>
                <input
                  id="bottom-offset-slider"
                  type="range"
                  min={68}
                  max={136}
                  step={2}
                  value={settings.bottomOffset}
                  onChange={(e) => onUpdateSettings({bottomOffset: Number(e.target.value)})}
                  className="studio-slider w-full"
                />
              </div>
            </div>

            {/* Color and weight */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-[#9AA3B2]">Subtitle color</span>
                <div className="flex items-center gap-2.5">
                  {COLOR_PRESETS.map((preset) => {
                    const active = settings.colorPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onUpdateSettings({colorPreset: preset.id})}
                        aria-label={`Set subtitle color to ${preset.label}`}
                        aria-pressed={active}
                        className={`h-7 w-7 rounded-full border border-white/20 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] ${
                          active ? 'ring-2 ring-[#E5A93C] ring-offset-2 ring-offset-[#15181E] scale-105' : ''
                        }`}
                        style={{backgroundColor: preset.hex}}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-[#9AA3B2]">Weight</span>
                <div className="flex gap-1 rounded-md border border-white/[0.08] bg-[#0D0F12] p-0.5">
                  {(['medium', 'semibold'] as const).map((weight) => (
                    <button
                      key={weight}
                      type="button"
                      onClick={() => onUpdateSettings({fontWeight: weight})}
                      className={`rounded px-2.5 py-1 text-xs capitalize transition-colors cursor-pointer ${
                        settings.fontWeight === weight
                          ? 'bg-[#1C2028] text-[#E8EBF0] font-medium'
                          : 'text-[#9AA3B2] hover:text-[#E8EBF0]'
                      }`}
                    >
                      {weight}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="h-px bg-white/[0.08]" />

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onRetranslateScene}
                disabled={isTranslating}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-white/[0.12] bg-[#1C2028] px-3 py-2.5 text-sm font-medium text-[#E8EBF0] transition-colors hover:border-[#E5A93C]/60 disabled:opacity-55 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
              >
                {isTranslating ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#E5A93C]" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                )}
                {isTranslating
                  ? `Translating to ${targetLang.name}...`
                  : `Translate scene to ${targetLang.name}`}
              </button>

              <p className="text-xs leading-relaxed text-[#9AA3B2]">
                These language and style preferences are pre-configured inside your downloaded Chrome extension defaults.
              </p>
            </div>
          </div>
        )}

        {tab === 'transcript' && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-[#9AA3B2]">
                {scene.cues.length} cues · {targetLang.name}
              </div>
              <button
                type="button"
                onClick={onExportSrt}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#1C2028] px-2.5 py-1.5 text-xs font-medium text-[#E8EBF0] hover:border-[#E5A93C]/60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export .SRT
              </button>
            </div>

            <div className="flex flex-col divide-y divide-white/[0.06]">
              {scene.cues.map((cue, index) => {
                const isActive = index === activeCueIndex;
                const translated = translatedLines[index] ?? '';
                return (
                  <button
                    key={cue.id}
                    type="button"
                    onClick={() => onJumpToCue(index)}
                    className={`flex flex-col gap-1 py-3 px-2.5 text-left transition-colors rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] ${
                      isActive ? 'bg-[#E5A93C]/10' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isActive ? 'text-[#E5A93C] font-medium' : 'text-[#9AA3B2]'
                      }`}
                    >
                      {formatTimecode(cue.startSec)}
                    </span>
                    {isTranslating ? (
                      <div className="h-4 w-4/5 animate-pulse rounded bg-white/10" />
                    ) : (
                      <span
                        dir={rtl ? 'rtl' : 'ltr'}
                        className="text-sm font-medium leading-snug text-[#E8EBF0]"
                      >
                        {translated || 'Not translated yet'}
                      </span>
                    )}
                    <span className="text-xs leading-relaxed text-[#9AA3B2]">{cue.original}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'popup' && (
          <div className="flex flex-col items-center gap-3 py-1">
            <p className="text-center text-xs leading-relaxed text-[#9AA3B2]">
              Live preview of the toolbar popup bundled in your Chrome extension.
            </p>

            {/* Exact 312px extension popup mirror */}
            <div className="w-full max-w-[312px] overflow-hidden rounded-lg border border-white/[0.14] bg-[#0D0F12]">
              <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
                <span className="font-display text-base font-bold tracking-tight text-[#E8EBF0]">
                  SubFlow
                </span>
                <label className="flex items-center gap-2 text-xs text-[#9AA3B2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.enabled}
                    onChange={(e) => onUpdateSettings({enabled: e.target.checked})}
                    className="h-3.5 w-3.5 accent-[#E5A93C]"
                  />
                  Active
                </label>
              </div>

              <div className="flex flex-col gap-3.5 p-4 text-xs">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="popup-lang-select" className="text-[#9AA3B2] font-medium">
                    Native subtitle language
                  </label>
                  <select
                    id="popup-lang-select"
                    value={settings.targetLang}
                    onChange={(e) => onUpdateSettings({targetLang: e.target.value})}
                    className="rounded-md border border-white/[0.12] bg-[#15181E] px-2.5 py-2 text-xs text-[#E8EBF0]"
                  >
                    {SUPPORTED_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.name} ({lang.nativeName})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[#9AA3B2] font-medium">Display mode</span>
                  <div className="grid grid-cols-3 gap-1 rounded-md border border-white/[0.08] bg-[#15181E] p-0.5">
                    {DISPLAY_MODES.map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => onUpdateSettings({displayMode: mode.id})}
                        className={`rounded py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          settings.displayMode === mode.id
                            ? 'bg-[#E5A93C] text-[#0D0F12] font-semibold'
                            : 'text-[#9AA3B2] hover:text-[#E8EBF0]'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#9AA3B2] font-medium">Font size</span>
                    <span className="font-mono tabular-nums text-[#E8EBF0]">{settings.fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Popup font size"
                    min={14}
                    max={32}
                    step={1}
                    value={settings.fontSize}
                    onChange={(e) => onUpdateSettings({fontSize: Number(e.target.value)})}
                    className="studio-slider w-full"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#9AA3B2] font-medium">Background opacity</span>
                    <span className="font-mono tabular-nums text-[#E8EBF0]">{settings.bgOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Popup background opacity"
                    min={0}
                    max={90}
                    step={5}
                    value={settings.bgOpacity}
                    onChange={(e) => onUpdateSettings({bgOpacity: Number(e.target.value)})}
                    className="studio-slider w-full"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[#9AA3B2] font-medium">Subtitle color</span>
                  <div className="flex items-center gap-2.5">
                    {COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onUpdateSettings({colorPreset: preset.id})}
                        aria-label={`Popup color ${preset.label}`}
                        className={`h-6 w-6 rounded-full cursor-pointer ${
                          settings.colorPreset === preset.id
                            ? 'ring-2 ring-[#E5A93C] ring-offset-2 ring-offset-[#0D0F12]'
                            : ''
                        }`}
                        style={{backgroundColor: preset.hex}}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="border-t border-white/[0.08] px-4 py-2.5 text-center text-[11px] text-[#9AA3B2]">
                Shortcuts: Alt+T toggle · Alt+D dual mode
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
