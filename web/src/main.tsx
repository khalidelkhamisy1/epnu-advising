import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Analytics, type BeforeSendEvent } from "@vercel/analytics/react";
import App from "./App";
import "./styles.css";
import { registerServiceWorker } from "./push";

registerServiceWorker();

// Vercel Web Analytics (owner, 2026-11-16): page views only. Student IDs and thread numbers never leave the site:
// they are replaced with placeholders, and query strings and fragments are dropped.
function redact(event: BeforeSendEvent): BeforeSendEvent {
  const u = new URL(event.url);
  const path = u.pathname
    .replace(/^\/thread\/[^/]+/, "/thread/[id]")
    .replace(/^\/group\/[^/]+/, "/group/[student]");
  return { ...event, url: `${u.origin}${path}` };
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <Analytics beforeSend={redact} />
  </StrictMode>,
);
