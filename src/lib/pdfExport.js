const PAGE_MARGIN = 24;
const FOOTER_SPACE = 18;

/**
 * Capture the current dashboard node and download it as a paginated A4 PDF.
 * Dynamic imports keep the PDF renderer out of the initial dashboard bundle.
 */
export async function exportDashboardPdf(node, { filename, title }) {
  if (!node) throw new Error("Dashboard capture area is missing.");

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const previousScrollX = window.scrollX;
  const previousScrollY = window.scrollY;
  window.scrollTo(0, 0);
  node.classList.add("pdf-export");
  await new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });

  try {
    const width = Math.max(node.scrollWidth, 1);
    const height = Math.max(node.scrollHeight, 1);
    const canvas = await html2canvas(node, {
      scale: 2,
      backgroundColor: "#070b14",
      useCORS: true,
      logging: false,
      width,
      height,
      windowWidth: width,
      windowHeight: height,
    });

    const pdf = new jsPDF({
      orientation: "landscape",
      unit: "pt",
      format: "a4",
      compress: true,
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const usableWidth = pageWidth - PAGE_MARGIN * 2;
    const usableHeight = pageHeight - PAGE_MARGIN * 2 - FOOTER_SPACE;
    const scale = usableWidth / canvas.width;
    const sliceHeight = Math.max(1, Math.floor(usableHeight / scale));
    const pageCount = Math.max(1, Math.ceil(canvas.height / sliceHeight));
    const generated = new Date().toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    for (let page = 0; page < pageCount; page += 1) {
      const sourceY = page * sliceHeight;
      const sourceHeight = Math.min(sliceHeight, canvas.height - sourceY);
      if (sourceHeight <= 0) break;

      const slice = document.createElement("canvas");
      slice.width = canvas.width;
      slice.height = sourceHeight;
      const context = slice.getContext("2d");
      context.fillStyle = "#070b14";
      context.fillRect(0, 0, slice.width, slice.height);
      context.drawImage(
        canvas,
        0,
        sourceY,
        canvas.width,
        sourceHeight,
        0,
        0,
        canvas.width,
        sourceHeight,
      );

      if (page > 0) pdf.addPage();
      pdf.setFillColor(7, 11, 20);
      pdf.rect(0, 0, pageWidth, pageHeight, "F");
      pdf.addImage(
        slice.toDataURL("image/jpeg", 0.92),
        "JPEG",
        PAGE_MARGIN,
        PAGE_MARGIN,
        usableWidth,
        sourceHeight * scale,
        undefined,
        "FAST",
      );

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      pdf.text(
        `FinSight Analytics · ${title} · ${generated} · Page ${page + 1} of ${pageCount}`,
        PAGE_MARGIN,
        pageHeight - 10,
      );
    }

    pdf.setProperties({
      title: `${title} — FinSight Analytics`,
      subject: "FinSight Analytics dashboard export",
      creator: "FinSight Analytics",
    });
    pdf.save(filename);
    return { pages: pageCount };
  } finally {
    node.classList.remove("pdf-export");
    window.scrollTo(previousScrollX, previousScrollY);
  }
}

/**
 * Print-to-PDF fallback. Sets a meaningful document title so the browser
 * suggests the same filename used by the direct PDF path.
 */
export function printDashboard(filename) {
  const previousTitle = document.title;
  const printTitle = filename.replace(/\.pdf$/i, "");
  document.title = printTitle;

  const restore = () => {
    document.title = previousTitle;
    window.removeEventListener("afterprint", restore);
  };

  window.addEventListener("afterprint", restore);
  try {
    window.print();
  } finally {
    window.setTimeout(restore, 1500);
  }
}
