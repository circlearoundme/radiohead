import Link from "next/link";

export const metadata = { title: "Transition test" };

export default function TransitionTestPage() {
  return (
    <main className="p-10">
      <Link
        href="#"
        className="group relative flex flex-col overflow-hidden rounded-card border border-border bg-surface p-8 transition-[translate,transform,border-color,box-shadow,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:shadow-[0_18px_36px_-18px_rgba(20,18,14,0.18)]"
      >
        card probe
      </Link>
      <div className="mt-8 grid grid-cols-[70px_1fr] items-baseline gap-6 border-t border-border py-7 transition-[padding,background-color] duration-500 ease-out hover:pl-3">
        row probe
      </div>
    </main>
  );
}
