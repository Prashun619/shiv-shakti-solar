
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";

const border = {
  top: { style: "thin", color: { argb: "FF000000" } },
  left: { style: "thin", color: { argb: "FF000000" } },
  bottom: { style: "thin", color: { argb: "FF000000" } },
  right: { style: "thin", color: { argb: "FF000000" } },
};

const formatPlantSize = (size) => {
  if (!size || size === "-") return "-";
  return `${String(size).replace(/\s*KW$/i, "").trim()} KW`;
};

export async function exportPlantInfoExcel(rows = []) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Plant Info");

  const headers = [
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
];

  sheet.mergeCells("A1:J1");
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

  sheet.mergeCells("A2:J2");
  sheet.getCell("A2").value = "Plant Information Report";
  sheet.getCell("A2").font = { bold: true, size: 14 };
  sheet.getCell("A2").alignment = {
    horizontal: "center",
    vertical: "middle",
  };

  const headerRow = sheet.addRow(headers);
  headerRow.height = 30;

  headerRow.eachCell((cell) => {
    cell.font = {
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF047857" },
    };
    cell.alignment = {
      horizontal: "center",
      vertical: "middle",
      wrapText: true,
    };
    cell.border = border;
  });

  rows.forEach((item, index) => {
    const row = sheet.addRow([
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

    row.height = 35;

    row.eachCell((cell, columnNumber) => {
      cell.alignment = {
        horizontal: "center",
        vertical: "middle",
        wrapText: columnNumber !== 2,
      };
      cell.border = border;
    });
  });

  sheet.columns = [
    { width: 8 },
    { width: 22 },
    { width: 25 },
    { width: 14 },
    { width: 20 },
    { width: 28 },
    { width: 25 },
    { width: 20 },
    { width: 28 },
    { width: 35 },
  ];

  sheet.views = [{ state: "frozen", ySplit: 3 }];
  sheet.autoFilter = {
    from: "A3",
    to: "J3",
  };

  const buffer = await workbook.xlsx.writeBuffer();

  saveAs(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    "Plant_Info_Report.xlsx"
  );
}
