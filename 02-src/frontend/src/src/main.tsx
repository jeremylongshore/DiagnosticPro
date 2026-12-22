import { acquisitionSource } from "./lib/acquisition";
import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

acquisitionSource();

createRoot(document.getElementById("root")!).render(<App />);
