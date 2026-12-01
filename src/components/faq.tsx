const faqs = [
  {
    q: "When is my card actually charged?",
    a: "Never before you approve the proof. Checkout authorizes the amount, and the capture happens only when you approve the production proof. Re-quoted jobs capture the lower amount, and the rest is released automatically.",
  },
  {
    q: "What files can I upload?",
    a: "PDF, TIFF, PNG, JPEG, AI and EPS, up to 500 MB. PDFs are checked in your browser: page size, page count and a page-by-page preview, before anything is sent.",
  },
  {
    q: "How long does an order take?",
    a: "Standard turnaround for most products is a few working days after proof approval. Express multiplies the price by 1.35 and moves you to the front of the queue.",
  },
  {
    q: "Do I need an account to order?",
    a: "No. Guest checkout works. An account gives you order history, live production status and proof approvals in one place.",
  },
  {
    q: "Are the shown prices final?",
    a: "The estimate includes VAT. The server confirms the exact price before you pay, and the prepress check can flag problems before anything prints.",
  },
];

export function Faq() {
  return (
    <div className="rounded-card border border-border bg-surface">
      {faqs.map((f) => (
        <details key={f.q} className="group border-b border-border last:border-b-0">
          <summary className="flex cursor-pointer items-center justify-between gap-4 p-5 text-sm font-medium transition-colors duration-200 hover:text-accent">
            {f.q}
            <span className="font-mono text-accent transition-transform duration-300 group-open:rotate-45">
              +
            </span>
          </summary>
          <p className="px-5 pb-5 text-sm text-muted-foreground">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
