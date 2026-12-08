"use client";

import { useRef, useSyncExternalStore } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";

const noopSubscribe = () => () => {};
const getTrue = () => true;
const getFalse = () => false;

// True only after hydration on the client. Server render and the
// pre-hydration paint see false, so the content stays fully visible until
// JavaScript takes over -- no state-in-effect, no hydration mismatch.
function useMounted() {
  return useSyncExternalStore(noopSubscribe, getTrue, getFalse);
}

// Guarantee timer as a tiny external store: flips to true 1.6 s after the
// first client mount, so content can never be left invisible even if the
// IntersectionObserver never fires (hydration failures, observer quirks).
const guaranteeListeners = new Set<() => void>();
let guaranteeTimer: ReturnType<typeof setTimeout> | null = null;
let guaranteeValue = false;

function subscribeGuarantee(callback: () => void) {
  guaranteeListeners.add(callback);
  if (!guaranteeTimer) {
    guaranteeTimer = setTimeout(() => {
      guaranteeValue = true;
      guaranteeListeners.forEach((l) => l());
    }, 1600);
  }
  return () => guaranteeListeners.delete(callback);
}

function useGuaranteed() {
  return useSyncExternalStore(
    subscribeGuarantee,
    () => guaranteeValue,
    getFalse,
  );
}

export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const mounted = useMounted();
  const guaranteed = useGuaranteed();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });

  if (reduced) return <div className={className}>{children}</div>;

  // Server render and pre-hydration paint: fully visible. If hydration
  // never completes, the page stays readable instead of stuck at opacity 0.
  const shown = !mounted || guaranteed || inView;

  return (
    <motion.div
      ref={ref}
      className={className ? `motion-managed ${className}` : "motion-managed"}
      initial={false}
      animate={shown ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
      transition={{ duration: 0.7, delay, ease: [0.21, 0.47, 0.32, 0.98] }}
    >
      {children}
    </motion.div>
  );
}
