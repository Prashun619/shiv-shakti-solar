
import jsPDF from "jspdf";
import { applyPlugin } from "jspdf-autotable";

applyPlugin(jsPDF);

const formatPlantSize = (size) => {
  if (!size || size === "-") return "-";
  return `${String(size).replace(/\s*KW$/i, "").trim()} KW`;
};

export async function exportPlantInfoPDF(rows = []) {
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
  doc.text("Plant Information Report", 148, 21, {
    align: "center",
  });

  const body = rows.map((item, index) => [
  index + 1,
  item.project_no || "-",
  item.customer_name || "-",
  formatPlantSize(item.plant_size),
  item.panel_company || "-",
  item.panel_specification || "-",
  (item.panel_serial_numbers || []).join("\n") || "-",
  item.inverter_company || "-",
  item.inverter_model || "-",
  (item.inverter_serial_numbers || []).join("\n") || "-",
]);

  doc.autoTable({
    startY: 27,
    head: [[
  "S.No",
  "Project No.",
  "Customer Name",
  "Plant Size",
  "Panel Company",
  "Panel Specification",
  "Panel Serial Numbers",
  "Inverter Company",
  "Inverter Model",
  "Inverter Serial Numbers",
]],
    body,
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 7,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
      cellPadding: 2,
      overflow: "linebreak",
      halign: "center",
      valign: "middle",
    },
    headStyles: {
      fillColor: [4, 120, 87],
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      halign: "center",
      valign: "middle",
    },
    columnStyles: {
  0: { cellWidth: 8 },
  1: { cellWidth: 22, overflow: "ellipsize" },
  2: { cellWidth: 28 },
  3: { cellWidth: 13 },
  4: { cellWidth: 18 },
  5: { cellWidth: 25 },
  6: { cellWidth: 45 },
  7: { cellWidth: 18 },
  8: { cellWidth: 25 },
  9: { cellWidth: 45 },
},
    margin: { left: 10, right: 10 },
  });

  doc.save("Plant_Info_Report.pdf");
}
