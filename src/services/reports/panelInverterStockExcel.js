import ExcelJS from "exceljs";
import { saveAs } from "file-saver";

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

export async function exportPanelInverterStockExcel(rows = []) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Panel Inverter Stock");

  const headers = [
    "Product",
    "Specification",
    "Company",
    "Serial Number",
    "Supplier",
    "Registered",
    "Status",
    "Assign To",
  ];

  sheet.mergeCells("A1:H1");
  sheet.getCell("A1").value = "SHIV SHAKTI SOLAR ENERGY";
  sheet.getCell("A1").font = {
    bold: true,
    size: 18,
    color: { argb: "FFFFFFFF" },
  };
  sheet.getCell("A1").alignment = {
    horizontal: "center",
    vertical: "middle",
  };
  sheet.getCell("A1").fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1E3A8A" },
  };
  sheet.getRow(1).height = 30;

  sheet.mergeCells("A2:H2");
  sheet.getCell("A2").value = "Panel & Inverter Stock Report";
  sheet.getCell("A2").font = { bold: true, size: 14 };
  sheet.getCell("A2").alignment = {
    horizontal: "center",
    vertical: "middle",
  };

  const headerRow = sheet.addRow(headers);
  headerRow.height = 30;

  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1D4ED8" },
    };
    cell.alignment = {
      horizontal: "center",
      vertical: "middle",
      wrapText: true,
    };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  rows.forEach((item) => {
    const row = sheet.addRow([
      item.inventory?.product_name || "-",
      item.inventory?.specification || "-",
      item.inventory?.company || "-",
      item.serial_number || "-",
      item.inventory?.supplier || "-",
      formatDate(item.created_at),
      formatStatus(item.status),
      item.assignedCustomer || "-",
    ]);

    row.eachCell((cell) => {
      cell.alignment = {
        horizontal: "center",
        vertical: "middle",
        wrapText: true,
      };
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
    });
  });

  sheet.columns = [
    { width: 16 },
    { width: 24 },
    { width: 20 },
    { width: 26 },
    { width: 22 },
    { width: 18 },
    { width: 16 },
    { width: 26 },
  ];

  sheet.views = [{ state: "frozen", ySplit: 3 }];
  sheet.autoFilter = { from: "A3", to: "H3" };

  const buffer = await workbook.xlsx.writeBuffer();

  saveAs(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    "Panel_Inverter_Stock_Report.xlsx"
  );
}