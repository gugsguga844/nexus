import { toPng, toSvg } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { getNodesBounds, getViewportForBounds, type Node as RFNode } from '@xyflow/react';

export type ExportFormat = 'png' | 'svg' | 'pdf';

const MAX_EXPORT_DIMENSION = 4096;
const EXPORT_PADDING = 160;

/**
 * Filter function to exclude UI controls from exports.
 * Excludes: controls panel, minimap, panel buttons, collapse toggles, and any `.no-export` element.
 */
function exportFilter(node: HTMLElement): boolean {
  // html-to-image may call the filter with non-Element nodes (e.g. Text nodes)
  // which don't implement getAttribute/className.
  if (!(node instanceof Element)) return true;

  // Exclude by explicit marker
  if (node.getAttribute('data-export-hide') === 'true') return false;

  // Exclude by class
  const className = node.className?.toString?.() || '';
  if (
    className.includes('react-flow__controls') ||
    className.includes('react-flow__minimap') ||
    className.includes('react-flow__panel') ||
    className.includes('react-flow__handle') ||
    className.includes('react-flow__attribution') ||
    className.includes('no-export')
  ) {
    return false;
  }
  return true;
}

async function inlineGoogleFontsStylesheetsForExport(): Promise<() => void> {
  const links = Array.from(document.querySelectorAll('link[rel="stylesheet"]')) as HTMLLinkElement[];
  const googleFontLinks = links.filter((l) => (l.href || '').includes('fonts.googleapis.com'));

  const createdStyles: HTMLStyleElement[] = [];
  const removedLinks: { link: HTMLLinkElement; parent: globalThis.Node & ParentNode; nextSibling: ChildNode | null }[] = [];

  for (const link of googleFontLinks) {
    try {
      const css = await fetch(link.href).then((r) => (r.ok ? r.text() : ''));
      const styleEl = document.createElement('style');
      styleEl.setAttribute('data-export-fonts', 'true');
      styleEl.textContent = css;
      document.head.appendChild(styleEl);
      createdStyles.push(styleEl);

      const parent = link.parentNode;
      if (parent) {
        removedLinks.push({ link, parent, nextSibling: link.nextSibling });
        parent.removeChild(link);
      }
    } catch {
      // If any stylesheet can't be fetched, keep the link; export may still work.
    }
  }

  return () => {
    createdStyles.forEach((s) => s.remove());
    removedLinks.forEach(({ link, parent, nextSibling }) => {
      if (nextSibling && nextSibling.parentNode === parent) {
        parent.insertBefore(link, nextSibling);
      } else {
        parent.appendChild(link);
      }
    });
  };
}

/**
 * Download the mind map in the given format.
 *
 * @param viewportElement - The .react-flow__viewport DOM element
 * @param nodes - Current React Flow nodes (for bounds calculation)
 * @param filename - Base filename (without extension)
 * @param format - 'png', 'svg', or 'pdf'
 */
export async function downloadMap(
  viewportElement: HTMLElement,
  nodes: RFNode[],
  filename: string,
  format: ExportFormat,
  canvasBg?: string
): Promise<void> {
  const restoreFonts = await inlineGoogleFontsStylesheetsForExport();
  const root = document.documentElement;
  root.setAttribute('data-exporting', 'true');
  const bgColor = canvasBg || '#f8fafc';
  try {
    // Calculate bounds to capture the entire map
    const nodesBounds = getNodesBounds(nodes.filter((n) => !n.hidden));

    const paddedWidth = Math.max(1, nodesBounds.width + EXPORT_PADDING * 2);
    const paddedHeight = Math.max(1, nodesBounds.height + EXPORT_PADDING * 2);

    const zoom = Math.min(
      2,
      MAX_EXPORT_DIMENSION / paddedWidth,
      MAX_EXPORT_DIMENSION / paddedHeight
    );

    const exportWidth = Math.ceil(paddedWidth * zoom);
    const exportHeight = Math.ceil(paddedHeight * zoom);

    // css transform functions apply right-to-left:
    // `translate(x) scale(z)` => scale first, then translate.
    // So translate must be in *scaled* pixel space.
    const translateX = (-nodesBounds.x + EXPORT_PADDING) * zoom;
    const translateY = (-nodesBounds.y + EXPORT_PADDING) * zoom;

    const commonOptions = {
      backgroundColor: bgColor,
      width: exportWidth,
      height: exportHeight,
      style: {
        width: `${exportWidth}px`,
        height: `${exportHeight}px`,
        transform: `translate(${translateX}px, ${translateY}px) scale(${zoom})`,
      },
      filter: exportFilter,
    };

    const safeName = filename.replace(/\s+/g, '_').replace(/[^\w\-_.]/g, '');

    const shouldRetryWithoutFonts = (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      return msg.includes('cssRules') || msg.includes('Cannot access rules');
    };

    const withNoFontEmbed = {
      ...commonOptions,
    } as const;

    if (format === 'png') {
      let dataUrl: string;
      try {
        dataUrl = await toPng(viewportElement, {
          ...commonOptions,
          pixelRatio: 2,
        });
      } catch (err) {
        if (!shouldRetryWithoutFonts(err)) throw err;
        dataUrl = await toPng(viewportElement, {
          ...withNoFontEmbed,
          pixelRatio: 2,
        });
      }
      triggerDownload(dataUrl, `${safeName}.png`);
    }

    if (format === 'svg') {
      let dataUrl: string;
      try {
        dataUrl = await toSvg(viewportElement, commonOptions);
      } catch (err) {
        if (!shouldRetryWithoutFonts(err)) throw err;
        dataUrl = await toSvg(viewportElement, withNoFontEmbed);
      }
      triggerDownload(dataUrl, `${safeName}.svg`);
    }

    if (format === 'pdf') {
      let dataUrl: string;
      try {
        dataUrl = await toPng(viewportElement, {
          ...commonOptions,
          pixelRatio: 3,
        });
      } catch (err) {
        if (!shouldRetryWithoutFonts(err)) throw err;
        dataUrl = await toPng(viewportElement, {
          ...withNoFontEmbed,
          pixelRatio: 3,
        });
      }

      // Create landscape PDF
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'px',
        format: [exportWidth, exportHeight],
      });

      pdf.addImage(dataUrl, 'PNG', 0, 0, exportWidth, exportHeight);
      pdf.save(`${safeName}.pdf`);
    }
  } finally {
    root.removeAttribute('data-exporting');
    restoreFonts();
  }
}

/** Create a temporary anchor and click to trigger browser download */
function triggerDownload(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
