import html2canvas from "html2canvas";
import jsPDF from "jspdf";

const INVOICE_TABLE_CENTER_CSS = `
  #new-invoice-pdf-document .print-table,
  #new-invoice-pdf-document table {
    border-collapse: collapse;
  }
  #new-invoice-pdf-document .print-table th,
  #new-invoice-pdf-document .print-table td,
  #new-invoice-pdf-document table th,
  #new-invoice-pdf-document table td {
    display: table-cell !important;
    vertical-align: middle !important;
    box-sizing: border-box !important;
  }
  #new-invoice-pdf-document .print-table th > *,
  #new-invoice-pdf-document .print-table td > *,
  #new-invoice-pdf-document table th > *,
  #new-invoice-pdf-document table td > * {
    margin-top: 0 !important;
    margin-bottom: 0 !important;
  }
`;

export async function generateNewInvoicePDF(customerName = "Customer") {
  const element = document.getElementById(
    "new-invoice-pdf-document"
  );

  if (!element) {
    throw new Error(
      "Invoice PDF document was not found."
    );
  }

  /*
    ---------------------------------------------------------
    CAPTURE COMPLETE INVOICE
    ---------------------------------------------------------
  */

  const canvas = await html2canvas(element, {
    scale: 3,
    useCORS: true,
    backgroundColor: "#ffffff",
    logging: false,
    windowWidth: element.scrollWidth,
    windowHeight: element.scrollHeight,
        onclone: (clonedDoc) => {
      const style = clonedDoc.createElement("style");
      style.setAttribute("data-pdf-table-align", "true");
      style.textContent = `
        #new-invoice-pdf-document table {
          border-collapse: collapse !important;
        }
        #new-invoice-pdf-document th,
        #new-invoice-pdf-document td {
          vertical-align: middle !important;
          height: auto !important;
          padding-top: 6px !important;
          padding-bottom: 6px !important;
        }
        #new-invoice-pdf-document .pdf-cell-center {
          display: flex !important;
          align-items: center !important;
          min-height: 100% !important;
          width: 100% !important;
          margin: 0 !important;
          padding: 0 !important;
        }
      `;
      clonedDoc.head.appendChild(style);

      const clonedRoot = clonedDoc.getElementById("new-invoice-pdf-document");
      if (!clonedRoot) return;

      const cells = clonedRoot.querySelectorAll("th, td");
      cells.forEach((cell) => {
        // Preserve horizontal alignment from existing classes/text-align
        const computed = clonedDoc.defaultView?.getComputedStyle(cell);
        const textAlign = computed?.textAlign || "left";

        const wrapper = clonedDoc.createElement("div");
        wrapper.className = "pdf-cell-center";
        wrapper.style.setProperty(
          "justify-content",
          textAlign === "right"
            ? "flex-end"
            : textAlign === "center"
              ? "center"
              : "flex-start",
          "important"
        );

        while (cell.firstChild) {
          wrapper.appendChild(cell.firstChild);
        }
        cell.appendChild(wrapper);
      });
    },

  });

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const pageWidth =
    pdf.internal.pageSize.getWidth();

  const pageHeight =
    pdf.internal.pageSize.getHeight();

  const margin = 6;

  const usableWidth =
    pageWidth - margin * 2;

  const usableHeight =
    pageHeight - margin * 2;

  const imageWidth = canvas.width;
  const imageHeight = canvas.height;

  /*
    ---------------------------------------------------------
    PIXELS AVAILABLE FOR ONE PDF PAGE
    ---------------------------------------------------------
  */

  const pageHeightPixels = Math.floor(
    (usableHeight / usableWidth) *
      imageWidth
  );

  /*
    ---------------------------------------------------------
    FIND SAFE BREAK POINTS
    ---------------------------------------------------------
  */

  const elementRect =
    element.getBoundingClientRect();

  const headerElement = element.firstElementChild;

  if (!headerElement) {
    throw new Error("Invoice company header was not found.");
  }

  const headerRect = headerElement.getBoundingClientRect();

  const headerHeightPixels = Math.ceil(
    (headerRect.bottom - elementRect.top) *
      (canvas.width / element.scrollWidth)
  );

  if (
    headerHeightPixels <= 0 ||
    headerHeightPixels >= pageHeightPixels - 100
  ) {
    throw new Error("Invalid invoice header height for PDF pagination.");
  }

  const safeBreakPoints = [];

  const nonBreakSections =
    element.querySelectorAll(
      ".print-no-break"
    );

  nonBreakSections.forEach((section) => {
    const rect =
      section.getBoundingClientRect();

    const bottom =
      (rect.bottom -
        elementRect.top) *
      (canvas.width /
        element.scrollWidth);

    safeBreakPoints.push(
      Math.round(bottom)
    );
  });

  const tableRows =
    element.querySelectorAll(
      ".print-table tr"
    );

  tableRows.forEach((row) => {
    const rect =
      row.getBoundingClientRect();

    const bottom =
      (rect.bottom -
        elementRect.top) *
      (canvas.width /
        element.scrollWidth);

    safeBreakPoints.push(
      Math.round(bottom)
    );
  });

  safeBreakPoints.push(imageHeight);

  const breakPoints = [
    ...new Set(
      safeBreakPoints
        .filter(
          (point) =>
            point > 0 &&
            point <= imageHeight
        )
        .sort((a, b) => a - b)
    ),
  ];

  /*
    ---------------------------------------------------------
    CREATE PAGE RANGES
    ---------------------------------------------------------
  */

  const pageRanges = [];

  let startY = 0;
  let pageIndex = 0;

  while (startY < imageHeight) {
    const reservedHeaderHeight =
      pageIndex === 0 ? 0 : headerHeightPixels;

    const availableBodyHeight =
      pageHeightPixels - reservedHeaderHeight;

    const maximumEnd = Math.min(
      startY + availableBodyHeight,
      imageHeight
    );

    let bestBreak = null;

    for (const point of breakPoints) {
      if (point > startY && point <= maximumEnd) {
        bestBreak = point;
      }
    }

    let endY =
      bestBreak !== null
        ? bestBreak
        : maximumEnd;

    if (endY <= startY) {
      endY = maximumEnd;
    }

    pageRanges.push({
      startY,
      endY,
    });

    startY = endY;
    pageIndex += 1;
  }

  /*
    ---------------------------------------------------------
    RENDER EACH PAGE
    ---------------------------------------------------------
  */

  pageRanges.forEach(
    ({ startY, endY }, pageIndex) => {
      if (pageIndex > 0) {
        pdf.addPage();
      }

      const currentHeight = endY - startY;

      const repeatedHeaderHeight =
        pageIndex > 0 ? headerHeightPixels : 0;

      const pageCanvas = document.createElement("canvas");

      pageCanvas.width = imageWidth;

      pageCanvas.height =
        currentHeight + repeatedHeaderHeight;

      const context = pageCanvas.getContext("2d");

      context.fillStyle = "#ffffff";

      context.fillRect(
        0,
        0,
        pageCanvas.width,
        pageCanvas.height
      );

      if (pageIndex > 0) {
        context.drawImage(
          canvas,
          0,
          0,
          imageWidth,
          headerHeightPixels,
          0,
          0,
          imageWidth,
          headerHeightPixels
        );
      }

      context.drawImage(
        canvas,
        0,
        startY,
        imageWidth,
        currentHeight,
        0,
        repeatedHeaderHeight,
        imageWidth,
        currentHeight
      );

      const pageImage = pageCanvas.toDataURL("image/png");

      const currentPdfHeight =
        (pageCanvas.height * usableWidth) / imageWidth;

      pdf.addImage(
        pageImage,
        "PNG",
        margin,
        margin,
        usableWidth,
        currentPdfHeight,
        undefined,
        "FAST"
      );
    }
  );

  /*
    ---------------------------------------------------------
    DOWNLOAD
    ---------------------------------------------------------
  */

  const domCustomerName =
    element
      .querySelector("[data-customer-name]")
      ?.textContent?.trim();

  const invoiceName =
    customerName ||
    element.dataset.customerName ||
    domCustomerName ||
    "Customer";

  const safeCustomerName = String(invoiceName)
    .trim()
    .replace(/[<>:"/\\|?*]/g, "")
    .replace(/\s+/g, " ");

  pdf.save(`${safeCustomerName} Invoice.pdf`);
}
