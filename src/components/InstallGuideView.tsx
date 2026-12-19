import {Download} from 'lucide-react';
import {KEYBOARD_SHORTCUTS} from '../data/movies';

interface InstallGuideViewProps {
  onDownload: () => void;
  downloading: boolean;
}

const STEPS = [
  {
    number: '01',
    title: 'Download and unzip the extension',
    body: 'Choose your preferred native language and subtitle look in the Studio tab, then download the ready-to-load ZIP package and extract it to a permanent folder on your computer.',
  },
  {
    number: '02',
    title: 'Open your browser extension manager',
    body: 'In Google Chrome navigate to chrome://extensions. Edge users can open edge://extensions, and Brave users can open brave://extensions.',
  },
  {
    number: '03',
    title: 'Enable Developer Mode and load unpacked',
    body: 'Toggle Developer mode in the top-right corner, click Load unpacked, and select the extracted SubFlow folder containing manifest.json.',
  },
  {
    number: '04',
    title: 'Watch YouTube movies with native subtitles',
    body: 'Open any YouTube movie, enable YouTube closed captions (CC), and SubFlow automatically replaces or pairs the active line with your native-language translation.',
  },
];

export function InstallGuideView({onDownload, downloading}: InstallGuideViewProps) {
  return (
    <section className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6">
      <div className="mb-10 flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#E8EBF0] text-balance">
            Install SubFlow on Chrome, Edge, Brave, or Arc
          </h1>
          <p className="mt-2 text-sm sm:text-base leading-relaxed text-[#9AA3B2]">
            Load the generated Manifest V3 extension in under a minute. No build step or store wait required.
          </p>
        </div>

        <button
          type="button"
          onClick={onDownload}
          disabled={downloading}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-white/[0.14] bg-[#1C2028] px-4 py-2.5 text-sm font-medium text-[#E8EBF0] transition-colors hover:border-[#E5A93C]/60 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          {downloading ? 'Packaging...' : 'Download Extension'}
        </button>
      </div>

      {/* Numbered installation steps */}
      <div className="mb-12 grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2">
        {STEPS.map((step) => (
          <div key={step.number} className="border-t border-white/[0.08] pt-5">
            <div className="font-mono text-xs font-medium tabular-nums text-[#E5A93C]">
              Step {step.number}
            </div>
            <h2 className="mt-2 font-display text-lg font-semibold text-[#E8EBF0]">
              {step.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#9AA3B2]">{step.body}</p>
          </div>
        ))}
      </div>

      {/* Keyboard shortcuts table */}
      <div className="mb-10">
        <h2 className="mb-4 font-display text-xl font-semibold text-[#E8EBF0]">
          Keyboard Shortcuts on YouTube
        </h2>
        <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#15181E]">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs text-[#9AA3B2]">
                <th className="px-4 py-3 font-medium">Shortcut</th>
                <th className="px-4 py-3 font-medium">Action while watching</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {KEYBOARD_SHORTCUTS.map((item) => (
                <tr key={item.keys} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <kbd className="rounded border border-white/[0.14] bg-[#0D0F12] px-2 py-1 font-mono text-xs text-[#E8EBF0]">
                      {item.keys}
                    </kbd>
                  </td>
                  <td className="px-4 py-3 text-[#E8EBF0]/90">{item.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Practical tips */}
      <div className="border-t border-white/[0.08] pt-6">
        <h2 className="mb-3 font-display text-lg font-semibold text-[#E8EBF0]">
          Tips for movie watching
        </h2>
        <ul className="flex flex-col gap-2.5 text-sm leading-relaxed text-[#9AA3B2]">
          <li>
            Keep YouTube’s native CC button switched on so SubFlow’s observer can capture each spoken dialogue segment in real time.
          </li>
          <li>
            Use Dual mode when learning a language to show your native subtitle above the quieter original dialogue line.
          </li>
          <li>
            Fullscreen mode and Theater mode are fully supported because the overlay attaches directly inside YouTube’s player element.
          </li>
        </ul>
      </div>
    </section>
  );
}
