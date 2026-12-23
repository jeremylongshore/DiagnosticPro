import { Activity, ArrowUp, ChevronDown } from "lucide-react";
import "../styles/footer.css";

export default function Footer({ localSections = false }: { localSections?: boolean }) {
  const home = localSections ? "" : "/";
  return (
    <footer className="garage-footer">
      <div>
        <div className="footer-line">
          <a className="footer-brand" href="/"><Activity aria-hidden />Diagnostic<span>Pro</span></a>
          <a className="footer-support" href="mailto:support@diagnosticpro.io">support@diagnosticpro.io</a>
          <a className="footer-top" href="#root" aria-label="Back to top"><ArrowUp size={18} aria-hidden /></a>
        </div>
        <nav aria-label="Footer">
          <div className="footer-links">
            <a href={home + "#examples"}>Sample reports</a>
            <a href="/shops/">Shop worksheet</a>
            <a href="/about">About</a>
          </div>
          <details>
            <summary>More links <ChevronDown aria-hidden size={16} /></summary>
            <div className="footer-more">
              <a href="/questions/">Car repair questions</a>
              <a href={home + "#diagnostic-form"}>Start diagnosis</a>
              <a href={home + "#how-it-works"}>How it works</a>
              <a href={home + "#pricing"}>Pricing</a>
              <a href="https://intentsolutions.io/about/#team">Our team</a>
              <a href="https://intentsolutions.io">Intent Solutions</a>
              <a href="https://github.com/jeremylongshore">GitHub</a>
              <a href="https://startaitools.com/deployment-thesis/">Engineering, evidence, and practical knowledge</a>
            </div>
          </details>
        </nav>
        <div className="footer-end">
          <p>© {new Date().getFullYear()} intentsolutions.io LLC. All rights reserved.</p>
          <div className="footer-links">
            <a href="/terms">Terms</a>
            <a href="/privacy">Privacy</a>
            <a href="/acceptable-use">Acceptable use</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
