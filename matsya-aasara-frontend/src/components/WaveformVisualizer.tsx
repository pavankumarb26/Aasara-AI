import { useEffect, useRef } from 'react';

interface WaveformVisualizerProps {
  analyser: AnalyserNode | null;
  active: boolean;
  barCount?: number;
}

export function WaveformVisualizer({
  analyser,
  active,
  barCount = 18,
}: WaveformVisualizerProps) {
  const barsRef = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    if (!active || !analyser) return;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    let rafId = 0;

    const render = () => {
      analyser.getByteFrequencyData(dataArray);
      const step = Math.max(1, Math.floor(dataArray.length / barCount));

      for (let i = 0; i < barCount; i++) {
        const bar = barsRef.current[i];
        if (!bar) continue;
        const value = dataArray[i * step] || 0;
        const scale = Math.max(0.22, Math.min(1, value / 180));
        bar.style.transform = `scaleY(${scale.toFixed(2)})`;
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [active, analyser, barCount]);

  return (
    <div className="flex h-10 items-center justify-center gap-1" aria-hidden="true">
      {Array.from({ length: barCount }).map((_, idx) => (
        <span
          key={idx}
          ref={(el) => {
            barsRef.current[idx] = el;
          }}
          className={`w-1 rounded-full transition-colors duration-200 ${
            active
              ? analyser
                ? 'h-8 bg-teal-500'
                : 'h-8 bg-teal-500 animate-wave-bar'
              : 'h-3 bg-slate-300'
          }`}
          style={
            active && !analyser
              ? { animationDelay: `${(idx % 6) * 0.12}s` }
              : undefined
          }
        />
      ))}
    </div>
  );
}
