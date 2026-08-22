import { useEffect, useState } from "react";
import logoMark from "@/assets/logo-mark.png";

const links = [
  { label: "How it works", href: "#how-it-works" },
  { label: "Why PaidSheet", href: "#why" },
  { label: "Features", href: "#features" },
  { label: "For Students", href: "#students" },
  { label: "FAQ", href: "#faq" },
];

export function Nav() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-500 ${
        scrolled ? "border-b border-hairline bg-background/80 backdrop-blur-xl" : ""
      }`}
    >
      <nav className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-6 py-4">
        <a href="#top" className="flex min-w-0 items-center gap-2.5">
          <img
            src={logoMark}
            alt="PaidSheet logo"
            width={28}
            height={28}
            className="h-7 w-7 shrink-0 rounded-lg"
          />
          <span className="truncate text-[0.95rem] font-extrabold tracking-tight text-foreground">
            PaidSheet
          </span>
        </a>
        <div className="flex items-center gap-8">
          <ul className="hidden items-center gap-8 lg:flex">
            {links.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  className="text-[0.82rem] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <a
            href="#get-started"
            className="rounded-full bg-primary px-4 py-2 text-[0.82rem] font-medium text-primary-foreground transition-opacity hover:opacity-85"
          >
            Get Started →
          </a>
        </div>
      </nav>
    </header>
  );
}
