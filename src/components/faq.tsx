export function Faq({
  faq,
}: {
  faq: readonly { readonly q: string; readonly a: string }[];
}) {
  return (
    <div className="rounded-card border border-border bg-surface">
      {faq.map((f) => (
        <details key={f.q} className="group border-b border-border last:border-b-0">
          <summary className="flex cursor-pointer items-center justify-between gap-4 p-5 text-sm font-medium transition-colors duration-200 hover:text-accent-ink">
            {f.q}
            <span className="text-accent-ink transition-transform duration-300 group-open:rotate-45">
              +
            </span>
          </summary>
          <p className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground">
            {f.a}
          </p>
        </details>
      ))}
    </div>
  );
}
