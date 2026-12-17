import { Activity, ArrowUp } from "lucide-react";
import "../styles/footer.css";

const groups = [
  ["Product", [
    ["Start diagnosis", "#diagnostic-form"], ["How it works", "#how-it-works"],
    ["Sample reports", "#examples"], ["Pricing", "#pricing"], ["Shop worksheet", "/shops/"],
  ]],
  ["Company", [
    ["About", "/about"], ["Our team", "https://intentsolutions.io/about/#team"],
    ["intentsolutions.io", "https://intentsolutions.io"], ["GitHub", "https://github.com/jeremylongshore"],
  ]],
  ["Legal", [
    ["Terms", "/terms"], ["Privacy", "/privacy"], ["Acceptable use", "/acceptable-use"],
  ]],
] as const;

export default function Footer({ localSections = false }: { localSections?: boolean }) {
  return (
    <footer className="garage-footer">
      <div>
        <div className="footer-main">
          <div>
            <a className="footer-brand" href="/"><Activity aria-hidden />Diagnostic<span>Pro</span></a>
            <p>AI repair estimates and second opinions for equipment owners. Built by Intent Solutions.</p>
            <a href="mailto:support@diagnosticpro.io">support@diagnosticpro.io</a>
          </div>
          <nav aria-label="Footer">
            {groups.map(([name, links]) => (
              <div key={name}>
                <strong>{name}</strong>
                {links.map(([label, url]) => (
                  <a key={url} href={!localSections && url.startsWith("#") ? "/" + url : url}>{label}</a>
                ))}
              </div>
            ))}
          </nav>
        </div>
        <div className="footer-end">
          <p>© {new Date().getFullYear()} intentsolutions.io LLC. All rights reserved.</p>
          <a href="https://startaitools.com/deployment-thesis/">Engineering, evidence, and practical knowledge</a>
          <a href="#root">Back to top <ArrowUp size={16} aria-hidden /></a>
        </div>
      </div>
    </footer>
  );
}
