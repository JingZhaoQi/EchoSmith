// Segmented tab switch whose thumb glides on a spring and stretches with its speed like a droplet
// (volume-preserving: scaleX grows with |v|, scaleY = 1/sqrt(scaleX)). Resizing just moves it.
import { useEffect, useLayoutEffect, useRef } from "react";
import { motion, animate, useMotionValue, useReducedMotion, useTransform, useVelocity } from "framer-motion";

interface SegmentedTabsProps<K extends string> {
  tabs: Array<{ key: K; label: string }>;
  value: K;
  onChange(key: K): void;
}

const SPRING = { type: "spring", stiffness: 420, damping: 26 } as const; // slight overshoot, settles < 0.35s
const MAX_STRETCH = 0.22;

export function SegmentedTabs<K extends string>({ tabs, value, onChange }: SegmentedTabsProps<K>): JSX.Element {
  const listRef = useRef<HTMLDivElement | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;
  const x = useMotionValue(0);
  const width = useMotionValue(0);
  const velocity = useVelocity(x);
  const scaleX = useTransform(velocity, (v) => 1 + Math.min(MAX_STRETCH, Math.abs(v) * 0.00045));
  const scaleY = useTransform(scaleX, (s) => 1 / Math.sqrt(s));
  const reduceMotion = useReducedMotion();
  const placed = useRef(false);

  const target = () => listRef.current?.querySelector<HTMLElement>(`[data-key="${valueRef.current}"]`) ?? null;

  // Value change: glide (first placement and reduced motion: jump).
  useLayoutEffect(() => {
    const button = target();
    if (!button) return;
    width.jump(button.offsetWidth);
    if (placed.current && !reduceMotion) void animate(x, button.offsetLeft, SPRING);
    else x.jump(button.offsetLeft);
    placed.current = true;
  }, [value, x, width, reduceMotion]);

  // Resize (sidebar drag, window): follow at once, but never cut a glide short.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const observer = new ResizeObserver(() => {
      const button = target();
      if (!button) return;
      width.jump(button.offsetWidth);
      if (!x.isAnimating()) x.jump(button.offsetLeft);
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [x, width]);

  return (
    <div ref={listRef} role="tablist" className="lg-track relative flex flex-shrink-0 rounded-2xl p-1">
      <motion.div
        aria-hidden
        className="lg-rim lg-thumb absolute bottom-1 left-0 top-1 rounded-xl"
        style={{ x, width, scaleX, scaleY }}
      />
      {tabs.map(({ key, label }) => (
        <button
          key={key}
          data-key={key}
          role="tab"
          aria-selected={value === key}
          onClick={() => onChange(key)}
          className={`relative z-10 flex-1 rounded-xl px-4 py-2 text-sm font-medium transition-colors duration-base ease-fluid ${
            value === key
              ? "text-slate-950 dark:text-white"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
