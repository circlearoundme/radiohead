"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";

export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const inView = useInView(ref, { once: true, margin: "-80px" });

  // Guarantee: even if the IntersectionObserver never fires (hydration
  // failures, observer quirks), content is never left invisible forever.
  const [guaranteed, setGuaranteed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGuaranteed(true), 1600);
    return () => clearTimeout(t);
  }, []);

  // The hidden state only exists once JS is alive. Server render and the
  // pre-hydration paint are fully visible, so a hydration failure can
  // never leave the page stuck at opacity 0.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (reduced) return <div className={className}>{children}</div>;

  // Server render and pre-hydration paint: fully visible. If hydration
  // never completes, the page stays readable instead of stuck at opacity 0.
  const shown = !mounted || inView || guaranteed;

  return (
    <motion.div
      ref={ref}
      className={className}
      initial={false}
      animate={shown ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
      transition={{ duration: 0.7, delay, ease: [0.21, 0.47, 0.32, 0.98] }}
    >
      {children}
    </motion.div>
  );
}
