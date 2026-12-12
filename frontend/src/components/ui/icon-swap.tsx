// Swaps one icon for another with a short turn-and-fade, so a state change (copied, dark mode) reads as change.
import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";

export function IconSwap({ id, children }: { id: string; children: ReactNode }): JSX.Element {
  return (
    <span className="inline-grid place-items-center">
      <AnimatePresence initial={false}>
        <motion.span
          key={id}
          className="inline-flex [grid-area:1/1]"
          initial={{ opacity: 0, scale: 0.6, rotate: -45 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={{ opacity: 0, scale: 0.6, rotate: 45 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
