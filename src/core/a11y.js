let announceTimer = 0;

/**
 * Polite screen-reader announcements for key navigational moments (opening a
 * game, returning to the garden, finishing a round). Visual feedback remains
 * unchanged for sighted players.
 */
export function announce(message) {
  const region = document.getElementById("sr-status");
  if (!region || !message) return;
  window.clearTimeout(announceTimer);
  // Clearing first makes repeated messages (e.g. "获得 3 颗星") announce again.
  region.textContent = "";
  announceTimer = window.setTimeout(() => {
    region.textContent = message;
  }, 40);
}

export function setDocumentTitle(gameTitle = "") {
  document.title = gameTitle ? `${gameTitle} · 莉莉兰的梦幻乐园` : "莉莉兰的梦幻乐园";
}
