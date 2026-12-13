import { signal } from "@preact/signals";
import { useState } from "preact/hooks";

const dismissalKey = "xmit-install-suggestion-dismissed";

interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

const android = /Android/.test(navigator.userAgent);
const appleMobile =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installPrompt = signal<InstallPrompt | null>(null);
const installed = signal(false);

if (android) {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt.value = event as InstallPrompt;
  });
  window.addEventListener("appinstalled", () => {
    installed.value = true;
    installPrompt.value = null;
  });
}

function shouldSuggestInstallation() {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator && navigator.standalone === true);
  if ((!appleMobile && !android) || standalone) return false;
  try {
    return localStorage.getItem(dismissalKey) !== "true";
  } catch {
    return true;
  }
}

export function InstallSuggestion() {
  const [visible, setVisible] = useState(shouldSuggestInstallation);
  if (!visible || installed.value) return null;

  const prompt = installPrompt.value;

  async function install() {
    if (!prompt) return;
    installPrompt.value = null;
    try {
      const { outcome } = await prompt.prompt();
      if (outcome === "accepted") installed.value = true;
    } catch {
      // Keep the browser menu instructions available if prompting fails.
    }
  }

  function dismiss() {
    setVisible(false);
    try {
      localStorage.setItem(dismissalKey, "true");
    } catch {
      // The suggestion can still be dismissed when storage is restricted.
    }
  }

  return (
    <aside class="install-suggestion" aria-label="Install xmit">
      <img src="/icons/xmit-192.png" width="40" height="40" alt="" />
      <div>
        <strong>Install xmit</strong>
        {prompt ? (
          <button type="button" class="install-action" onClick={install}>
            Install app
          </button>
        ) : appleMobile ? (
          <p>
            In Safari, tap <strong>Share</strong>, then{" "}
            <strong>Add to Home Screen</strong>. Keep{" "}
            <strong>Open as Web App</strong> on if it appears, then tap{" "}
            <strong>Add</strong>.
          </p>
        ) : (
          <p>
            In Chrome, open the menu and choose{" "}
            <strong>Install and create shortcut</strong>, then{" "}
            <strong>Install</strong>.
          </p>
        )}
      </div>
      <button
        type="button"
        aria-label="Dismiss install suggestion"
        onClick={dismiss}
      >
        <span aria-hidden="true">×</span>
      </button>
    </aside>
  );
}
