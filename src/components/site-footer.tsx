import Link from "next/link";
import type { Dict } from "@/i18n/en";

export function SiteFooter({ dict }: { dict: Dict }) {
  const links = [
    ["/samples", dict.content.footer.samples],
    ["/templates", dict.content.footer.templates],
    ["/legal/imprint", dict.content.footer.imprint],
    ["/legal/privacy", dict.content.footer.privacy],
    ["/legal/terms", dict.content.footer.terms],
  ] as const;

  return (
    <footer className="mt-16 border-t border-border py-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
        <span>
          Print<span className="text-accent-ink">Hub</span>
        </span>
        {links.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="link-sweep min-h-11 flex items-center transition-colors duration-300 hover:text-foreground"
          >
            {label}
          </Link>
        ))}
      </div>
    </footer>
  );
}
