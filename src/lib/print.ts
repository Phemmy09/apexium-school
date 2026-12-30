/**
 * Prints ONLY the specified DOM element by cloning it into a dedicated direct child
 * of `document.body` (`#apexium-print-root`) and hiding all sibling elements via
 * `@media print { body.apexium-isolated-print > *:not(#apexium-print-root) { display: none !important; } }`.
 *
 * Unlike `visibility: hidden` hacks, this collapses surrounding multi-page scroll height
 * to zero and breaks cleanly out of fixed/overflow-hidden modals so ID cards, report cards,
 * receipts, offer letters, and QR posters print cleanly on a single sheet.
 */
export async function printElementById(
  elementId: string,
  options?: { title?: string; pageStyle?: 'card' | 'document' }
): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const target = document.getElementById(elementId);
  if (!target) {
    window.print();
    return;
  }

  const existing = document.getElementById('apexium-print-root');
  if (existing) existing.remove();

  const root = document.createElement('div');
  root.id = 'apexium-print-root';
  root.setAttribute('data-print-layout', options?.pageStyle ?? 'document');

  const clone = target.cloneNode(true) as HTMLElement;
  clone.id = `${elementId}-print-clone`;

  // Strip buttons/actions marked no-print inside the cloned area
  clone.querySelectorAll('[data-no-print], .no-print').forEach((el) => el.remove());

  // Copy canvas pixel contents (if any) into static images so they survive print cloning
  const origCanvases = target.querySelectorAll('canvas');
  const clonedCanvases = clone.querySelectorAll('canvas');
  origCanvases.forEach((origCanvas, idx) => {
    const clonedCanvas = clonedCanvases[idx];
    if (!clonedCanvas) return;
    try {
      const img = document.createElement('img');
      img.src = origCanvas.toDataURL('image/png');
      img.className = origCanvas.className;
      img.style.cssText = origCanvas.style.cssText;
      clonedCanvas.replaceWith(img);
    } catch {
      // Ignore tainted canvas errors gracefully
    }
  });

  root.appendChild(clone);
  document.body.appendChild(root);

  // Wait briefly for cloned images (passport photo, logo, QR code) to decode cleanly
  const imgs = Array.from(root.querySelectorAll('img'));
  await Promise.race([
    Promise.all(
      imgs.map(async (img) => {
        if (img.complete && img.naturalWidth > 0) return;
        try {
          await img.decode();
        } catch {
          // Proceed even if a single external image fails
        }
      })
    ),
    new Promise((resolve) => window.setTimeout(resolve, 900)),
  ]);

  const previousTitle = document.title;
  if (options?.title) {
    document.title = options.title;
  }

  document.body.classList.add('apexium-isolated-print');

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.body.classList.remove('apexium-isolated-print');
    root.remove();
    if (options?.title) {
      document.title = previousTitle;
    }
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup, { once: true });

  // Give browser one paint frame before triggering print dialog
  await new Promise((resolve) => window.requestAnimationFrame(() => resolve(undefined)));
  window.print();

  // Safe fallback cleanup for browsers that do not reliably fire afterprint
  window.setTimeout(cleanup, 2500);
}
