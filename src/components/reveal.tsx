"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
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

// A section fades in as it arrives, and only if it was already below the fold
// when the page mounted.
//
// The version this replaces flipped every reveal to `opacity: 0` the moment it
// hydrated and put them all back on a 1.6s timer, whatever the scroll position.
// So the page flashed its content, went blank, played the whole choreography
// off-screen, and a visitor scrolling down met sections that had already
// finished animating. Deciding at mount instead: an element that is on screen
// now is never hidden (no flash), an element below the fold is hidden while it
// is out of sight and animates when it comes in.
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
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  const [belowFold, setBelowFold] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined") return;
    setBelowFold(el.getBoundingClientRect().top > window.innerHeight);
  }, []);

  if (reduced) return <div className={className}>{children}</div>;

  const hidden = mounted && belowFold && !inView;

  return (
    <motion.div
      ref={ref}
      className={className ? `motion-managed ${className}` : "motion-managed"}
      initial={false}
      animate={hidden ? { opacity: 0, y: 16 } : { opacity: 1, y: 0 }}
      // Hiding is instant and happens off-screen; the entrance is the animation
      // a person actually sees.
      transition={hidden ? { duration: 0 } : { duration: 0.7, delay, ease: [0.21, 0.47, 0.32, 0.98] }}
    >
      {children}
    </motion.div>
  );
}
