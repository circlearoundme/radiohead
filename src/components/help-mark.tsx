export function HelpMark({ text }: { text: string }) {
  return (
    <span className="group relative inline-flex align-baseline">
      <button
        type="button"
        aria-label={text}
        className="flex size-4 translate-y-[-1px] items-center justify-center rounded-full border border-border bg-surface font-label text-[10px] leading-none text-muted-foreground transition-colors duration-300 hover:border-accent hover:text-accent-ink"
      >
        ?
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-0 z-30 mb-2 w-56 max-w-[min(14rem,calc(100vw-2.5rem))] translate-y-1 border border-border bg-foreground p-2.5 text-[11px] leading-snug text-background opacity-0 shadow-lg transition-[opacity,translate] duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100"
      >
        {text}
      </span>
    </span>
  );
}
