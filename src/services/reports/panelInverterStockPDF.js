import jsPDF from "jspdf";
import { applyPlugin } from "jspdf-autotable";

applyPlugin(jsPDF);

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatStatus(value) {
  return String(value || "unknown")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export async function exportPanelInverterStockPDF(rows = []) {
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("SHIV SHAKTI SOLAR ENERGY", 148, 13, {
    align: "center",
  });

  doc.setFontSize(12);
  doc.text("Panel & Inverter Stock Report", 148, 21, {
    align: "center",
  });

  const body = rows.map((item) => [
    item.inventory?.product_name || "-",
    item.inventory?.specification || "-",
    item.inventory?.company || "-",
    item.serial_number || "-",
    item.inventory?.supplier || "-",
    formatDate(item.created_at),
    formatStatus(item.status),
    item.assignedCustomer || "-",
  ]);

  doc.autoTable({
    startY: 27,
    head: [[
      "Product",
      "Specification",
      "Company",
      "Serial Number",
      "Supplier",
      "Registered",
      "Status",
      "Assign To",
    ]],
    body,
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
      cellPadding: 2,
      overflow: "linebreak",
      halign: "center",
      valign: "middle",
    },
    headStyles: {
      fillColor: [29, 78, 216],
      textColor: [255, 255, 255],
      lineColor: [0, 0, 0],
      halign: "center",
      valign: "middle",
    },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 32 },
      2: { cellWidth: 27 },
      3: { cellWidth: 38 },
      4: { cellWidth: 29 },
      5: { cellWidth: 23 },
      6: { cellWidth: 22 },
      7: { cellWidth: 29 },
    },
    margin: { left: 10, right: 10 },
  });

  doc.save("Panel_Inverter_Stock_Report.pdf");
}