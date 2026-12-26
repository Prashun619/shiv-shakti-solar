import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Download, Save } from "lucide-react";

import { getCustomers } from "../services/customersService";
import {
  addWorkCompletionReport,
  updateWorkCompletionReport,
  getWorkCompletionReportById,
} from "../services/workCompletionReportService";

const sections = [
  {
    title: "A. Details of the Solar PV Module",
    fields: [
  ["module_model", "Model No."],
  ["module_manufacturer", "Name and address of manufacturer", "select"],
  ["module_capacity", "Capacity of each module (Wp)", "select"],
  ["module_quantity", "No. of modules", "select"],
  ["module_total_capacity", "Total capacity (kWp)", "number"],
  ["module_installation_date", "Date of installation", "date"],
],
  },
  {
    title: "B. Details of the Inverter",
    fields: [
  ["inverter_manufacturer", "Name and address of manufacturer", "select"],
  ["inverter_brand", "Brand name"],
  ["inverter_model", "Model No."],
  ["inverter_individual_capacity", "AC capacity of individual inverter (kW)", "number"],
  ["inverter_quantity", "No. of inverters installed", "number"],
  ["inverter_total_capacity", "Total AC capacity (kW)", "number"],
  ["inverter_serial_numbers", "Serial Nos.", "text"],
  ["inverter_installation_date", "Date of installation", "date"],
],
  },
 {
  title: "C. Details of DC Cables",
  fields: [
    ["dc_cable_manufacturer", "Make / Name of manufacturer", "select"],
    ["dc_cable_size_type", "Size & Type", "fixed"],
  ],
},
{
  title: "D. Details of AC Wiring",
  fields: [
    ["ac_wiring_manufacturer", "Make / Name of manufacturer", "select"],
    ["ac_wiring_size_type", "Size & Type", "fixed"],
  ],
},
{
  title: "E. Details of DC Distribution Box",
  fields: [
    ["dc_box_manufacturer", "Make / Name of manufacturer", "select"],
    ["dc_box_serial", "Sl. No.", "fixed"],
    ["dc_surge_protection", "DC Surge Protection Device", "fixed"],
    ["dc_mcb_quantity_capacity", "MCB/Isolator quantity & capacity", "fixed"],
    ["dc_box_size_type", "Size & Type", "fixed"],
  ],
},
{
  title: "F. Details of AC Distribution Box",
  fields: [
    ["ac_box_manufacturer", "Make / Name of manufacturer", "linked"],
    ["ac_box_serial", "Sl. No.", "fixed"],
    ["ac_surge_protection", "AC Surge Protection Device", "fixed"],
    ["ac_mcb_quantity_capacity", "MCB/MCCB quantity & capacity", "fixed"],
    ["ac_box_size_type", "Size & Type", "fixed"],
  ],
},
  {
  title: "G. Details of Battery Bank",
  fields: [
    ["battery_manufacturer", "Make / Name of manufacturer", "battery"],
    ["battery_manufacturer_name", "Enter manufacturer name"],
    ["battery_type", "Type of battery"],
    ["battery_serial_numbers", "Serial Nos.", "text"],
  ],
},
  {
  title: "H. Details of Earthing",
  fields: [],
},
  {
    title: "I. Details of Net Meter Details (Please enclose the test report of the bi-directional meter tested at the laboratory of the Discom)",
    fields: [],
},
  {
  title: "J. Details of Caution Signage",
  fields: [],
},
  {
  title: "K. Manual and Automatic Switches: Yes",
  fields: [],
},
  {
    title: "L. GPS Coordinates",
    fields: [
      ["latitude", "Latitude"],
      ["longitude", "Longitude"],
    ],
  },
  {
    title: "M. Operation and Maintenance Manual: Yes",
    fields: [],
  },
];

const inspectionFields = [
  ["consumer_number", "Electricity consumer number"],
  ["inspection_dc_capacity", "Solar PV module capacity (DC) in kWp", "number"],
  ["inspection_ac_capacity", "Inverter capacity (AC) in kW", "number"],
  ["installation_commissioning_date", "Date of installation / commissioning", "date"],
  ["joint_inspection_date", "Date of joint inspection", "date"],
];

const costFields = [
  ["total_project_cost", "Total project cost (\u20B9)", "number"],
  ["subsidy_amount", "Subsidy amount (\u20B9)", "number"],
  ["beneficiary_paid_amount", "Amount paid by beneficiary (\u20B9)", "number"],
];

export default function WorkCompletionReportForm() {
  const navigate = useNavigate();
const location = useLocation();
const searchParams = new URLSearchParams(location.search);

const reportId = searchParams.get("id");
const isViewMode = searchParams.get("view") === "1";
const isEditMode = Boolean(reportId) && !isViewMode;
const shouldPrint = searchParams.get("print") === "1";
  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [applicantAddress, setApplicantAddress] = useState("");
  const [installationAddress, setInstallationAddress] = useState("");

  const [form, setForm] = useState({
    report_date: new Date().toISOString().slice(0, 10),
    approval_number: "",
    approval_date: "",
    application_number: "",
    applicant_name: "",
    applicant_address: "",
    installation_address: "",
    ...Object.fromEntries(
      [...sections, { fields: inspectionFields }, { fields: costFields }]
        .flatMap((section) => section.fields)
        .map(([key]) => [key, ""])
    ),
    metering_arrangement: "Net Meter",
    net_meter_make: "N/A",
net_meter_serial_no: "N/A",
net_meter_capacity: "N/A",
net_meter_type_model: "SMART METER",
net_meter_phase: "Single Ph.",
net_meter_ct_ratio: "N/A",
net_meter_test_date: "N/A",
    battery_series: "",
battery_parallel: "",
battery_total_ah: "",
battery_total_voltage: "",
    earth_resistance: "< 2 Ohms",
    dc_cable_size_type: "1C x 4sqmm.",
ac_wiring_size_type: "1C x 4sqmm.",

dc_box_serial: "DC1.1",
dc_surge_protection: "600V",
dc_mcb_quantity_capacity: "1 x 1000V",
dc_box_size_type: "180 x 120 mm. (1in 1out)",

ac_box_serial: "AC1.1",
ac_surge_protection: "40kA",
ac_mcb_quantity_capacity: "1 x 32A",
ac_box_size_type: "180 x 120 mm. (Single Ph.)",
    earth_wire_size: "4 sqmm.",
    earth_points_modules: "Yes",
    earth_points_inverter: "Yes",
    earth_size_type: "1m x 14.2mm. x 3 (CBR)",
    manual_automatic_switches: "Yes",
    om_manual: "Yes",
    subsidy_amount: "78000",
  });

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    async function loadCustomers() {
      try {
        const data = await getCustomers();

console.log("Customers returned:", data);

const allCustomers = Array.isArray(data) ? data : data?.data || [];

setCustomers(
  allCustomers.filter(
    (customer) =>
      String(customer.vendor_name || "").trim().toLowerCase() ===
      "shiv shakti solar energy".toLowerCase()
  )
);
      } catch (error) {
        console.error("Unable to load customers:", error);
        setErrorMessage("Unable to load customers.");
      }
    }

    loadCustomers();
  }, []);

  useEffect(() => {
  if (!reportId) return;

  async function loadReport() {
    try {
      setLoading(true);
      setErrorMessage("");

      const report = await getWorkCompletionReportById(reportId);
      const data = report?.report_data || {};

      setForm((previous) => ({
        ...previous,
        ...data,
      }));

      setCustomerId(String(data.customer_id || ""));
      setCustomerName(data.customer_name || "");
      setApplicantAddress(data.applicant_address || "");
      setInstallationAddress(data.installation_address || "");
    } catch (error) {
      console.error("Unable to load work completion report:", error);
      setErrorMessage(error.message || "Unable to load the report.");
    } finally {
      setLoading(false);
    }
  }

  loadReport();
}, [reportId]);

useEffect(() => {
  if (!shouldPrint || !isViewMode || !reportId || loading) return;

  const timer = window.setTimeout(() => {
    printWithCustomerFilename();
  }, 800);

  return () => window.clearTimeout(timer);
}, [shouldPrint, isViewMode, reportId, loading]);

 function updateField(key, value) {
  setForm((previous) => {
    const updated = {
      ...previous,
      [key]: value,
    };

    // A. Automatically calculate module total capacity
    if (key === "module_capacity" || key === "module_quantity") {
      const capacity = Number(
        key === "module_capacity" ? value : updated.module_capacity
      );

      const quantity = Number(
        key === "module_quantity" ? value : updated.module_quantity
      );

      updated.module_total_capacity =
        capacity && quantity
          ? ((capacity * quantity) / 1000).toFixed(3)
          : "";
    }

    // B. Automatically select inverter brand
    if (key === "inverter_manufacturer") {
      const brandMap = {
        "Waaree Energies Ltd": "Waaree",
        Adani: "Adani",
        Luminous: "Luminous",
        Polycab: "Polycab",
      };

      updated.inverter_brand = brandMap[value] || "";
    }

    // B. Individual inverter capacity = Total AC capacity
    if (key === "inverter_individual_capacity") {
      updated.inverter_total_capacity = value;
    }

    if (key === "inverter_total_capacity") {
      updated.inverter_individual_capacity = value;
    }

    // A and B installation dates remain identical
if (key === "module_installation_date") {
  updated.inverter_installation_date = value;
  updated.installation_commissioning_date = value;
}

if (key === "inverter_installation_date") {
  updated.module_installation_date = value;
  updated.installation_commissioning_date = value;
}

// Joint Inspection capacities follow Sections A and B
if (key === "module_capacity" || key === "module_quantity") {
  updated.inspection_dc_capacity = updated.module_total_capacity;
}

if (
  key === "inverter_individual_capacity" ||
  key === "inverter_total_capacity"
) {
  updated.inspection_ac_capacity = updated.inverter_total_capacity;
}

    // AC distribution box manufacturer follows DC manufacturer
if (key === "dc_box_manufacturer") {
  updated.ac_box_manufacturer = value;
}

// Battery Bank N/A handling
if (key === "battery_manufacturer") {
  if (value === "N/A") {
    updated.battery_manufacturer_name = "N/A";
    updated.battery_type = "N/A";
    updated.battery_serial_numbers = "N/A";
    updated.battery_cell_capacity = "N/A";
    updated.battery_series = "N/A";
    updated.battery_parallel = "N/A";
    updated.battery_total_ah = "N/A";
    updated.battery_total_voltage = "N/A";
  } else {
    updated.battery_manufacturer_name = "";
    updated.battery_type = "";
    updated.battery_serial_numbers = "";
    updated.battery_cell_capacity = "";
    updated.battery_series = "";
    updated.battery_parallel = "";
    updated.battery_total_ah = "";
    updated.battery_total_voltage = "";
  }
}

// Automatically calculate amount paid by beneficiary
if (key === "total_project_cost" || key === "subsidy_amount") {
  const totalCost = Number(updated.total_project_cost) || 0;
  const subsidy = Number(updated.subsidy_amount) || 0;

  updated.beneficiary_paid_amount =
    updated.total_project_cost === ""
      ? ""
      : String(totalCost - subsidy);
}

    return updated;
  });
}

  function getCustomerAddress(customer) {
    return [
      customer.address,
      customer.city,
      customer.district,
      customer.state,
      customer.pincode,
    ]
      .map((value) => String(value || "").trim())
      .filter(Boolean)
      .join(", ");
  }


  // JIR address: customer address, city and PIN only.
  function getJirCustomerAddress() {
    const customer = customers.find(
      (item) => String(item.id) === String(customerId)
    );

    return [
      customer?.address,
      customer?.city,
      customer?.pincode,
    ]
      .map((value) => String(value || "").trim())
      .filter(Boolean)
      .join(", ");
  }

  function formatJirAmount(value) {
    const raw = String(value ?? "").trim();

    if (!raw) return "";

    const numeric = Number(raw.replace(/,/g, ""));

    return Number.isFinite(numeric)
      ? numeric.toLocaleString("en-IN", {
          maximumFractionDigits: 2
        })
      : raw;
  }
  function handleCustomerChange(id) {
    setCustomerId(id);

    const customer = customers.find(
      (item) => String(item.id) === String(id)
    );

    if (!customer) {
      setCustomerName("");
      setApplicantAddress("");
      setInstallationAddress("");

      setForm((previous) => ({
        ...previous,
        applicant_name: "",
        applicant_address: "",
        installation_address: "",
      }));

      return;
    }

    const name = customer.customer_name || "";
    const address = getCustomerAddress(customer);

    setCustomerName(name);
    setApplicantAddress(address);
    setInstallationAddress(address);

    setForm((previous) => ({
      ...previous,
      applicant_name: name,
      applicant_address: address,
      installation_address: address,
    }));
  }

  async function handleSave() {
    if (!customerId) {
      setErrorMessage("Please select a customer.");
      return;
    }

    try {
      setLoading(true);
      setErrorMessage("");

      const reportData = {
        ...form,
        customer_id: customerId,
        customer_name: customerName,
        applicant_address: applicantAddress,
        installation_address: installationAddress,
        installer_name: "M/s. Shiv Shakti Solar Energy",
        installer_address:
          "Flat No. 01, Ward No. 07, Opposite Stadium, Nowgong",
        installer_designation: "Manager - Operations",
        metering_arrangement: "Net Meter",
      };

      if (reportId) {
  await updateWorkCompletionReport(reportId, reportData);
} else {
  await addWorkCompletionReport(reportData);
}

navigate("/work-completion-report");
    } catch (error) {
      console.error("Unable to save report:", error);
      setErrorMessage(
        error?.message || "Unable to save the report. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function formatCoordinate(value) {
  if (value === "" || value === null || value === undefined) {
    return "";
  }

  const number = Number(String(value).replace(/[^0-9.+-]/g, "").trim());

  return Number.isFinite(number) ? `${number.toFixed(6)}\u00B0` : "";
}

  function renderField(field) {
  const [key, label, type = "text"] = field;

  const dropdownOptions = {
    module_manufacturer: ["Waaree Energies LTD", "Adani"],
    module_capacity: ["580", "585", "600", "605", "615", "620"],
    module_quantity: Array.from({ length: 20 }, (_, index) =>
      String(index + 1)
    ),
    inverter_manufacturer: ["Waaree Energies Ltd", "Luminous", "Polycab"],
    dc_cable_manufacturer: ["Havells", "Polycab", "Waacab"],
    ac_wiring_manufacturer: ["Havells", "Polycab", "Waacab"],
    dc_box_manufacturer: ["Havells", "Polycab", "Waaree"],
    battery_manufacturer: ["Enter Details", "N/A"],
  };

  return (
    <div key={key} className="space-y-1">
      <label className="block text-sm font-semibold text-gray-700">
        {label}
      </label>

      {type === "fixed" || type === "linked" ? (
        <input
          type="text"
          value={form[key] || ""}
          readOnly
          className="w-full rounded-lg border border-gray-300 bg-gray-100 px-3 py-2"
        />
      ) : type === "select" || type === "battery" ? (
        <select
          value={form[key] || ""}
          onChange={(event) => updateField(key, event.target.value)}
          disabled={isViewMode}
          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        >
          <option value="">Select {label}</option>

          {(dropdownOptions[key] || []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea
          rows={3}
          value={form[key] || ""}
          readOnly={isViewMode}
          onChange={(event) => updateField(key, event.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      ) : (
        <input
          type={type}
          value={form[key] || ""}
          readOnly={
  isViewMode ||
  [
    "inverter_brand",
    "module_total_capacity",
    "inspection_dc_capacity",
    "inspection_ac_capacity",
    "installation_commissioning_date",
    "beneficiary_paid_amount",
  ].includes(key)
}
          onChange={(event) => updateField(key, event.target.value)}
          className={`w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 ${
            key === "inverter_brand" ||
            key === "module_total_capacity"
              ? "bg-gray-100"
              : ""
          }`}
        />
      )}
    </div>
  );
}

if (loading && reportId) {
  return (
    <div className="min-h-screen bg-gray-50 p-8 text-center text-gray-600">
      Loading report...
    </div>
  );
}

  if (isViewMode) {
    const printValue = (value) => value ?? "";

    const formatPrintDate = (value) => {
      if (!value) return "";
      const text = String(value).trim();
      const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (match) return `${match[3]}-${match[2]}-${match[1]}`;

      const date = new Date(text);
      if (Number.isNaN(date.getTime())) return value;

      const day = String(date.getDate()).padStart(2, "0");
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const year = date.getFullYear();
      return `${day}-${month}-${year}`;
    };

    const formatPrintCapacity = (value, unit) => {
      if (value === null || value === undefined || value === "") return "";
      const text = String(value).trim();
      if (!text) return "";
      if (new RegExp(`\\\\b${unit}\\\\b`, "i").test(text)) return text;
      return `${text} ${unit}`;
    };

    const PrintHeading = ({ children }) => (
      <h3 className="wcr-word-heading">{children}</h3>
    );

    const PrintTable = ({ rows }) => (
      <table className="wcr-word-table">
        <tbody>
          {rows.map(([number, label, value], index) => (
            <tr key={`${label}-${index}`}>
              <td className="wcr-word-number">{number}</td>
              <td className="wcr-word-label">{label}</td>
              <td className="wcr-word-value">{printValue(value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );

    const batteryManufacturer =
      form.battery_manufacturer === "Enter Details"
        ? form.battery_manufacturer_name
        : form.battery_manufacturer;

const printWithCustomerFilename = () => {
  const previousTitle = document.title;
  const safeName = (customerName || form.applicant_name || "Customer Name").replace(/[\\/:*?"<>|]/g, "-").trim();
  document.title = `WCR-${safeName}`;
  const restoreTitle = () => {
    document.title = previousTitle;
    window.removeEventListener("afterprint", restoreTitle);
  };
  window.addEventListener("afterprint", restoreTitle);
  window.print();
  window.setTimeout(restoreTitle, 3000);
};

const downloadPDF = () => {
  printWithCustomerFilename();
};   

    return (
  <>
    <div className="mx-auto mb-5 flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
      <button
        type="button"
        onClick={() => navigate("/work-completion-report")}
        className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-2.5 font-bold text-white shadow-md transition hover:from-blue-700 hover:to-cyan-600"
      >
        <ArrowLeft size={18} />
        Back
      </button>

      <button
        type="button"
        onClick={downloadPDF}
        className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-emerald-600 to-green-500 px-5 py-2.5 font-bold text-white shadow-md transition hover:from-emerald-700 hover:to-green-600"
      >
        <Download size={18} />
        Download PDF
      </button>
    </div>

    <div className="wcr-word-document">

          {/* PAGE 1 */}
          <div className="wcr-word-page">
            <h2 className="wcr-word-title">
              Work Completion Report
              <span>(To be submitted by the applicant)</span>
            </h2>

            <div className="wcr-word-letter">
              <p>To,</p>
              <p className="wcr-word-recipient">
                The Executive Engineer<br />
                <strong><u>CHHATTARPUR Division O&amp;M-City</u></strong><br />
                <strong><u>Nowgaon (T) Zone</u></strong><br />
                Madhya Pradesh Poorv Vidyut Vitran Company
              </p>

              <p>Sir/Madam,</p>

              <p className="wcr-word-subject">
                <strong>Sub:</strong> Submission of work completion report (to be submitted by the applicant) for system documentation requirements.
              </p>

              <p className="wcr-word-reference">
                <strong>Ref:</strong> Our Application Registration No.:{" "}
                <strong><u>{printValue(form.application_number)}</u></strong>
                {" "}dt:{" "}
                <strong><u>{formatPrintDate(form.approval_date)}</u></strong>
              </p>

              <p>
                With reference to the above, I hereby confirm to you that we have
                completed the work of installation of the renewable energy
                system and submit the following basic information for your
                perusal and request you to arrange to inspect and commission
                the system at the earliest:
              </p>
            </div>

            <PrintHeading>A. Details of the Solar PV module</PrintHeading>
            <PrintTable rows={[
              ["1", "Model No.", form.module_model],
              ["2", "Name and address of manufacturer", form.module_manufacturer],
              ["3", "Capacity of each Module (Wp)", formatPrintCapacity(form.module_capacity, "Wp")],
              ["4", "No. of Modules", form.module_quantity],
              ["5", "Total Capacity (kWp)", formatPrintCapacity(form.module_total_capacity || form.inspection_dc_capacity, "Kwp")],
              ["6", "Date of installation", formatPrintDate(form.module_installation_date)],
            ]} />

            <PrintHeading>B. Details of the Inverter</PrintHeading>
            <PrintTable rows={[
              ["1", "Name and address of the inverter manufacturer", form.inverter_manufacturer],
              ["2", "Brand Name of the inverter", form.inverter_brand],
              ["3", "Model No.", form.inverter_model],
              ["4", "AC capacity of individual inverter (kW)", formatPrintCapacity(form.inverter_individual_capacity, "Kw")],
              ["5", "No. of inverters installed", form.inverter_quantity],
              ["6", "Total AC capacity of inverter (kW)", formatPrintCapacity(form.inverter_total_capacity, "Kw")],
              ["7", "Serial No.", form.inverter_serial_numbers],
              ["8", "Date of installation", formatPrintDate(form.inverter_installation_date)],
            ]} />

            <PrintHeading>C. Details of the Cables: DC</PrintHeading>
            <PrintTable rows={[
              ["1", "Make / Name of manufacturer", form.dc_cable_manufacturer],
              ["2", "Size & Type", form.dc_cable_size_type],
            ]} />
          </div>

          {/* PAGE 2 */}
          <div className="wcr-word-page">
            <PrintHeading>D. Details of the AC wiring</PrintHeading>
            <PrintTable rows={[
              ["1", "Make / Name of manufacturer", form.ac_wiring_manufacturer],
              ["2", "Size & Type", form.ac_wiring_size_type],
            ]} />

            <PrintHeading>E. Details of the DC distribution box</PrintHeading>
            <PrintTable rows={[
              ["1", "Make/Name of manufacturer", form.dc_box_manufacturer],
              ["2", "Sl. No.", form.dc_box_serial],
              ["3", "DC Surge Protection Device", form.dc_surge_protection],
              ["4", "MCB/Isolator quantity & capacity", form.dc_mcb_quantity_capacity],
              ["5", "Size & Type", form.dc_box_size_type],
            ]} />

            <PrintHeading>F. Details of the AC distribution box</PrintHeading>
            <PrintTable rows={[
              ["1", "Make/Name of manufacturer", form.ac_box_manufacturer],
              ["2", "Sl. No.", form.ac_box_serial],
              ["3", "AC Surge Protection Device", form.ac_surge_protection],
              ["4", "MCB/MCCB quantity & capacity", form.ac_mcb_quantity_capacity],
              ["5", "Size & Type", form.ac_box_size_type],
            ]} />

            <PrintHeading>G. Details of Battery Bank (if applicable)</PrintHeading>
            <PrintTable rows={[
              ["1", "Make / Name of manufacturer", batteryManufacturer],
              ["2", "Type of battery", form.battery_type],
              ["3", "Sr. Nos", form.battery_serial_numbers],
              ["4", "Capacity of each Cell (V / AH)", form.battery_cell_capacity],
            ]} />

            <PrintTable rows={[
              ["1", "Number of Cells in series", form.battery_series],
              ["2", "Number of Cells in parallel", form.battery_parallel],
              ["3", "Total capacity in AH", form.battery_total_ah],
              ["4", "Total battery bank voltage", form.battery_total_voltage],
            ]} />

            <PrintHeading>H. Details of the Earthing</PrintHeading>
            <PrintTable rows={[
              ["1", "Earth resistance (Shall be less than 2 ohms)", form.earth_resistance],
              ["2", "Size of the Earth wire / flat*", form.earth_wire_size],
              [
                "3",
                <>Two separate Earthing points<br />Modules &amp; DC Surge arrester<br />Inverter, AC Surge protection device &amp;<br />Lightening Arrester</>,
                <>
                  {printValue(form.earth_points_modules)}<br />
                  {printValue(form.earth_points_inverter)}
                </>,
              ],
              ["4", "Size & Type", form.earth_size_type],
            ]} />
          </div>

          {/* PAGE 3 */}
          <div className="wcr-word-page">
            <PrintHeading>
              I. Details of the Net meter details (please enclose the test report
              of the bi-directional meter tested at the laboratory of the Discom)
            </PrintHeading>

            <PrintTable rows={[
              ["1", "Make", form.net_meter_make],
              ["2", "Serial No.", form.net_meter_serial_no],
              ["3", "Capacity", form.net_meter_capacity],
              ["4", "Type / Model", form.net_meter_type_model],
              ["5", "Single ph. / Three ph.", form.net_meter_phase],
              ["6", "CT Ratio", form.net_meter_ct_ratio],
              ["7", "Date of Test by MT, Discom", formatPrintDate(form.net_meter_test_date)],
            ]} />

            <PrintHeading>J. Details of the Caution signage</PrintHeading>

            <PrintHeading>
              K. Provision of manual and automatic switches:{" "}
              {printValue(form.manual_automatic_switches)}
            </PrintHeading>

            <PrintHeading>
              L. G.P.S. Co-ordinates of the Renewable Energy System Installation
            </PrintHeading>

            <PrintTable rows={[
              ["1", "Latitude", formatCoordinate(form.latitude)],
              ["2", "Longitude", formatCoordinate(form.longitude)],
            ]} />
          </div>

          {/* PAGE 4 */}
          <div className="wcr-word-page wcr-word-page-fourth">
            <PrintHeading>
              M. Whether Operation and Maintenance Manual provided to the consumer:{" "}
              {printValue(form.om_manual)}
            </PrintHeading>

            <p className="wcr-word-certification">
              Certified that the above said renewable energy system was
              installed and the equipment used comply with the Technical and
              Safety standards as specified by the Discom under net metering
              program.
            </p>

            <div className="wcr-word-signatures">
              <p>Signature of the Applicant</p>
              <p>Name and Signature of the System Installer</p>

              <p className="wcr-word-signature-space"></p>
              <p className="wcr-word-signature-space"></p>

              <p>Name and Address</p>
              <p>Name of the firm and address</p>

              <p><strong>Name: {printValue(customerName || form.applicant_name)}</strong></p>
              <p><strong>Shiv Shakti Solar Energy</strong></p>

              <p className="wcr-word-address">
                <strong>Address: {printValue(applicantAddress || form.applicant_address)}</strong>
              </p>
              <p className="wcr-word-address">
                <strong>Ward No. 07, In front of Stadium, Nowgong, Chhatarpur, Madhya Pradesh, 471201</strong>
              </p>

              <p><strong>Date: {formatPrintDate(form.installation_commissioning_date || form.module_installation_date || form.inverter_installation_date)}</strong></p>
              <p><strong>Date: {formatPrintDate(form.installation_commissioning_date || form.module_installation_date || form.inverter_installation_date)}</strong></p>
            </div>
            <div className="wcr-word-enclosures">
              <strong>Enclosures:</strong>
              <ol>
                <li>Test report of net meter tested at the laboratory of the Discom.</li>
                <li>Copy of the IEC/IS Test certificates of PV modules, Inverter etc.</li>
                <li>Data sheets/Drawing for the array mounting System.</li>
                <li>Actual Single line wiring diagram (SLD) of the SPV System.</li>
                <li>
                  Copy of Maintenance &amp; Operation information manual provided by the System Installer.<br />
                  Copy of Interconnection Agreement on non-judicial stamp paper
                  of Rs. 500/- with Discom.
                </li>
              </ol>
            </div>
          </div>
          {/* PAGE 5 - VECTOR JOINT INSPECTION REPORT */}
          <div className="wcr-word-page wcr-jir-page">
            <div className="wcr-jir-sheet">

              {/* Original-style vector header curves */}
              <svg className="wcr-jir-top-wave" viewBox="0 0 1000 180"
                preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 0 H310 C190 15 90 40 0 105 Z"
                  fill="#83b9d4" />
                <path d="M0 130 C180 45 325 155 515 112 S825 115 1000 42
                  L1000 91 C815 156 690 143 510 147 S175 83 0 160 Z"
                  fill="#9bce68" />
                <path d="M0 145 C180 65 330 168 515 129 S830 128 1000 65
                  L1000 105 C830 166 680 161 500 163 S165 103 0 178 Z"
                  fill="#f0d16b" />
              </svg>

              <header className="wcr-jir-header">
                <div className="wcr-jir-company-name">
                  SHIV SHAKTI SOLAR ENERGY
                </div>

                <div className="wcr-jir-company-address">
                  Ward No. 07, In front of Stadium, Nowgong,
                  Chhatarpur, Madhya Pradesh - 471201
                </div>

                <div className="wcr-jir-contact-details">
                  Email: shivshaktienergies01@gmail.com
                  <span> | </span>
                  Contact Number: 9406731278
                </div>
              </header>

              <div className="wcr-jir-title">
                JOINT INSPECTION REPORT
              </div>

              <p className="wcr-jir-intro">
                It is certifying that a grid connected solar PV Power plant
                has been installed with following details:
              </p>

              <div className="wcr-jir-details">

                <div className="wcr-jir-row">
                  <span>1.</span>
                  <span>Name of the Beneficiary</span>
                  <span>:</span>
                  <strong>{printValue(customerName || form.applicant_name)}</strong>
                </div>

                <div className="wcr-jir-row">
                  <span>2.</span>
                  <span>Address of installations with pin code</span>
                  <span>:</span>
                  <strong className="wcr-jir-address-value">
                    {printValue(getJirCustomerAddress())}
                  </strong>
                </div>

                <div className="wcr-jir-row">
                  <span>3.</span>
                  <span>Electricity Consumer Number</span>
                  <span>:</span>
                  <strong>{printValue(form.consumer_number)}</strong>
                </div>

                <div className="wcr-jir-row">
                  <span>4.</span>
                  <span>Approval Number</span>
                  <span>:</span>
                  <strong>{printValue(form.approval_number)}</strong>
                </div>

                <div className="wcr-jir-row">
                  <span>5.</span>
                  <span>Solar PV module capacity (DC)</span>
                  <span>:</span>
                  <strong>
                    {printValue(formatPrintCapacity(form.inspection_dc_capacity, "kWp"))}
                  </strong>
                </div>

                <div className="wcr-jir-row">
                  <span>6.</span>
                  <span>Inverter capacity (AC) (Normal output power)</span>
                  <span>:</span>
                  <strong>
                    {printValue(formatPrintCapacity(form.inspection_ac_capacity, "kW"))}
                  </strong>
                </div>

                <div className="wcr-jir-row">
                  <span>7.</span>
                  <span>Date Of Installation</span>
                  <span>:</span>
                  <strong>{formatPrintDate(form.installation_commissioning_date)}</strong>
                </div>

                <div className="wcr-jir-row">
                  <span>8.</span>
                  <span>Date of Joint Inspection</span>
                  <span>:</span>
                  <strong>{formatPrintDate(form.joint_inspection_date)}</strong>
                </div>

                <div className="wcr-jir-row">
                  <span>9.</span>
                  <span>Metering Arrangement</span>
                  <span>:</span>
                  <strong className="wcr-jir-meter">
                    {printValue(form.metering_arrangement || "NET METER")}
                  </strong>
                </div>

              </div>

              <div className="wcr-jir-inspection">
                The above system is as per BIS/MNRE specifications and has been checked for its performance on and it is working satisfactorily.
              </div>

              {/* First signature section */}
              <div className="wcr-jir-signature-grid">

                <div className="wcr-jir-signature-heading"></div>
                <div className="wcr-jir-signature-heading">DISCOM</div>
                <div className="wcr-jir-signature-heading">EMPANELLED AGENCY</div>
                <div className="wcr-jir-signature-heading">CONSUMER</div>

                <div>Name:</div>
                <div className="wcr-jir-signature-value">MPPKVVCL</div>
                <div className="wcr-jir-signature-value">PRASHUN DIXIT</div>
                <div className="wcr-jir-signature-value">
                  {printValue(customerName || form.applicant_name)}
                </div>

                <div>Designation:</div>
                <div>JE</div>
                <div>PROJECT ENGINEER</div>
                <div></div>

                <div>Date:</div>
                <div></div>
                <div>{formatPrintDate(form.joint_inspection_date)}</div>
                <div>{formatPrintDate(form.joint_inspection_date)}</div>

                <div>Sign:</div>
                <div className="wcr-jir-signature-space"></div>
                <div className="wcr-jir-signature-space"></div>
                <div className="wcr-jir-signature-space"></div>

                <div>Seal:</div>
                <div className="wcr-jir-signature-seal"></div>
                <div className="wcr-jir-signature-seal"></div>
                <div className="wcr-jir-signature-seal"></div>

              </div>

              <div className="wcr-jir-cost-intro">
                It is certified that the above system has been purchased
                with following details:
              </div>

              {/* Fixed project cost details */}
              <div className="wcr-jir-cost-details">

                <div>
                  <span>1. Total project cost -</span>
                  <strong>{form.total_project_cost !== "" && form.total_project_cost != null ? `${String.fromCharCode(0x20B9)}${formatJirAmount(form.total_project_cost)} /-` : ""}</strong>
                </div>

                <div>
                  <span>2. Subsidy amount -</span>
                  <strong>{form.subsidy_amount !== "" && form.subsidy_amount != null ? `${String.fromCharCode(0x20B9)}${formatJirAmount(form.subsidy_amount)} /-` : ""}</strong>
                </div>

                <div>
                  <span>3. Amount paid by beneficiary -</span>
                  <strong>{form.beneficiary_paid_amount !== "" && form.beneficiary_paid_amount != null ? `${String.fromCharCode(0x20B9)}${formatJirAmount(form.beneficiary_paid_amount)} /-` : ""}</strong>
                </div>

              </div>

              {/* Lower agency and consumer signature section */}
              <div className="wcr-jir-closing-signatures">

                <div className="wcr-jir-closing-party wcr-jir-agency-bottom">
                  <strong>EMPANELLED AGENCY</strong>

                  <div className="wcr-jir-closing-name-row">
                    <span>Name:</span>
                    <strong>Shiv Shakti Solar Energy</strong>
                  </div>

                  <div className="wcr-jir-sincerely">
  Sincerely
</div>

<div className="wcr-jir-footer-company">
  Shiv Shakti Solar Energy
</div>
                </div>

                <div className="wcr-jir-closing-party">
                  <strong>CONSUMER NAME &amp; SIGN</strong>

                  <strong className="wcr-jir-customer-name">
                    {printValue(customerName || form.applicant_name)}
                  </strong>
                </div>

              </div>

              {/* Original-style vector footer curves */}
              <svg className="wcr-jir-bottom-wave" viewBox="0 0 1000 180"
                preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 52 C180 15 310 110 500 108 S830 100 1000 10
                  L1000 55 C820 145 690 130 500 135 S170 65 0 95 Z"
                  fill="#9bce68" />
                <path d="M0 75 C180 35 320 125 500 126 S835 120 1000 40
                  L1000 83 C820 159 680 151 500 151 S165 91 0 118 Z"
                  fill="#f0d16b" />
                <path d="M0 100 C180 61 315 145 500 145 S820 145 1000 70
                  L1000 180 H0 Z"
                  fill="#83b9d4" />
              </svg>

            </div>
          </div>
        </div>

        <style>{`
          @page {
            size: A4 portrait;
            margin: 1in;
          }

          @page:first {
            margin-top: 0.35in;
          }

          .wcr-word-document {
            color: #000;
            background: #fff;
            font-family: Calibri, Arial, sans-serif;
            font-size: 10pt;
            line-height: 1.15;
          }

          .wcr-word-page {
            box-sizing: border-box;
            width: 100%;
            margin: 0 auto 20px;
            background: #fff;
            page-break-after: always;
            break-after: page;
          }

          .wcr-word-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }

          .wcr-word-title {
            margin: 0 0 14px;
            text-align: center;
            font-size: 14pt;
            font-weight: 700;
          }

          .wcr-word-title span {
            display: block;
            font-size: 10.5pt;
            font-weight: 400;
          }

          .wcr-word-letter p {
            margin: 4px 0;
          }

          .wcr-word-recipient {
            margin-left: 0.5in !important;
            line-height: 1.3;
          }

          .wcr-word-subject,
          .wcr-word-reference {
            margin-top: 7px !important;
            margin-bottom: 7px !important;
          }

          .wcr-word-heading {
            margin: 9px 0 4px;
            font-size: 10pt;
            font-weight: 700;
            line-height: 1.2;
            break-after: avoid;
          }

          .wcr-word-table {
            width: 100%;
            margin: 0 0 8px;
            border-collapse: collapse;
            table-layout: fixed;
          }

          .wcr-word-table tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }

          .wcr-word-table td {
            border: 1px solid #000;
            padding: 3px 5px;
            vertical-align: middle;
            font-size: 10.5pt;
            font-weight: 400;
            overflow-wrap: anywhere;
          }

          .wcr-word-number {
            width: 6%;
            text-align: center;
          }

          .wcr-word-label {
            width: 49%;
            text-align: left;
          }

          .wcr-word-value {
            width: 45%;
            text-align: center;
            font-weight: 700 !important;
          }
          /* PAGE 4 - MANUAL SPACING CONTROLS */
          /* PAGE 5 - VECTOR JOINT INSPECTION REPORT */

          @page wcrJirA4 {
            size: A4 portrait;
            margin: 0;
          }

          .wcr-word-page.wcr-jir-page {
            box-sizing: border-box;
            width: 210mm;
            height: 297mm;
            min-height: 297mm;
            max-height: 297mm;
            max-width: 210mm;
            margin: 0 auto 20px;
            padding: 0;
            background: #fff;
            overflow: hidden;
            page: wcrJirA4;
            break-inside: avoid;
            page-break-inside: avoid;
          }

          .wcr-jir-sheet {
            position: relative;
            box-sizing: border-box;
            width: 210mm;
            height: 297mm;
            padding: 2.54cm !important;
            overflow: hidden;
            background: #fff;
            color: #000;
            font-family: Arial, sans-serif;
            font-size: 8pt;
            line-height: 1.2;
          }

          /* All certificate text uses one size and black colour */
          .wcr-jir-sheet,
          .wcr-jir-sheet * {
            box-sizing: border-box;
            color: #000 !important;
            font-family: Arial, sans-serif !important;
            font-size: 8pt !important;
          }

          .wcr-jir-top-wave {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 34mm;
            z-index: 0;
          }

          .wcr-jir-bottom-wave {
            position: absolute;
            left: 0;
            bottom: 0;
            width: 100%;
            height: 31mm;
            z-index: 0;
          }

          .wcr-jir-header,
          .wcr-jir-title,
          .wcr-jir-intro,
          .wcr-jir-details,
          .wcr-jir-inspection,
          .wcr-jir-signatures,
          .wcr-jir-cost-intro,
          .wcr-jir-cost-details,
          .wcr-jir-closing-signatures,
          .wcr-jir-sincerely,
          .wcr-jir-footer-company {
            position: relative;
            z-index: 1;
          }

          .wcr-jir-header {
            height: 31mm;
            padding-top: 7mm;
            text-align: center;
            line-height: 1.5;
          }

          .wcr-jir-company {
            font-weight: 700;
          }

          .wcr-jir-title {
            margin: 1mm 0 9mm;
            text-align: center;
            font-weight: 700;
            text-decoration: underline;
          }

          .wcr-jir-intro {
            margin: 0 0 4mm;
          }

          .wcr-jir-details {
            width: 100%;
          }

          .wcr-jir-row {
            display: grid;
            grid-template-columns: 7mm 82mm 5mm minmax(0, 1fr);
            align-items: center;
            min-height: 5.2mm;
            gap: 0;
            line-height: 1.15;
          }

          .wcr-jir-row strong {
            font-weight: 600;
          }

          .wcr-jir-address-value {
            white-space: nowrap;
            overflow: visible;
          }

          .wcr-jir-meter {
            text-decoration: underline;
            font-weight: 700;
          }

          .wcr-jir-inspection {
            margin: 6mm 0 5mm;
            line-height: 1.4;
          }

          .wcr-jir-signatures {
            display: grid;
            grid-template-columns: 1fr 1fr 1fr;
            column-gap: 6mm;
            min-height: 39mm;
            align-items: start;
          }

          .wcr-jir-signature {
            min-width: 0;
            line-height: 1.6;
          }

          .wcr-jir-signature strong {
            display: block;
            font-weight: 700;
          }

          .wcr-jir-signature p {
            margin: 1.5mm 0;
          }

          .wcr-jir-center {
            text-align: center;
          }

          .wcr-jir-customer-name {
            display: block;
            margin-top: 2mm;
            text-align: center;
            font-weight: 700;
            overflow-wrap: anywhere;
          }

          .wcr-jir-cost-intro {
            margin: 4mm 0 2mm;
            font-weight: 400;
          }

          .wcr-jir-cost-details {
  margin-left: 7mm;
  width: 150mm;
}

          .wcr-jir-cost-details div {
            display: grid;
            grid-template-columns: 75mm 1fr;
            align-items: center;
            min-height: 5.5mm;
          }

          .wcr-jir-cost-details strong {
            font-weight: 700;
            white-space: nowrap;
          }

          .wcr-jir-closing-signatures {
            display: grid;
            grid-template-columns: 1fr 1fr;
            column-gap: 10mm;
            margin-top: 12mm;
            min-height: 25mm;
          }

          .wcr-jir-closing-signatures strong {
            display: block;
            font-weight: 700;
          }

          .wcr-jir-sincerely {
            margin-top: 7mm;
          }

          .wcr-jir-footer-company {
            position: absolute;
            left: 12mm;
            bottom: 10mm;
            font-weight: 700;
          }

          @media screen {
            .wcr-word-page.wcr-jir-page {
              width: 210mm !important;
              height: 297mm !important;
              max-width: 210mm !important;
              min-height: 297mm !important;
              margin: 20px auto !important;
              padding: 0 !important;
              box-shadow: 0 2px 12px rgba(0, 0, 0, 0.18);
            }
          }

          @media print {
            .wcr-word-page.wcr-jir-page {
              page: wcrJirA4 !important;
              width: 210mm !important;
              height: 297mm !important;
              min-height: 297mm !important;
              max-height: 297mm !important;
              max-width: 210mm !important;
              margin: 0 !important;
              padding: 0 !important;
              overflow: hidden !important;
              break-inside: avoid !important;
              page-break-inside: avoid !important;
            }

            .wcr-jir-sheet {
              width: 210mm !important;
              height: 297mm !important;
              overflow: hidden !important;
              print-color-adjust: exact !important;
              -webkit-print-color-adjust: exact !important;
            }

            .wcr-jir-top-wave,
            .wcr-jir-bottom-wave {
              print-color-adjust: exact !important;
              -webkit-print-color-adjust: exact !important;
            }
          }
          /* JIR HEADER AND SIGNATURE REFINEMENTS */

          .wcr-jir-header .wcr-jir-company-name {
            color: #1d568c !important;
            font-size: 18pt !important;
            font-weight: 700 !important;
            line-height: 1.25 !important;
            margin-bottom: 2mm;
            text-align: center;
          }

          .wcr-jir-header .wcr-jir-company-address {
            color: #245b36 !important;
            font-size: 9pt !important;
            font-weight: 600;
            line-height: 1.4 !important;
            text-align: center;
          }

          .wcr-jir-header .wcr-jir-contact-details {
            color: #000 !important;
            font-size: 8pt !important;
            line-height: 1.5 !important;
            text-align: center;
          }

          .wcr-jir-header .wcr-jir-contact-details span {
            color: #000 !important;
            font-size: 8pt !important;
          }

          /* Four-column signature arrangement */

          .wcr-jir-signature-grid {
            display: grid !important;
            grid-template-columns: 20mm 1fr 1.2fr 1fr !important;
            grid-template-rows: 6mm 6mm 6mm 6mm 15mm 10mm;
            column-gap: 2mm;
            row-gap: 1mm;
            width: 100%;
            min-height: 50mm;
            margin-top: 2mm;
            align-items: center;
          }

          .wcr-jir-signature-grid > div {
            min-width: 0;
            font-size: 8pt !important;
            line-height: 1.2;
            color: #000 !important;
          }

          .wcr-jir-signature-grid > div:nth-child(4n + 1) {
            text-align: left;
          }

          .wcr-jir-signature-grid > div:nth-child(4n + 2),
          .wcr-jir-signature-grid > div:nth-child(4n + 3),
          .wcr-jir-signature-grid > div:nth-child(4n + 4) {
            text-align: center;
          }

          .wcr-jir-signature-grid .wcr-jir-signature-heading {
            font-weight: 700;
            white-space: nowrap;
            text-align: center !important;
          }

          .wcr-jir-signature-grid .wcr-jir-signature-value {
            font-weight: 700;
          }

          .wcr-jir-signature-grid .wcr-jir-signature-space {
            height: 14mm;
            border-bottom: 0;
          }

          .wcr-jir-signature-grid .wcr-jir-signature-seal {
            height: 8mm;
          }

          /* Amounts sit immediately after their respective dashes */

          .wcr-jir-cost-details {
            width: 100% !important;
            margin-left: 7mm !important;
          }

          .wcr-jir-cost-details div {
            display: flex !important;
            justify-content: flex-start !important;
            align-items: center;
            gap: 2mm !important;
            width: 100%;
            min-height: 5.5mm;
          }

          .wcr-jir-cost-details span,
          .wcr-jir-cost-details strong {
            font-size: inherit !important;
            line-height: inherit !important;
            color: #000 !important;
          }

          .wcr-jir-cost-details strong {
            font-weight: 700;
            white-space: nowrap;
          }

          /* Lower agency and consumer signature arrangement */

          .wcr-jir-closing-signatures {
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            column-gap: 10mm;
            margin-top: 12mm !important;
            min-height: 25mm;
          }

          .wcr-jir-closing-party {
            min-width: 0;
            text-align: center;
          }

          .wcr-jir-closing-party > strong {
            display: block;
            font-size: inherit !important;
            font-weight: 700;
            text-align: center;
          }

          .wcr-jir-closing-name-row {
            display: flex;
            justify-content: center;
            align-items: baseline;
            gap: 3mm;
            margin-top: 4mm;
            white-space: nowrap;
          }

          .wcr-jir-closing-name-row span,
          .wcr-jir-closing-name-row strong {
            font-size: inherit !important;
            color: #000 !important;
          }

          .wcr-jir-closing-name-row strong {
            font-weight: 600;
          }

          .wcr-jir-sincerely {
            margin-top: 12mm !important;
            font-size: inherit !important;
          }

          .wcr-jir-footer-company {
            position: relative !important;
            left: auto !important;
            bottom: auto !important;
            margin-top: 15mm !important;
            font-size: inherit !important;
            font-weight: 700;
            z-index: 1;
          }
          .wcr-word-page-fourth {
            --wcr-page4-seal-space: 110px;
            --wcr-page4-signature-gap: 0px;
            --wcr-page4-signature-line-space: 20px;
          }

          .wcr-word-page-fourth .wcr-word-certification {
            margin-top: 18px;
            margin-bottom: var(--wcr-page4-seal-space);
            line-height: 1.4;
          }

          .wcr-word-page-fourth .wcr-word-signatures {
            display: grid;
            grid-template-columns: 1fr 1fr;
            column-gap: 25px;
            row-gap: 4px;
            margin-top: var(--wcr-page4-signature-gap);
            text-align: left;
            align-items: start;
          }

          .wcr-word-page-fourth .wcr-word-signatures p {
            margin: 2px 0;
            min-width: 0;
          }

          .wcr-word-page-fourth .wcr-word-signatures .wcr-word-signature-space {
            height: var(--wcr-page4-signature-line-space);
            margin: 0;
          }

          .wcr-word-page-fourth .wcr-word-signatures .wcr-word-address {
            line-height: 1.35;
            overflow-wrap: break-word;
          }

          .wcr-word-page-fourth .wcr-word-signatures strong {
            font-weight: 700;
          }

          .wcr-word-signatures {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 25px;
            margin-top: 30px;
            text-align: left;
          }

          .wcr-word-signatures p {
            margin: 5px 0;
          }

          .wcr-word-signature-space {
            height: 35px;
          }

          .wcr-word-enclosures {

            margin-top: 40px;

            line-height: 1.35;

          }

          .wcr-word-enclosures ol {
            display: block !important;
            list-style-type: decimal !important;
            list-style-position: outside !important;
            margin: 5px 0 0 !important;
            padding-left: 28px !important;
          }

          .wcr-word-enclosures li {
            display: list-item !important;
            list-style-type: decimal !important;
            margin: 3px 0 !important;
            padding-left: 2px;
          }

          @media screen {
            .wcr-word-page {
              max-width: 6.27in;
              padding: 0;
            }
          }

          @media print {
  body:has(.wcr-word-document) .app-shell {
    display: block !important;
    width: 100% !important;
    height: auto !important;
    min-height: 0 !important;
    max-height: none !important;
    overflow: visible !important;
    background: #fff !important;
  }

  body:has(.wcr-word-document) .app-main-content {
    display: block !important;
    width: 100% !important;
    height: auto !important;
    min-height: 0 !important;
    max-height: none !important;
    overflow: visible !important;
    padding: 0 !important;
    margin: 0 !important;
  }
            html, body, #root {
              margin: 0 !important;
              padding: 0 !important;
              width: 100% !important;
              min-height: 0 !important;
              background: #fff !important;
            }

            body * {
              visibility: hidden !important;
            }

            .wcr-word-document,
            .wcr-word-document * {
              visibility: visible !important;
            }

            .wcr-word-document {
              position: static !important;
              display: block !important;
              width: 100% !important;
              margin: 0 !important;
              padding: 0 !important;
            }

            .wcr-word-page {
              display: block !important;
              position: static !important;
              width: 100% !important;
              min-height: 0 !important;
              margin: 0 !important;
              padding: 0 !important;
              page-break-inside: auto !important;
              break-inside: auto !important;
              page-break-after: auto !important;
              break-after: auto !important;
            }

            .wcr-word-page + .wcr-word-page {
              page-break-before: always !important;
              break-before: page !important;
            }
          }
          /* JIR FINAL ALIGNMENT AND TYPOGRAPHY */

          /* Move company details upward into the header white space */
          .wcr-jir-header {
            height: 31mm !important;
            padding-top: 0mm !important;
            margin-top: 0 !important;
            line-height: 1.4 !important;
            text-align: center !important;
          }

          .wcr-jir-header .wcr-jir-company-name {
            color: #1d568c !important;
            font-size: 18pt !important;
            font-weight: 700 !important;
            line-height: 1.2 !important;
            margin-bottom: 1.5mm !important;
            text-align: center !important;
          }

          .wcr-jir-header .wcr-jir-company-address {
            color: #245b36 !important;
            font-size: 9pt !important;
            font-weight: 600 !important;
            text-align: center !important;
          }

          .wcr-jir-header .wcr-jir-contact-details,
          .wcr-jir-header .wcr-jir-contact-details span {
            color: #000 !important;
            font-size: 9pt !important;
            text-align: center !important;
          }

          /* Larger certificate heading */
          .wcr-jir-sheet .wcr-jir-title {
            font-size: 14pt !important;
            font-weight: 700 !important;
            text-align: center !important;
            margin: -9mm 0 7mm !important;
          }

          /* Increase regular certificate text slightly */
          .wcr-jir-sheet,
          .wcr-jir-sheet * {
            font-size: 9pt !important;
          }

          .wcr-jir-header .wcr-jir-company-name {
            font-size: 18pt !important;
          }

          .wcr-jir-header .wcr-jir-company-address {
            font-size: 9pt !important;
          }

          .wcr-jir-header .wcr-jir-contact-details,
          .wcr-jir-header .wcr-jir-contact-details span {
            font-size: 9pt !important;
          }

          .wcr-jir-sheet .wcr-jir-title {
            font-size: 14pt !important;
          }

          /* Keep the signature columns aligned */
          .wcr-jir-signature-grid {
            grid-template-columns: 20mm 1fr 1.2fr 1fr !important;
            grid-template-rows: 7mm 7mm 7mm 7mm 13mm 9mm !important;
            column-gap: 2mm !important;
            row-gap: 1mm !important;
            align-items: center !important;
            width: 100% !important;
          }

          .wcr-jir-signature-grid > div {
            font-size: 9pt !important;
            color: #000 !important;
          }

          .wcr-jir-signature-grid .wcr-jir-signature-heading {
            font-size: 9pt !important;
            font-weight: 700 !important;
            text-align: center !important;
          }

          .wcr-jir-signature-grid .wcr-jir-signature-value {
            font-size: 9pt !important;
            font-weight: 700 !important;
          }

          /* Lower signature blocks share the same centre alignment */
          .wcr-jir-closing-signatures {
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            align-items: start !important;
            column-gap: 10mm !important;
            margin-top: 9mm !important;
            text-align: center !important;
          }

          .wcr-jir-closing-party {
            text-align: center !important;
            min-width: 0;
          }

          .wcr-jir-closing-party > strong {
            display: block !important;
            text-align: center !important;
            font-size: 9pt !important;
            font-weight: 700 !important;
          }

          .wcr-jir-closing-name-row {
            display: flex !important;
            justify-content: center !important;
            align-items: baseline !important;
            gap: 2mm !important;
            margin-top: 3mm !important;
            white-space: nowrap !important;
          }

          .wcr-jir-closing-name-row span,
          .wcr-jir-closing-name-row strong {
            font-size: 9pt !important;
            color: #000 !important;
          }

          .wcr-jir-agency-bottom .wcr-jir-sincerely {
            position: static !important;
            margin-top: 12mm !important;
            text-align: center !important;
            font-size: 9pt !important;
          }

          .wcr-jir-agency-bottom .wcr-jir-footer-company {
            position: static !important;
            margin-top: 8mm !important;
            text-align: center !important;
            font-size: 9pt !important;
            font-weight: 700 !important;
          }

          .wcr-jir-closing-party .wcr-jir-customer-name {
            display: block !important;
            margin-top: 3mm !important;
            text-align: center !important;
            font-size: 9pt !important;
            font-weight: 700 !important;
          }

          /* Centre the complete A4 page horizontally */
          @media screen {
            .wcr-word-page.wcr-jir-page {
              width: 210mm !important;
              min-width: 210mm !important;
              max-width: 210mm !important;
              height: 297mm !important;
              margin: 20px auto !important;
              position: relative !important;
              left: auto !important;
              transform: none !important;
            }

            .wcr-jir-sheet {
              width: 210mm !important;
              margin-left: auto !important;
              margin-right: auto !important;
            }
          }

          @media print {
            .wcr-word-page.wcr-jir-page {
              width: 210mm !important;
              min-width: 210mm !important;
              max-width: 210mm !important;
              height: 297mm !important;
              margin-left: auto !important;
              margin-right: auto !important;
              position: relative !important;
              left: auto !important;
              transform: none !important;
            }

            .wcr-jir-sheet {
              width: 210mm !important;
              height: 297mm !important;
              margin-left: auto !important;
              margin-right: auto !important;
            }
          }

          /* JIR FINAL POSITION AND ALIGNMENT REFINEMENT */

          /* Move company information further upwards */
          .wcr-jir-header {
            position: relative !important;
            top: -4mm !important;
            transform: none !important;
            text-align: center !important;
          }

          /* Centre the full introduction and inspection details */
          .wcr-jir-intro {
            width: 100% !important;
            margin-left: 0 !important;
            margin-right: 0 !important;
            text-align: left !important;
          }

          .wcr-jir-details {
            width: 94% !important;
            margin-left: 7mm !important;
  margin-right: 0 !important;
}

          .wcr-jir-details .wcr-jir-row {
            width: 100%;
            grid-template-columns: 4mm 72mm 6mm minmax(0, 1fr) !important;
            text-align: left;
          }

          /* Bold JE, PROJECT ENGINEER and the two inspection dates */
          .wcr-jir-signature-grid > div:nth-child(10),
          .wcr-jir-signature-grid > div:nth-child(11),
          .wcr-jir-signature-grid > div:nth-child(15),
          .wcr-jir-signature-grid > div:nth-child(16) {
            font-weight: 700 !important;
          }

          /* Both lower signature columns have identical alignment */
          .wcr-jir-closing-signatures {
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            column-gap: 10mm !important;
            align-items: start !important;
            margin-top: 9mm !important;
            text-align: center !important;
          }

          .wcr-jir-closing-party {
            display: flex !important;
            flex-direction: column !important;
            align-items: center !important;
            text-align: center !important;
            min-height: 48mm !important;
            width: 100%;
          }

          .wcr-jir-closing-party > strong:first-child {
            width: 100%;
            text-align: center !important;
          }

          /* Agency name and customer name share the same name-row position */
          .wcr-jir-closing-name-row {
            display: flex !important;
            justify-content: center !important;
            align-items: baseline !important;
            width: 100%;
            margin-top: 3mm !important;
            gap: 2mm !important;
            white-space: nowrap !important;
            text-align: center !important;
          }

          .wcr-jir-consumer-bottom-name {
            display: block !important;
            width: 100% !important;
            margin-top: 3mm !important;
            text-align: center !important;
          }

          .wcr-jir-consumer-bottom-name strong {
            display: block !important;
            text-align: center !important;
            font-weight: 600 !important;
          }

          /* Same centred agency column for Sincerely and company name */
          .wcr-jir-agency-bottom .wcr-jir-sincerely {
  position: static !important;
  display: block !important;
  width: 100%;
  margin-top: 15mm !important;
  text-align: left !important;
  padding-left: 0 !important;
}

.wcr-jir-agency-bottom .wcr-jir-footer-company {
  position: static !important;
  display: block !important;
  width: 100%;
  margin-top: 12mm !important;
  text-align: left !important;
  padding-left: 0 !important;
  font-weight: 700 !important;
}

          /* Keep both lower columns equally spaced */
          .wcr-jir-closing-party > * {
            flex-shrink: 0;
          }

          /* Maintain exact page centring */
          .wcr-word-page.wcr-jir-page {
            margin-left: auto !important;
            margin-right: auto !important;
          }

          .wcr-jir-sheet {
            margin-left: auto !important;
            margin-right: auto !important;
          }

          /* JIR LOWER SIGNATURE NAME ALIGNMENT FINAL */

          .wcr-jir-closing-name-row {
            width: 100% !important;
            display: flex !important;
            justify-content: center !important;
            align-items: baseline !important;
            margin-top: 3mm !important;
            gap: 2mm !important;
            text-align: center !important;
          }

          .wcr-jir-closing-party > .wcr-jir-customer-name {
            display: block !important;
            width: 100% !important;
            margin-top: 3mm !important;
            text-align: center !important;
            align-self: stretch !important;
          }

          .wcr-jir-agency-bottom .wcr-jir-sincerely {
  display: block !important;
  width: 100% !important;
  text-align: left !important;
  padding-left: 0 !important;
  margin-top: 15mm !important;
}

.wcr-jir-agency-bottom .wcr-jir-footer-company {
  display: block !important;
  width: 100% !important;
  text-align: left !important;
  padding-left: 0 !important;
  margin-top: 12mm !important;
}

          .wcr-jir-agency-bottom .wcr-jir-closing-name-row {
  position: relative !important;
  display: block !important;
  width: 100% !important;
  margin-top: 3mm !important;
  text-align: center !important;
}

.wcr-jir-agency-bottom .wcr-jir-closing-name-row span {
  position: absolute !important;
  left: 0 !important;
  top: 0 !important;
}

.wcr-jir-agency-bottom .wcr-jir-closing-name-row strong {
  display: block !important;
  width: 100% !important;
  text-align: center !important;
}

/* Restore company header to the top white space */
.wcr-jir-sheet .wcr-jir-header {
  position: relative !important;
  top: -22.4mm !important;
  transform: none !important;
}

/* Align installation numbering with cost numbering */
.wcr-jir-sheet .wcr-jir-details {
  margin-left: 14mm !important;
  width: calc(100% - 14mm) !important;
}


/* REQUESTED REPORT SPACING AND ALIGNMENT */

/* One line of space after the recipient address */
.wcr-word-letter > .wcr-word-recipient {
  margin-bottom: 11pt !important;
}

/* One line of space after Sir/Madam */
.wcr-word-letter > p:nth-of-type(3) {
  margin-bottom: 11pt !important;
}

/* Subject: Sub aligns with Sir/Madam; description aligns with recipient */
.wcr-word-subject {
  margin-left: 0 !important;
  padding-left: 0.5in !important;
  text-indent: 0 !important;
  margin-top: 11pt !important;
  margin-bottom: 11pt !important;
}

.wcr-word-subject > strong {
  display: inline-block !important;
  width: 0.5in !important;
  margin-left: -0.5in !important;
}

/* Reference: keep the complete information on one line */
.wcr-word-reference {
  margin-left: 0 !important;
  padding-left: 0 !important;
  text-indent: 0 !important;
  margin-top: 0 !important;
  margin-bottom: 11pt !important;
  white-space: nowrap !important;
}



.wcr-word-reference > strong:first-child {
  display: inline-block;
  width: 0.5in;
}

.wcr-word-reference > strong:not(:first-child) {
  display: inline;
  width: auto;
}

/* Introductory paragraph: first line unchanged, continuation at Sir/Madam alignment */
.wcr-word-letter > p:last-child {
  margin-left: 0 !important;
  padding-left: 0 !important;
  text-indent: 0.5in !important;
  margin-top: 11pt !important;
  margin-bottom: 11pt !important;
}

/* One line of space after report tables on pages 1Ã¢â‚¬â€œ4 */
.wcr-word-page:not(.wcr-jir-page) .wcr-word-table {
  margin-bottom: 11pt !important;
}
/* Consistent 10.5pt body text across all five pages */
.wcr-word-document {
  font-size: 10.5pt !important;
}

 .wcr-word-document p,
.wcr-word-document td,
.wcr-word-document th,
.wcr-word-document li {
  font-size: 10.5pt !important;
}

/* JIR page regular text */
.wcr-jir-sheet,
.wcr-jir-sheet * {
  font-size: 10.5pt !important;
}

/* Preserve main report headings */
.wcr-word-title {
  font-size: 14pt !important;
}
.wcr-word-title span {
  font-size: 10.5pt !important;
}
.wcr-word-heading {
  font-size: 10pt !important;
}

/* Preserve JIR main headings */
.wcr-jir-header .wcr-jir-company-name {
  font-size: 18pt !important;
}
.wcr-jir-sheet .wcr-jir-title {
  font-size: 14pt !important;
}
        `}</style>
      </>
    );
  }
  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6">
      {/* FORM HEADER */}
      <div className="mb-6 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            {isViewMode
  ? "View Work Completion Report"
  : isEditMode
    ? "Edit Work Completion Report"
    : "Create Work Completion Report"}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Enter the details required for the work completion report.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/work-completion-report")}
          className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 font-semibold text-gray-700 hover:bg-gray-100"
        >
          <ArrowLeft size={18} />
          Back
        </button>
      </div>

      {/* REPORT DETAILS */}
      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-lg font-bold text-gray-800">
          Report Details
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          
          {renderField(["approval_number", "Approval No."])}
          {renderField(["approval_date", "Approval Date", "date"])}
          {renderField(["application_number", "Application No."])}
        </div>
      </div>

      {/* CUSTOMER DETAILS */}
      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-lg font-bold text-gray-800">
          Customer Details
        </h2>

        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              Select Customer *
            </label>

            <select
  value={customerId}
  disabled={isViewMode}
  onChange={(event) => handleCustomerChange(event.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Select Customer</option>

              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.customer_name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">
                Applicant Name
              </label>
              <input
                value={customerName}
                readOnly
                className="w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">
                Applicant Address
              </label>
              <textarea
                rows={3}
                value={applicantAddress}
                readOnly
                className="w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-semibold text-gray-700">
                Installation Address
              </label>
              <textarea
                rows={3}
                value={installationAddress}
                readOnly
                className="w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2"
              />
            </div>
          </div>
        </div>
      </div>

      {/* SECTIONS A TO M */}
      {sections.map((section) => (
        <div
          key={section.title}
          className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
        >
          <h2 className="mb-4 border-b border-gray-100 pb-3 text-lg font-bold text-gray-800">
            {section.title}
          </h2>

    {section.title === "H. Details of Earthing" ? (
  <div className="overflow-x-auto">
    <table className="w-full border-collapse border border-gray-300 text-sm">
      <thead>
        <tr className="bg-gray-100">
          <th className="w-16 border border-gray-300 p-3 text-center">
            S. No.
          </th>
          <th className="border border-gray-300 p-3 text-left">
            Particulars
          </th>
          <th className="w-64 border border-gray-300 p-3 text-left">
            Details
          </th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td className="border border-gray-300 p-3 text-center">1.</td>
          <td className="border border-gray-300 p-3">
            Earth resistance (Shall be less than 2 Ohms)
          </td>
          <td className="border border-gray-300 p-3 font-semibold">
            {form.earth_resistance}
          </td>
        </tr>
        <tr>
          <td className="border border-gray-300 p-3 text-center">2.</td>
          <td className="border border-gray-300 p-3">
            Size of the Earth wire / flat*
          </td>
          <td className="border border-gray-300 p-3 font-semibold">
            {form.earth_wire_size}
          </td>
        </tr>
        <tr>
          <td className="border border-gray-300 p-3 text-center">3.</td>
          <td className="border border-gray-300 p-3">
            <div className="font-medium mb-2">
              Two separate Earthing points
            </div>
            <div className="py-1">Modules & DC Surge arrester</div>
            <div className="py-1">
              Inverter, AC Surge protection device & Lightning Arrester
            </div>
          </td>
          <td className="border border-gray-300 p-3 font-semibold">
            <div className="py-1">{form.earth_points_modules}</div>
            <div className="py-1">{form.earth_points_inverter}</div>
          </td>
        </tr>
        <tr>
          <td className="border border-gray-300 p-3 text-center">4.</td>
          <td className="border border-gray-300 p-3">Size & Type</td>
          <td className="border border-gray-300 p-3 font-semibold">
            {form.earth_size_type}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
) : section.title ===
  "I. Details of Net Meter Details (Please enclose the test report of the bi-directional meter tested at the laboratory of the Discom)" ? (
  <div className="overflow-x-auto">
    <table className="w-full border-collapse border border-gray-300 text-sm">
      <thead>
        <tr className="bg-gray-100">
          <th className="w-16 border border-gray-300 p-3 text-center">
            S. No.
          </th>
          <th className="border border-gray-300 p-3 text-left">
            Particulars
          </th>
          <th className="w-64 border border-gray-300 p-3 text-left">
            Details
          </th>
        </tr>
      </thead>
      <tbody>
        {[
          ["1.", "Make", form.net_meter_make],
          ["2.", "Serial No.", form.net_meter_serial_no],
          ["3.", "Capacity", form.net_meter_capacity],
          ["4.", "Type / Model", form.net_meter_type_model],
          ["5.", "Single phase / Three phase", form.net_meter_phase],
          ["6.", "CT Ratio", form.net_meter_ct_ratio],
          ["7.", "Date of test by MT, DISCOM", form.net_meter_test_date],
        ].map(([number, label, value]) => (
          <tr key={number}>
            <td className="border border-gray-300 p-3 text-center">
              {number}
            </td>
            <td className="border border-gray-300 p-3">{label}</td>
            <td className="border border-gray-300 p-3 font-semibold">
              {value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
) : (
  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
    {section.fields.map(renderField)}
  </div>
)}

{section.title === "G. Details of Battery Bank" && (
  <div className="mt-5 overflow-x-auto">
    <table className="w-full border-collapse border border-gray-300 text-sm">
      <thead>
        <tr className="bg-gray-100">
          <th className="border border-gray-300 p-3 text-left">S. No.</th>
          <th className="border border-gray-300 p-3 text-left">Details</th>
          <th className="border border-gray-300 p-3 text-left">Value</th>
        </tr>
      </thead>
      <tbody>
        {[
          ["1", "Number of cells in series", "battery_series"],
          ["2", "Number of cells in parallel", "battery_parallel"],
          ["3", "Total capacity in AH", "battery_total_ah"],
          ["4", "Total battery bank voltage", "battery_total_voltage"],
        ].map(([number, label, key]) => (
          <tr key={key}>
            <td className="border border-gray-300 p-3">{number}</td>
            <td className="border border-gray-300 p-3">{label}</td>
            <td className="border border-gray-300 p-2">
              <input
                type="text"
                value={form[key] || ""}
                readOnly={isViewMode || form.battery_manufacturer === "N/A"}
                onChange={(event) => updateField(key, event.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)}
        </div>
      ))}

      {/* JOINT INSPECTION */}
      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 border-b border-gray-100 pb-3 text-lg font-bold text-gray-800">
          Joint Inspection Report
        </h2>

        <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              Name of Beneficiary
            </label>
            <input
              value={customerName}
              readOnly
              className="w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              Address of installation with PIN code
            </label>
            <textarea
              rows={2}
              value={installationAddress}
              readOnly
              className="w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2"
            />
          </div>

          {inspectionFields.map(renderField)}

          <div className="space-y-1">
  <label className="block text-sm font-semibold text-gray-700">
    Latitude
  </label>
  <input
    type="text"
    value={formatCoordinate(form.latitude)}
    readOnly
    className="w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2"
  />
</div>

<div className="space-y-1">
  <label className="block text-sm font-semibold text-gray-700">
    Longitude
  </label>
  <input
    type="text"
    value={formatCoordinate(form.longitude)}
    readOnly
    className="w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2"
  />
</div>
        </div>
      </div>

      {/* PROJECT COST */}
      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-lg font-bold text-gray-800">
          Project Cost Details
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {costFields.map(renderField)}
        </div>
      </div>

      {/* SAVE */}
      {!isViewMode && (
  <div className="mb-8 flex justify-end">
    {/* Keep your existing Save Report button here */}
  </div>
)}

      <div className="mb-8 flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={loading}
          className="flex items-center gap-2 rounded-xl bg-green-600 px-7 py-3 font-bold text-white shadow-sm transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Save size={19} />
          {loading ? "Saving..." : "Save Report"}
        </button>
      </div>
    </div>
  );
}



















