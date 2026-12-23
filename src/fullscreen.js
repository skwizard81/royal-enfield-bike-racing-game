/** Asks phone players to go full screen, with the steps that work in their browser. */
export function offerFullScreen() {
  const box = document.getElementById('fs');
  const text = document.getElementById('fs-text');
  const go = document.getElementById('fs-go');
  const ua = navigator.userAgent;
  const standalone = navigator.standalone || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  if (standalone || document.fullscreenElement) return;

  const root = document.documentElement;
  const request = root.requestFullscreen ?? root.webkitRequestFullscreen;
  // Links opened inside chat and social apps use a small built-in browser that cannot go full screen.
  if (/Instagram|FBAN|FBAV|LinkedInApp|Line\/|Twitter|Snapchat|; wv\)/.test(ua)) {
    text.textContent = 'You are in an app’s mini browser. Open its menu and choose “Open in Safari” or “Open in Chrome” to play full screen.';
    go.hidden = true;
  } else if (!request || /iPhone|iPod/.test(ua)) {
    text.textContent = 'For full screen on iPhone: tap Share, then “Add to Home Screen”, and open the game from the new icon.';
    go.hidden = true;
  } else {
    text.textContent = 'Play full screen for a bigger view and fewer accidental touches.';
    go.hidden = false;
  }
  box.hidden = false;
  go.onclick = () => {
    box.hidden = true;
    Promise.resolve(request.call(root))
      .then(() => screen.orientation.lock?.('landscape'))
      .catch(() => {});
  };
  document.getElementById('fs-skip').onclick = () => (box.hidden = true);
}
