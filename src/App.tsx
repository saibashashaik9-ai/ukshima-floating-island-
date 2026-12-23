import { useEffect, useRef, useState } from 'react';
import { createScene, type SceneState } from './scene/createScene';

export default function App() {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<SceneState>({ lanterns: [false, false, false], lighthouse: false });
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const dispose = createScene(ref.current, { onState: setState, onHover: setHover });
    return dispose;
  }, []);

  const lit = state.lanterns.filter(Boolean).length;
  const night = state.lighthouse;

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#1a1233] select-none">
      <div ref={ref} className="absolute inset-0" />

      {/* title */}
      <div className="pointer-events-none absolute left-5 top-5 sm:left-8 sm:top-7 text-white">
        <p className="text-[11px] tracking-[0.35em] uppercase text-white/60">Miniature · Floating Isle</p>
        <h1 className="mt-1 text-3xl sm:text-4xl" style={{ fontFamily: "'Shippori Mincho', 'Hiragino Mincho ProN', serif" }}>
          浮島 <span className="text-white/70 text-xl sm:text-2xl">Ukishima</span>
        </h1>
      </div>

      {/* status */}
      <div className="pointer-events-none absolute right-5 top-5 sm:right-8 sm:top-7 flex flex-col items-end gap-2 text-xs text-white">
        <div className="flex items-center gap-2 rounded-full bg-black/30 px-3.5 py-1.5 backdrop-blur-md ring-1 ring-white/15">
          <span className={`h-2 w-2 rounded-full ${lit ? 'bg-amber-300 shadow-[0_0_10px_2px_rgba(252,211,77,0.8)]' : 'bg-white/30'}`} />
          Lanterns lit <b className="tabular-nums">{lit}/3</b>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-black/30 px-3.5 py-1.5 backdrop-blur-md ring-1 ring-white/15">
          <span className={`h-2 w-2 rounded-full ${night ? 'bg-yellow-200 shadow-[0_0_10px_2px_rgba(254,240,138,0.8)]' : 'bg-white/30'}`} />
          Lighthouse <b>{night ? 'on · starry night' : 'off · dusk'}</b>
        </div>
      </div>

      {/* hover tooltip */}
      <div
        className={`pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 rounded-full bg-black/40 px-4 py-2 text-sm text-white backdrop-blur-md ring-1 ring-white/20 transition-all duration-300 ${
          hover ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'
        }`}
      >
        {hover}
      </div>

      {/* hints */}
      <div className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center px-4">
        <div className="max-w-xl rounded-2xl bg-black/30 px-5 py-3 text-center text-xs sm:text-sm leading-relaxed text-white/85 backdrop-blur-md ring-1 ring-white/15">
          Click the <span className="text-amber-300">stone lanterns</span> to light them and release fireflies ·
          click the <span className="text-rose-300">lighthouse</span> to toggle its beam and the starry night
          <div className="mt-1 text-[11px] text-white/50">Drag to orbit · scroll to zoom</div>
        </div>
      </div>
    </div>
  );
}
