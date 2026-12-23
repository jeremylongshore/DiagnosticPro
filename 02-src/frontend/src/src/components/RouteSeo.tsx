import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { metadataForPath } from "@/lib/routeMetadata";

const SITE_URL = "https://diagnosticpro.io";

function upsertMeta(name: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!element) {
    element = document.createElement("meta");
    element.name = name;
    document.head.appendChild(element);
  }
  element.content = content;
}

function upsertCanonical(href: string) {
  let element = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!element) {
    element = document.createElement("link");
    element.rel = "canonical";
    document.head.appendChild(element);
  }
  element.href = href;
}

export const RouteSeo = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    let active = true;
    function apply(metadata: ReturnType<typeof metadataForPath>) {
      if (!active) return;
      document.title = metadata.title;
      upsertMeta("description", metadata.description);
      upsertMeta("robots", metadata.robots);
      upsertCanonical(SITE_URL + metadata.canonicalPath);
    }
    if (/^\/questions(?:\/|$)/.test(pathname)) {
      void import("@/lib/repairQuestions").then(({ questionMetadata }) => apply(questionMetadata(pathname)));
    } else {
      apply(metadataForPath(pathname));
    }
    return () => { active = false; };
  }, [pathname]);

  return null;
};
