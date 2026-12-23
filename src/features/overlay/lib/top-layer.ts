/**
 * Puts the overlay host in the browser's top layer via a manual popover. When a page element goes
 * fullscreen it enters the top layer above us, so we re-show the popover to move back on top.
 * Works for fullscreen <video> too, which can't contain child elements.
 */
export function keepOnTopLayer(host: HTMLElement): () => void {
  host.setAttribute('popover', 'manual');
  const reset: Record<string, string> = {
    position: 'fixed',
    inset: '0 auto auto 0',
    width: '0',
    height: '0',
    margin: '0',
    padding: '0',
    border: '0',
    background: 'transparent',
    overflow: 'visible',
  };
  // Inline !important beats page CSS and the UA popover styles.
  for (const [prop, value] of Object.entries(reset)) host.style.setProperty(prop, value, 'important');

  const raise = () => {
    if (!host.isConnected) return;
    try {
      if (host.matches(':popover-open')) host.hidePopover();
      host.showPopover();
    } catch {
      /* popover unsupported: the host still renders as a normal fixed element */
    }
  };

  raise();
  document.addEventListener('fullscreenchange', raise);
  return () => {
    document.removeEventListener('fullscreenchange', raise);
    try {
      host.hidePopover();
    } catch {
      /* already hidden */
    }
  };
}
