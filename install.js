// Lets people keep the game on their phone or computer and play it offline.

let installPrompt = null;

// The button shows only before a game, and only where the browser can install.
function renderInstall() {
  byId("install").hidden = !installPrompt || started;
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  renderInstall();
});

window.addEventListener("appinstalled", () => {
  installPrompt = null;
  renderInstall();
});

byId("install").addEventListener("click", async () => {
  const prompt = installPrompt;
  installPrompt = null;
  await prompt?.prompt();
  renderInstall();
});

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => {
    // The game still works online.
  });
}

renderInstall();
