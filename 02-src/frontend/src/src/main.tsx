import { acquisitionSource } from "./lib/acquisition";
import React from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import App, { preloadPage } from "./App.tsx";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/syne/wght.css";
import "./index.css";

acquisitionSource();

const root = document.getElementById("root")!;
const show = () => {
  // One step, so the page never goes blank or loses its scroll position.
  flushSync(() => createRoot(root).render(<App />));
  // A button tapped on the ready-made page, before the app could answer it.
  const { earlyTap } = window as { earlyTap?: number };
  if (earlyTap !== undefined) requestAnimationFrame(() => root.querySelectorAll("button")[earlyTap]?.click());
  document.documentElement.dataset.app = "ready";
};
// Keep the ready-made page on screen until the app can draw the same page.
if (root.hasChildNodes()) preloadPage(window.location.pathname).then(show, show);
else show();
