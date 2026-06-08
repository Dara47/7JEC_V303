import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((registration) => {
        console.log('SW registered:', registration.scope);
      })
      .catch((error) => {
        console.log('SW registration failed:', error);
      });

    // When a new SW takes control (after skipWaiting), reload the page
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      window.location.reload();
    });

    // Also listen for postMessage from SW (catches old clients that don't have controllerchange listener yet)
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'SW_UPDATED') {
        window.location.reload();
      }
    });
  });
}

createRoot(document.getElementById("root")!).render(<App />);
