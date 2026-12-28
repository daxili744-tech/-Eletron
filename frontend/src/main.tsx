import React from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { FirstAidKit } from "@phosphor-icons/react";
import App from "./App";
import "./styles.css";
// Favicon is sourced from the same MIT-licensed icon library as the UI.
const favicon = document.createElement("link");
favicon.rel = "icon";
favicon.href =
  "data:image/svg+xml," +
  encodeURIComponent(
    renderToStaticMarkup(<FirstAidKit color="#352C35" weight="bold" />),
  );
document.head.appendChild(favicon);
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
