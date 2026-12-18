import { useRef, useState } from "react";
import { Activity, Menu, X } from "lucide-react";
import IntentPartner from "./IntentPartner";

const scrollToForm = () => {
  if (!document.getElementById("diagnostic-form")) {
    window.location.assign("/#diagnostic-form-flash");
    return;
  }
  document.getElementById("diagnostic-form")?.scrollIntoView();
};

interface HeaderProps {
  /** The homepage sets the partner credential inside its hero instead of as a band. */
  showPartner?: boolean;
  localSections?: boolean;
}

const Header = ({ showPartner = true, localSections = false }: HeaderProps) => {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const home = localSections ? "" : "/";
  return (
    <>
      <header className="relative lg:sticky top-0 z-50 w-full border-b border-border/80 bg-background"
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
        onKeyDown={event => {
          if (open && event.key === "Escape") {
            setOpen(false);
            trigger.current?.focus();
          }
        }}>
        <div className="w-[91%] max-w-[1280px] mx-auto h-14 lg:h-16 flex items-center justify-between gap-1">
          <a href="/" className="flex items-center shrink-0">
            <Activity aria-hidden className="text-primary mr-2 hidden min-[370px]:block" />
            <span className="font-display text-base md:text-lg font-bold tracking-tight text-foreground">
              Diagnostic
            </span>
            <span className="font-display text-base md:text-lg font-bold tracking-tight text-primary">
              Pro
            </span>
          </a>

          <button type="button" ref={trigger} aria-expanded={open} aria-controls="site-links"
            className="lg:hidden grid place-items-center order-last w-11 h-11" aria-label="Navigation"
            onClick={() => setOpen(!open)}>
            {open ? <X /> : <Menu />}
          </button>
          <nav id="site-links" aria-label="Main" onClick={() => setOpen(false)}
            className={`${open ? "flex" : "hidden"} flex-col absolute top-full inset-x-0 bg-background border-b px-[4.5%] pb-3 lg:p-0 lg:border-none lg:static lg:flex lg:flex-row lg:items-center lg:gap-6`}>
            <a
              href={`${home}#diagnostic-form`}
              className="inline-flex min-h-11 items-center text-[0.8125rem] text-muted-foreground hover:text-foreground active:text-primary transition-colors duration-200"
            >
              Diagnosis
            </a>
            <a
              href={`${home}#how-it-works`}
              className="inline-flex min-h-11 items-center text-[0.8125rem] text-muted-foreground hover:text-foreground active:text-primary transition-colors duration-200"
            >
              How it works
            </a>
            <a
              href="/shops/" className="inline-flex min-h-11 items-center text-[0.8125rem] text-muted-foreground hover:text-foreground"
            >
              Shop worksheet
            </a>
            <a
              href={`${home}#pricing`}
              className="inline-flex min-h-11 items-center text-[0.8125rem] text-muted-foreground hover:text-foreground active:text-primary transition-colors duration-200"
            >
              Pricing
            </a>
            <a
              href="/about"
              className="inline-flex min-h-11 items-center text-[0.8125rem] text-muted-foreground hover:text-foreground active:text-primary transition-colors duration-200"
            >
              About
            </a>
          </nav>

          {/* Quiet utility control — price lives in hero/pricing, not the nav */}
          <button
            type="button"
            onClick={() => { setOpen(false); scrollToForm(); }}
            className="inline-flex h-11 items-center rounded-md bg-foreground text-background px-2 sm:px-4 ml-auto lg:ml-0 text-[0.8125rem] font-medium shadow-none transition-colors duration-200 hover:bg-primary active:bg-primary-active cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {localSections ? "Get started" : "Start diagnosis"}
          </button>
        </div>
      </header>
      {showPartner && <IntentPartner />}
    </>
  );
};

export default Header;
