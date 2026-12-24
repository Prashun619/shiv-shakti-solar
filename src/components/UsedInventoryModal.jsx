import { useEffect, useState } from "react";

import { getCustomers } from "../services/customersService";
import { getProjects } from "../services/projectsService";
import { getAvailableProductSerials } from "../services/serialManagementService";

import {
  getUsedInventory,
  addUsedInventory,
  updateUsedInventory,
  calculateFIFOCost,
  validateLiveStock,
} from "../services/usedInventoryService";

import {
  getMasterInventory,
  getInventory,
} from "../services/inventoryService";

// ============================================================
// INITIAL FORM
// ============================================================

function getPlantSizeNumber(value) {
  return Number(
    String(value || "").replace(/[^0-9.]/g, "")
  );
}

function getFixedInstallationCharge(plantSize, fallback = 0) {
  const size = getPlantSizeNumber(plantSize);

  if (size === 3 || size === 3.5) return 4850;
  if (size === 5) return 5500;

  return Number(fallback || 0);
}

function getLatestCustomerProject(projectList, customerId) {
  return (Array.isArray(projectList) ? projectList : [])
    .filter(
      (project) =>
        String(project.customer_id) === String(customerId)
    )
    .sort((a, b) =>
      String(b.project_no || "").localeCompare(
        String(a.project_no || ""),
        undefined,
        { numeric: true }
      )
    )[0] || null;
}
const INITIAL_FORM = {
  customer_id: "",
  project_no: "",
  plant_size: "",
  location: "",
  plant_installation: "",
  subsidy_status: "",
  total_plant_cost: 0,

  agreement_charges: 250,
  aggregate_charges: 0,
  bhada: 0,
  cement_charges: 0,
  installation_charges: 0,
  je_charges: 3300,
  load_extention: 0,
  meter_connection_charge: 0,
  meter_name_change_charge: 0,
  meter_change_charge: 0,
  net_meetering: 0,
  sand_charges: 0,
  vendor_charges: 0,
};

// ============================================================
// CALCULATE UNIT COST FROM INVENTORY RECORD
// ============================================================
//
// IMPORTANT:
//
// Inventory `unit_cost` is the FINAL purchase unit cost.
//
// It already includes:
//   1. Product purchase price
//   2. GST
//   3. Allocated transportation
//
// Therefore transportation MUST NOT be added again when
// `unit_cost` exists.
//
// Legacy fallback is kept only for old inventory records
// where `unit_cost` does not exist.
// ============================================================

function calculateInventoryUnitCost(item) {
  if (!item) return 0;

  // ============================================================
  // PRIMARY SOURCE
  // ============================================================
  // `unit_cost` is the final calculated unit purchase cost.
  // It already includes allocated transportation.
  // ============================================================

  const unitCost = Number(item.unit_cost);

  if (Number.isFinite(unitCost)) {
    return unitCost;
  }

  // ============================================================
  // LEGACY FALLBACK
  // ============================================================
  // Used only when an old Inventory record does not contain
  // a valid unit_cost.
  //
  // price + GST + transportation
  // ============================================================

  const price = Number(item.price ?? 0);
  const cgst = Number(item.cgst ?? 0);
  const sgst = Number(item.sgst ?? 0);
  const transportation = Number(item.transportation ?? 0);

  const gstAmount =
    (price * (cgst + sgst)) / 100;

  return (
    price +
    gstAmount +
    transportation
  );
}

// ============================================================
// GET LATEST INVENTORY RECORD
// ============================================================
//
// Priority:
//   1. Latest date
//   2. Latest created_at when dates are identical
//
// This makes sure Material Consumption always uses the latest
// purchase cost for the matching product.
// ============================================================

function getLatestInventoryRecord(records) {
  if (!Array.isArray(records) || records.length === 0) {
    return null;
  }

  return [...records].sort((a, b) => {
    // ==========================================================
    // 1. SAME ORDER AS INVENTORY VIEW
    // ==========================================================
    // Inventory View uses:
    //
    //   date DESC
    //   id DESC
    //
    // Therefore Material Consumption must use exactly
    // the same ordering.
    // ==========================================================

    const dateA = new Date(
      a?.date || 0
    ).getTime();

    const dateB = new Date(
      b?.date || 0
    ).getTime();

    if (dateB !== dateA) {
      return dateB - dateA;
    }

    // ==========================================================
    // 2. SAME DATE -> LATEST INVENTORY ROW BY ID
    // ==========================================================

    const idA = Number(a?.id || 0);
    const idB = Number(b?.id || 0);

    return idB - idA;
  })[0];
}

// ============================================================
// NORMALIZE PRODUCT NAME
// ============================================================

function normalizeName(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

// ============================================================
// GET UNIT PRICE FROM INVENTORY VIEW
// ============================================================
//
// Material Consumption must use the SAME unit_cost that is
// shown in Inventory View.
//
// Priority:
// 1. Exact inventory row from fifo_allocations.inventory_id
// 2. Matching product/company/specification inventory row
// 3. Saved old unit_price only as final fallback
//
// This is especially important for EXISTING consumption records
// whose old saved unit_price may be incorrect.
//

function getInventoryUnitPriceForSavedProduct(
  savedProduct,
  inventoryData
) {
  if (
    !savedProduct ||
    !Array.isArray(inventoryData)
  ) {
    return Number(
      savedProduct?.unit_price || 0
    );
  }

  // ==========================================================
  // 1. EXACT INVENTORY ROW FROM FIFO ALLOCATION
  // ==========================================================

  const allocations =
    Array.isArray(
      savedProduct.fifo_allocations
    )
      ? savedProduct.fifo_allocations
      : [];

  for (const allocation of allocations) {
    const inventoryId =
      allocation?.inventory_id;

    if (!inventoryId) {
      continue;
    }

    const inventoryRow =
      inventoryData.find(
        (row) =>
          String(row?.id) ===
          String(inventoryId)
      );

    if (inventoryRow) {
      const unitCost =
        Number(
          inventoryRow.unit_cost
        );

      if (
        Number.isFinite(unitCost) &&
        unitCost > 0
      ) {
        return unitCost;
      }
    }
  }

  // ==========================================================
  // 2. MATCH PRODUCT + COMPANY + SPECIFICATION
  // ==========================================================

  const productName =
    normalizeName(
      savedProduct.product_name
    );

  const company =
    normalizeName(
      savedProduct.company
    );

  const specification =
    normalizeName(
      savedProduct.specification
    );

  const matchingRows =
    inventoryData
      .filter((row) => {
        if (row?.active === false) {
          return false;
        }

        const sameProduct =
          normalizeName(
            row?.product_name
          ) === productName;

        const sameCompany =
          normalizeName(
            row?.company
          ) === company;

        const sameSpecification =
          normalizeName(
            row?.specification
          ) === specification;

        return (
          sameProduct &&
          sameCompany &&
          sameSpecification
        );
      })
      .sort((a, b) => {
        // Inventory View order:
        // date DESC, id DESC
        const dateA =
          new Date(
            a?.date || 0
          ).getTime();

        const dateB =
          new Date(
            b?.date || 0
          ).getTime();

        if (dateB !== dateA) {
          return dateB - dateA;
        }

        const idA =
          Number(a?.id || 0);

        const idB =
          Number(b?.id || 0);

        return idB - idA;
      });

  // ==========================================================
  // 3. USE INVENTORY UNIT COST
  // ==========================================================

  if (matchingRows.length > 0) {
    const unitCost =
      Number(
        matchingRows[0]?.unit_cost
      );

    if (
      Number.isFinite(unitCost) &&
      unitCost > 0
    ) {
      return unitCost;
    }
  }

  // ==========================================================
  // 4. FINAL FALLBACK
  // ==========================================================

  return Number(
    savedProduct.unit_price || 0
  );
}

// ============================================================
// MASTER INVENTORY LIVE STOCK
// ============================================================

function getMasterLiveStock(masterItem) {
  if (!masterItem) return 0;

  // Master Inventory is the SINGLE SOURCE OF TRUTH.

  const possibleValues = [
    masterItem.remaining,
    masterItem.remaining_quantity,
    masterItem.available_quantity,
    masterItem.stock,
    masterItem.quantity,
  ];

  for (const value of possibleValues) {
    const n = Number(value);

    if (
      Number.isFinite(n) &&
      n >= 0
    ) {
      return n;
    }
  }

  return 0;
}

// ============================================================
// COMPONENT
// ============================================================


// ============================================================
// REGISTERED SERIAL SEARCH PICKER
// ============================================================

function RegisteredSerialPicker({
  index,
  value,
  options = [],
  selectedValues = [],
  loading = false,
  onChange,
  placeholder,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");

  const currentValue = String(value || "").trim();

  const currentOption = options.find(
    (option) =>
      normalizeName(option.serial_number) ===
      normalizeName(currentValue)
  );

  const isLegacyValue =
    Boolean(currentValue) && !currentOption;

  const filteredOptions = options.filter((option) => {
    const serial = String(option.serial_number || "").trim();

    if (!serial) return false;

    const alreadySelected = selectedValues.some(
      (selected, selectedIndex) =>
        selectedIndex !== index &&
        normalizeName(selected) === normalizeName(serial)
    );

    if (alreadySelected) return false;

    const searchText = String(option.serial_number || "").toLowerCase();

    return searchText.includes(query.trim().toLowerCase());
  });

  const selectSerial = (serial) => {
    onChange(serial);
    setQuery("");
    setIsOpen(false);
  };

  return (
    <div className="w-full min-w-[220px]">
      <div className="flex items-center gap-1">
        <input
          type="text"
          value={isOpen ? query : currentValue}
          onFocus={() => {
            setQuery("");
            setIsOpen(true);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="border border-gray-300 rounded-lg p-2.5 w-full min-w-0 bg-white focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-purple-400"
        />

        {currentValue && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              setQuery("");
              setIsOpen(false);
            }}
            title="Clear serial selection"
            className="px-2 py-2 text-red-600 hover:bg-red-50 rounded-lg"
          >
            X
          </button>
        )}
      </div>

      {isOpen && (
        <div className="mt-1 border border-gray-300 rounded-lg bg-white shadow-sm max-h-48 overflow-y-auto">
          {loading && (
            <div className="px-3 py-2 text-sm text-gray-500">
              Loading available serials...
            </div>
          )}

          {!loading && isLegacyValue && (
            <button
              type="button"
              onClick={() => selectSerial(currentValue)}
              className="w-full text-left px-3 py-2 text-sm border-b border-gray-100 bg-amber-50 hover:bg-amber-100"
            >
              <span className="block font-medium text-gray-800">
                Keep existing: {currentValue}
              </span>
              <span className="block text-xs text-amber-700">
                Historical serial Ã¢â‚¬â€ not registered in serial inventory
              </span>
            </button>
          )}

          {!loading &&
            filteredOptions.map((option) => (
              <button
                type="button"
                key={option.id}
                onClick={() => selectSerial(option.serial_number)}
                className="w-full text-left px-3 py-2 text-sm border-b border-gray-100 last:border-b-0 hover:bg-purple-50"
              >
                <span className="block font-medium text-gray-800">
                  {option.serial_number}
                </span>
              </button>
            ))}

          {!loading &&
            filteredOptions.length === 0 &&
            !isLegacyValue && (
              <div className="px-3 py-2 text-sm text-gray-500">
                No available registered serials found.
              </div>
            )}

          {!loading && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setIsOpen(false);
              }}
              className="w-full text-left px-3 py-2 text-xs text-gray-500 hover:bg-gray-50"
            >
              Close list
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function UsedInventoryModal({
  open,
  item,
  onClose,
  onSaved,
}) {
  // ==========================================================
  // CUSTOMER / PROJECT
  // ==========================================================

  const [customers, setCustomers] =
    useState([]);

  const [projects, setProjects] =
    useState([]);

  // ==========================================================
  // MATERIALS
  // ==========================================================

  const [materials, setMaterials] =
    useState([]);

  const [materialLoading, setMaterialLoading] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  // ==========================================================
  // FORM
  // ==========================================================

  const [form, setForm] = useState({
    ...INITIAL_FORM,
  });

  // ==========================================================
  // PANEL / INVERTER SERIAL NUMBERS
  // ==========================================================

  const [serialNumbers, setSerialNumbers] =
    useState({
      panel: [],
      inverter: [],
    });

  // ==========================================================
  // MANUAL INVERTER MODELS
  // ==========================================================

  const [inverterModels, setInverterModels] =
    useState([]);
  const [serialOptions, setSerialOptions] = useState({
    panel: [],
    inverter: [],
  });

  const [serialOptionsLoading, setSerialOptionsLoading] = useState({
    panel: false,
    inverter: false,
  });

  const [serialLookupError, setSerialLookupError] = useState("");

  // ==========================================================
  // LOAD AVAILABLE REGISTERED PANEL / INVERTER SERIALS
  // ==========================================================

  const panelInventoryId =
    materials.find(
      (material) =>
        material.is_variant &&
        normalizeName(material.category) === "panel"
    )?.selected_master_id || null;

  const inverterInventoryId =
    materials.find(
      (material) =>
        material.is_variant &&
        normalizeName(material.category) === "inverter"
    )?.selected_master_id || null;

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    async function loadSerialOptions() {

      setSerialLookupError("");

      setSerialOptionsLoading({
        panel: Boolean(panelInventoryId),
        inverter: Boolean(inverterInventoryId),
      });

      try {
        const [panelRows, inverterRows] = await Promise.all([
          panelInventoryId
            ? getAvailableProductSerials(panelInventoryId, item?.id || null)
            : Promise.resolve([]),

          inverterInventoryId
            ? getAvailableProductSerials(inverterInventoryId, item?.id || null)
            : Promise.resolve([]),
        ]);

        if (cancelled) return;

        setSerialOptions({
          panel: panelRows || [],
          inverter: inverterRows || [],
        });
      } catch (error) {
        if (cancelled) return;

        console.error("Serial lookup failed:", error);

        setSerialOptions({
          panel: [],
          inverter: [],
        });

        setSerialLookupError(
          error?.message || "Unable to load registered serial numbers."
        );
      } finally {
        if (!cancelled) {
          setSerialOptionsLoading({
            panel: false,
            inverter: false,
          });
        }
      }
    }

    loadSerialOptions();

    return () => {
      cancelled = true;
    };
  }, [open, item?.id, panelInventoryId, inverterInventoryId]);

  // ==========================================================
  // SERIAL NUMBER HELPERS
  // ==========================================================

  function resizeSerialNumbers(
    type,
    qty
  ) {
    const count = Math.max(
      0,
      Number(qty || 0)
    );

    setSerialNumbers((prev) => {
      const existing = Array.isArray(
        prev[type]
      )
        ? prev[type]
        : [];

      return {
        ...prev,

        [type]: Array.from(
          { length: count },
          (_, index) =>
            existing[index] || ""
        ),
      };
    });
  }

  function handleSerialNumberChange(
    type,
    index,
    value
  ) {
    setSerialNumbers((prev) => {
      const updated = Array.isArray(
        prev[type]
      )
        ? [...prev[type]]
        : [];

      updated[index] = value;

      return {
        ...prev,
        [type]: updated,
      };
    });
  }

  // ==========================================================
  // MANUAL INVERTER MODEL CHANGE
  // ==========================================================

  function handleInverterModelChange(
    index,
    value
  ) {
    setInverterModels((prev) => {
      const updated = Array.isArray(
        prev
      )
        ? [...prev]
        : [];

      updated[index] = value;

      return updated;
    });
  }

  // ==========================================================
  // GET SELECTED VARIANT MATERIAL
  // ==========================================================

  function getSelectedVariantMaterial(
    type
  ) {
    const normalizedType =
      normalizeName(type);

    return materials.find(
      (material) =>
        material.is_variant &&
        normalizeName(
          material.category
        ) === normalizedType
    );
  }

  // ==========================================================
  // KEEP SERIAL / MODEL ARRAYS EQUAL TO QTY
  // ==========================================================

  useEffect(() => {
    const panelMaterial =
      materials.find(
        (material) =>
          material.is_variant &&
          normalizeName(
            material.category
          ) === "panel"
      );

    const inverterMaterial =
      materials.find(
        (material) =>
          material.is_variant &&
          normalizeName(
            material.category
          ) === "inverter"
      );

    const panelQty = Number(
      panelMaterial?.qty || 0
    );

    const inverterQty = Number(
      inverterMaterial?.qty || 0
    );

    // ========================================================
    // PANEL / INVERTER SERIAL NUMBERS
    // ========================================================

    setSerialNumbers((prev) => {
      const panelExisting =
        Array.isArray(prev.panel)
          ? prev.panel
          : [];

      const inverterExisting =
        Array.isArray(prev.inverter)
          ? prev.inverter
          : [];

      const panelUpdated =
        Array.from(
          { length: panelQty },
          (_, index) =>
            panelExisting[index] || ""
        );

      const inverterUpdated =
        Array.from(
          { length: inverterQty },
          (_, index) =>
            inverterExisting[index] || ""
        );

      const panelChanged =
  panelUpdated.length !==
    panelExisting.length ||
  panelUpdated.some(
    (value, index) =>
      value !==
      panelExisting[index]
  );

      const inverterChanged =
        inverterUpdated.length !==
          inverterExisting.length ||
        inverterUpdated.some(
          (value, index) =>
            value !==
            inverterExisting[index]
        );

      if (
        !panelChanged &&
        !inverterChanged
      ) {
        return prev;
      }

      return {
        panel: panelUpdated,
        inverter: inverterUpdated,
      };
    });

    // ========================================================
    // INVERTER MODELS
    // ========================================================

    setInverterModels((prev) => {
      const existing =
        Array.isArray(prev)
          ? prev
          : [];

      const updated = Array.from(
        { length: inverterQty },
        (_, index) =>
          existing[index] || ""
      );

      const changed =
        updated.length !==
          existing.length ||
        updated.some(
          (value, index) =>
            value !==
            existing[index]
        );

      return changed
        ? updated
        : prev;
    });
  }, [materials]);

  // ==========================================================
  // LOAD DATA
  // ==========================================================

  useEffect(() => {
    if (!open) return;

    async function loadData() {
      setLoading(true);
      setMaterialLoading(true);

      try {
        const [
          customerData,
          projectData,
          usedInventoryData,
          inventoryData,
          masterInventoryData,
        ] = await Promise.all([
          getCustomers(),
          getProjects(),
          getUsedInventory(),
          getInventory(),
          getMasterInventory(),
        ]);

        console.log(
  "MASTER C CHANNEL:",
  masterInventoryData.filter(
    (item) =>
      String(item.product_name || "")
        .toLowerCase()
        .includes("c channel")
  )
);

        // ======================================================
        // PROJECTS
        // ======================================================

        setProjects(projectData || []);

        // ======================================================
        // CUSTOMERS ALREADY HAVING MATERIAL CONSUMPTION
        // ======================================================

        const consumedCustomerIds =
          new Set(
            (usedInventoryData || []).map(
              (record) =>
                String(
                  record.customer_id
                )
            )
          );

        // ======================================================
        // AVAILABLE CUSTOMERS
        // ======================================================

        const availableCustomers =
          (customerData || []).filter(
            (customer) => {
              if (
                item &&
                String(customer.id) ===
                  String(item.customer_id)
              ) {
                return true;
              }

              return !consumedCustomerIds.has(
                String(customer.id)
              );
            }
          );

        // ======================================================
        // FIRST CREATED CUSTOMER FIRST
        // ======================================================

        availableCustomers.sort(
          (a, b) => {
            const dateA = new Date(
              a.created_at || 0
            ).getTime();

            const dateB = new Date(
              b.created_at || 0
            ).getTime();

            return dateA - dateB;
          }
        );

        setCustomers(
          availableCustomers
        );

        // ======================================================
        // RESTORE EDITING RECORD
        // ======================================================

        if (item) {
          console.log(
            "FULL EDIT ITEM:",
            item
          );

          console.log(
            "CHARGE FIELDS:",
            {
              name_change_charges:
                item.name_change_charges,

              meter_name_change_charge:
                item.meter_name_change_charge,

              meter_change_charges:
                item.meter_change_charges,

              meter_change_charge:
                item.meter_change_charge,

              additional_charges:
                item.additional_charges,
            }
          );

          console.log(
            "ADDITIONAL CHARGES FULL JSON:",
            JSON.stringify(
              item.additional_charges,
              null,
              2
            )
          );

          console.log(
            "EDIT ITEM ADDITIONAL CHARGES:",
            {
              gitti_charges:
                item.gitti_charges,

              aggregate_charges:
                item.aggregate_charges,

              bhada_charges:
                item.bhada_charges,

              cement_charges:
                item.cement_charges,

              sand_charges:
                item.sand_charges,

              installation_charges:
                item.installation_charges,

              je_charges:
                item.je_charges,

              load_extension_charges:
                item.load_extension_charges,

              meter_connection_charges:
                item.meter_connection_charges,

              name_change_charges:
                item.name_change_charges,

              net_metering_charges:
                item.net_metering_charges,

              vendor_charges:
                item.vendor_charges,

              additional_charges:
                item.additional_charges,
            }
          );

          setForm((prev) => ({
            ...prev,

            customer_id:
              item.customer_id || "",

            project_no:
              getLatestCustomerProject(
                projectData,
                item.customer_id
              )?.project_no || item.project_no || "",

            plant_size:
              item.plant_size || "",

            location:
              item.location || "",

            plant_installation:
              item.plant_installation || "",

            subsidy_status:
              item.subsidy_status || "Pending",

            total_plant_cost:
              Number(
                item.total_plant_cost || 0
              ),

              // Agreement Charges
agreement_charges: 250,

            // Gitti / Aggregate
            aggregate_charges:
              Number(
                item.aggregate_charges ??
                  item.gitti_charges ??
                  item
                    .additional_charges
                    ?.aggregate_charges ??
                  item
                    .additional_charges
                    ?.gitti_charges ??
                  0
              ),

            // Bhada
            bhada:
              Number(
                item.bhada_charges ??
                  item.bhada ??
                  item
                    .additional_charges
                    ?.bhada_charges ??
                  0
              ),

            // Cement
            cement_charges:
              Number(
                item.cement_charges ??
                  item.cement ??
                  item
                    .additional_charges
                    ?.cement_charges ??
                  0
              ),

            // Installation
            installation_charges: getFixedInstallationCharge(item.plant_size, item.installation_charges ?? item.additional_charges?.installation_charges ?? 0),

            // JE
            je_charges: 3300,

            // Load Extension
            load_extention:
              Number(
                item.load_extension_charges ??
                  item.load_extention ??
                  item
                    .additional_charges
                    ?.load_extension_charges ??
                  0
              ),

            // Meter Connection
            meter_connection_charge:
              Number(
                item.meter_connection_charges ??
                  item.meter_connection_charge ??
                  item
                    .additional_charges
                    ?.meter_connection_charges ??
                  0
              ),

            // Meter Name Change
            meter_name_change_charge:
              Number(
                item.name_change_charges ??
                  item.meter_name_change_charge ??
                  item
                    .additional_charges
                    ?.name_change_charges ??
                  item
                    .additional_charges
                    ?.meter_name_change_charge ??
                  0
              ),

            // Meter Change
            meter_change_charge:
              Number(
                item.meter_change_charges ??
                  item.meter_change_charge ??
                  item
                    .additional_charges
                    ?.meter_change_charges ??
                  item
                    .additional_charges
                    ?.meter_change_charge ??
                  0
              ),

            // Net Metering
            net_meetering:
              Number(
                item.net_metering_charges ??
                  item.net_meetering ??
                  item
                    .additional_charges
                    ?.net_metering_charges ??
                  item
                    .additional_charges
                    ?.net_meetering ??
                  0
              ),

            // Sand
            sand_charges:
              Number(
                item.sand_charges ??
                  item.sand ??
                  item
                    .additional_charges
                    ?.sand_charges ??
                  0
              ),

            // Vendor
            vendor_charges:
              Number(
                item.vendor_charges ??
                  item
                    .additional_charges
                    ?.vendor_charges ??
                  0
              ),
          }));

          // ====================================================
          // RESTORE SAVED PANEL / INVERTER SERIAL NUMBERS
          // ====================================================

          const savedProducts =
            Array.isArray(item.products)
              ? item.products
              : [];

          const savedPanel =
            savedProducts.find(
              (product) =>
                normalizeName(
                  product.category
                ) === "panel" ||
                normalizeName(
                  product.product_name
                ) === "panel"
            );

          const savedInverter =
            savedProducts.find(
              (product) =>
                normalizeName(
                  product.category
                ) === "inverter" ||
                normalizeName(
                  product.product_name
                ) === "inverter"
            );

          // ====================================================
          // RESTORE PANEL / INVERTER SERIAL NUMBERS
          // ====================================================

          setSerialNumbers({
            panel: Array.isArray(
              savedPanel?.serial_numbers
            )
              ? savedPanel.serial_numbers
              : [],

            inverter: Array.isArray(
              savedInverter?.serial_numbers
            )
              ? savedInverter.serial_numbers
              : [],
          });

          // ====================================================
          // RESTORE MANUAL INVERTER MODELS
          // ====================================================

          setInverterModels(
            Array.isArray(
              savedInverter?.inverter_models
            )
              ? savedInverter.inverter_models
              : []
          );
        } else {
          setForm({
            ...INITIAL_FORM,
          });

          // ====================================================
          // NEW CONSUMPTION
          // ====================================================

          setSerialNumbers({
            panel: [],
            inverter: [],
          });

          setInverterModels([]);
        }

        // ======================================================
        // INVENTORY DATA
        // ======================================================

        const inventory =
          inventoryData || [];

        const masterInventory =
          masterInventoryData || [];

        console.log(
          "PANEL RECORDS JSON:",
          JSON.stringify(
            masterInventory.filter(
              (item) =>
                normalizeName(
                  item.category
                ) === "panel"
            ),
            null,
            2
          )
        );

        console.log(
          "INVERTER RECORDS JSON:",
          JSON.stringify(
            masterInventory.filter(
              (item) =>
                normalizeName(
                  item.category
                ) === "inverter"
            ),
            null,
            2
          )
        );

        // ======================================================
        // BUILD NORMAL MATERIAL LIST
        // ======================================================

        const normalMaterials = [];

        console.log(
          "STEP 1 - normalMaterials CREATED"
        );

        // ======================================================
        // PANEL VARIANTS
        // ======================================================

        const panelVariants =
          masterInventory
            .filter((item) => {
              return (
                normalizeName(
                  item.category
                ) === "panel"
              );
            })
            .map((masterItem) => {
              const company =
                String(
                  masterItem.company ||
                    ""
                ).trim();

              const specification =
                String(
                  masterItem.specification ||
                    ""
                ).trim();

              const displayName =
                `${company} ${specification}`.trim();

              const stock =
  getMasterLiveStock(
    masterItem
  );

// ======================================================
// EDIT MODE
// ======================================================
// When editing an existing consumption, the currently
// consumed Panel quantity is already deducted from live
// stock. Add that saved quantity back temporarily so the
// same Panel variant remains available for editing.
//
// New consumption:
//   normal live-stock filtering remains unchanged.
//
// Existing consumption:
//   current saved Panel is allowed even when live stock = 0.
// ======================================================

let editableStock =
  Number(stock || 0);

if (
  item &&
  Array.isArray(item.products)
) {
  const savedPanel =
    item.products.find(
      (product) =>
        normalizeName(
          product?.category
        ) === "panel" &&
        normalizeName(
          product?.company
        ) ===
          normalizeName(
            company
          ) &&
        normalizeName(
          product?.specification
        ) ===
          normalizeName(
            specification
          )
    );

  if (savedPanel) {
    editableStock +=
      Number(
        savedPanel.quantity ??
          savedPanel.qty ??
          0
      );
  }
}

// Do not show out-of-stock panel variants
// unless this is the Panel currently used
// by the consumption being edited.
if (
  editableStock <= 0
) {
  return null;
}

              const matchingInventory =
                inventory.filter(
                  (inventoryItem) => {
                    return (
                      normalizeName(
                        inventoryItem.product_name
                      ) === "panel" &&
                      normalizeName(
                        inventoryItem.company
                      ) ===
                        normalizeName(
                          company
                        ) &&
                      normalizeName(
                        inventoryItem.specification
                      ) ===
                        normalizeName(
                          specification
                        )
                    );
                  }
                );

              // =================================================
// FIFO OLDEST PURCHASE RECORD
// =================================================

const inventoryItem =
  matchingInventory.length > 0
    ? [...matchingInventory].sort(
        (a, b) => {
          const dateA =
            new Date(
              a.date || 0
            ).getTime();

          const dateB =
            new Date(
              b.date || 0
            ).getTime();

          if (dateA !== dateB) {
            return dateA - dateB;
          }

          return String(
            a.id || ""
          ).localeCompare(
            String(b.id || "")
          );
        }
      )[0]
    : null;

const unitPrice =
  calculateInventoryUnitCost(
    inventoryItem
  );

              console.log(
                "FIFO PANEL INVENTORY COST:",
                {
                  company,
                  specification,
                  inventoryItem,
                  unitCost:
                    inventoryItem?.unit_cost,
                  calculatedUnitPrice:
                    unitPrice,
                }
              );

            return {
  master_id:
    masterItem.id,

  product_name:
    displayName,

  company,

  specification,

  stock:
    Number(stock),

  unit:
    masterItem.unit ||
    inventoryItem?.unit ||
    "Nos",

  unit_price:
    Number(unitPrice),
};
            })
            .filter(Boolean)
            .sort(
              (a, b) =>
                a.product_name.localeCompare(
                  b.product_name,
                  undefined,
                  {
                    sensitivity:
                      "base",
                  }
                )
            );

        // ======================================================
        // INVERTER VARIANTS
        // ======================================================

        const inverterVariants =
          masterInventory
            .filter((item) => {
              return (
                normalizeName(
                  item.category
                ) === "inverter"
              );
            })
            .map((masterItem) => {
              const company =
                String(
                  masterItem.company ||
                    ""
                ).trim();

              const specification =
                String(
                  masterItem.specification ||
                    ""
                ).trim();

              const inverterModel =
                String(
                  masterItem.inverter_model || ""
                ).trim();

              const formattedSpecification =
                specification
                  .replace(
                    /\s*kw\s*/gi,
                    "KW"
                  )
                  .replace(
                    /\s+/g,
                    " "
                  );

              const displayName =
                `${company} ${formattedSpecification}`.trim();

              const stock =
  getMasterLiveStock(
    masterItem
  );

// Allow the already-saved inverter to remain available in Edit,
// even when its current Master Inventory stock is zero.
const isSavedInverter =
  item &&
  Array.isArray(item.products) &&
  item.products.some((savedProduct) => {
    const savedCategory = normalizeName(savedProduct.category);
    const savedName = normalizeName(savedProduct.product_name);
    const savedModel = normalizeName(
      Array.isArray(savedProduct.inverter_models)
        ? savedProduct.inverter_models[0]
        : savedProduct.inverter_model || ""
    );

    return (
      (savedCategory === "inverter" || savedName === "inverter") &&
      normalizeName(savedProduct.company) === normalizeName(company) &&
      normalizeName(savedProduct.specification) === normalizeName(specification) &&
      (!savedModel || savedModel === normalizeName(inverterModel))
    );
  });

if (Number(stock) <= 0 && !isSavedInverter) {
  return null;
}

              const matchingInventory =
                inventory.filter(
                  (inventoryItem) => {
                    return (
                      normalizeName(
                        inventoryItem.product_name
                      ) ===
                        "inverter" &&
                      normalizeName(
                        inventoryItem.company
                      ) ===
                        normalizeName(
                          company
                        ) &&
                      normalizeName(
                        inventoryItem.specification
                      ) ===
                        normalizeName(
                          specification
                        )
                    );
                  }
                );

              // =================================================
// FIFO OLDEST PURCHASE RECORD
// =================================================

const inventoryItem =
  matchingInventory.length > 0
    ? [...matchingInventory].sort(
        (a, b) => {
          const dateA =
            new Date(
              a.date || 0
            ).getTime();

          const dateB =
            new Date(
              b.date || 0
            ).getTime();

          if (dateA !== dateB) {
            return dateA - dateB;
          }

          return String(
            a.id || ""
          ).localeCompare(
            String(b.id || "")
          );
        }
      )[0]
    : null;

const unitPrice =
  calculateInventoryUnitCost(
    inventoryItem
  );

              console.log(
                "FIFO INVERTER INVENTORY COST:",
                {
                  company,
                  specification,
                  inventoryItem,
                  unitCost:
                    inventoryItem?.unit_cost,
                  calculatedUnitPrice:
                    unitPrice,
                }
              );

             return {
  master_id:
    masterItem.id,

  product_name:
    displayName,

  company,

  specification,
  inverter_model: inverterModel,

  stock:
    Number(stock),

  unit:
    masterItem.unit ||
    inventoryItem?.unit ||
    "Nos",

  unit_price:
    Number(unitPrice),
};
            })
            .filter(Boolean)
            .sort(
              (a, b) =>
                a.product_name.localeCompare(
                  b.product_name,
                  undefined,
                  {
                    sensitivity:
                      "base",
                  }
                )
            );

        console.log(
          "STEP 2 - VARIANTS BUILT",
          {
            panelVariants,
            inverterVariants,
          }
        );

        // ======================================================
        // ADD PANEL
        // ======================================================

        if (panelVariants.length > 0) {
          normalMaterials.push({
            id: "panel",

            product_name: "Panel",

            category: "Panel",

            is_variant: true,

            variants:
              panelVariants,

            selected_variant:
              "",

            stock: 0,

            unit_price: 0,

            qty: 0,
          });
        }

        // ======================================================
        // ADD INVERTER
        // ======================================================

        if (
          inverterVariants.length > 0
        ) {
          normalMaterials.push({
            id: "inverter",

            product_name:
              "Inverter",

            category:
              "Inverter",

            is_variant: true,

            variants:
              inverterVariants,

            selected_variant:
              "",

            stock: 0,

            unit_price: 0,

            qty: 0,
          });
        }

        // ======================================================
        // NORMAL PRODUCTS
        // ======================================================

        masterInventory
          .filter((masterItem) => {
            const category =
              normalizeName(
                masterItem.category
              );

            const productName =
              normalizeName(
                masterItem.product_name
              );

            const isPanel =
              category === "panel" ||
              productName === "panel" ||
              productName.includes(
                "panel"
              );

            const isInverter =
              category === "inverter" ||
              productName === "inverter" ||
              productName.includes(
                "inverter"
              );

            return (
              !isPanel &&
              !isInverter
            );
          })
          .forEach((masterItem) => {
            const productName =
              String(
                masterItem.product_name ||
                  ""
              ).trim();

            if (!productName) {
              return;
            }

            const category =
              String(
                masterItem.category ||
                  ""
              ).trim();

          const productNameLower =
  String(
    masterItem.product_name || ""
  )
    .trim()
    .toLowerCase();

const is9ftCChannel =
  productNameLower ===
  "c channel 140x50x2 mm 9ft";

const is21ftCChannel =
  productNameLower ===
  "c channel 140x50x2 mm 21ft" ||
  productNameLower ===
  "rafter 80*40*2 mm 21ft" ||
  productNameLower ===
  "purlin 41*41*2 mm 21ft" ||
  productNameLower === "sloted purlin 41*41*2 mm 21ft";

const isCChannel =
  is9ftCChannel ||
  is21ftCChannel;

const stock =
  isCChannel
    ? Math.max(
        0,
        Number(
          masterItem.purchased_quantity || 0
        ) *
          Number(
            masterItem.length_ft || 0
          ) -
          Number(
            masterItem.used_quantity || 0
          )
      )
    : getMasterLiveStock(
        masterItem
      );
            const matchingInventory =
              inventory.filter(
                (inventoryItem) => {
                  const sameProduct =
                    normalizeName(
                      inventoryItem.product_name
                    ) ===
                    normalizeName(
                      productName
                    );

                  const sameCompany =
                    !masterItem.company ||
                    normalizeName(
                      inventoryItem.company
                    ) ===
                      normalizeName(
                        masterItem.company
                      );

                  const sameSpecification =
                    !masterItem.specification ||
                    normalizeName(
                      inventoryItem.specification
                    ) ===
                      normalizeName(
                        masterItem.specification
                      );

                  return (
                    sameProduct &&
                    sameCompany &&
                    sameSpecification
                  );
                }
              );

            // =================================================
// FIFO OLDEST PURCHASE RECORD
// =================================================

const inventoryItem =
  matchingInventory.length > 0
    ? [...matchingInventory].sort(
        (a, b) => {
          const dateA =
            new Date(
              a.date || 0
            ).getTime();

          const dateB =
            new Date(
              b.date || 0
            ).getTime();

          if (dateA !== dateB) {
            return dateA - dateB;
          }

          return String(
            a.id || ""
          ).localeCompare(
            String(b.id || "")
          );
        }
      )[0]
    : null;

    console.log(
  "NORMAL PRODUCT UNIT DEBUG:",
  {
    productName,
    masterUnit: masterItem?.unit,
    inventoryUnit: inventoryItem?.unit,
    inventoryItem,
    masterItem,
  }
);

let unitPrice =
  calculateInventoryUnitCost(
    inventoryItem
  );

// ======================================================
// C CHANNEL COST PER FOOT
// ======================================================
//
// Inventory unit_cost = cost per complete piece.
// Material Consumption quantity = feet.
//
// Example:
// 9ft channel = 1203.60 / 9 = 133.7333 per ft
// 21ft channel = 2607.80 / 21 = 124.1810 per ft
//
// ======================================================

if (isCChannel) {
  unitPrice =
    Number(unitPrice || 0);
}

            console.log(
              "C CHANNEL / NORMAL PRODUCT INVENTORY COST:",
              {
                productName,
                company:
                  masterItem.company,
                specification:
                  masterItem.specification,
                inventoryItem,
                unitCost:
                  inventoryItem?.unit_cost,
                calculatedUnitPrice:
                  unitPrice,
              }
            );

            // Do not show products with zero stock
if (Number(stock) <= 0) {
  return;
}

            normalMaterials.push({
  id:
    masterItem.id ||
    `${productName}-${masterItem.company || ""}-${masterItem.specification || ""}`,

  product_name:
    productName,

  category:
    category,

  company:
    String(
      masterItem.company ||
        ""
    ).trim(),

  specification:
    String(
      masterItem.specification ||
        ""
    ).trim(),

  // C Channel source length
  length_ft:
    isCChannel
      ? Number(
          masterItem.length_ft || 0
        )
      : null,

  source_length_ft:
    isCChannel
      ? Number(
          masterItem.length_ft || 0
        )
      : null,

  is_variant: false,

  variants: [],

  selected_variant:
    "",

  selected_master_id:
    "",

        // Do not add out-of-stock products
    ...(Number(stock) > 0
      ? {
          stock:
            Number(stock),

          unit:
            masterItem.unit ||
            inventoryItem?.unit ||
            "Nos",
        }
      : null),

  unit_price:
    Number(unitPrice),

  qty: 0,
});
          });

        // ======================================================
        // RESTORE SAVED MATERIALS
        // ======================================================

        let restoredMaterials = [
          ...normalMaterials,
        ];

        if (
          item &&
          Array.isArray(item.products)
        ) {
          const savedProducts =
            item.products || [];

          savedProducts.forEach(
            (savedProduct) => {
              const savedName =
                normalizeName(
                  savedProduct.product_name
                );

              const savedCategory =
                normalizeName(
                  savedProduct.category
                );

              const savedCompany =
                normalizeName(
                  savedProduct.company
                );

              const savedSpecification =
                normalizeName(
                  savedProduct.specification
                );

              const savedInverterModel =
                normalizeName(
                  Array.isArray(savedProduct.inverter_models)
                    ? savedProduct.inverter_models[0]
                    : savedProduct.inverter_model || ""
                );

              const savedQty =
                Number(
                  savedProduct.quantity ??
                    savedProduct.qty ??
                    0
                );

              const savedUnitPrice =
  getInventoryUnitPriceForSavedProduct(
    savedProduct,
    inventoryData
  );

              // ------------------------------------------------
              // PANEL / INVERTER
              // ------------------------------------------------

              if (
                savedCategory ===
                  "panel" ||
                savedCategory ===
                  "inverter"
              ) {
                const variantRow =
                  restoredMaterials.find(
                    (material) =>
                      material.is_variant &&
                      normalizeName(
                        material.category
                      ) ===
                        savedCategory
                  );

                if (variantRow) {
                  const variant =
                    variantRow.variants.find(
                      (v) =>
                        normalizeName(
                          v.company
                        ) ===
                          savedCompany &&
                        normalizeName(
                          v.specification
                        ) ===
                          savedSpecification &&
                        (
                          savedCategory !== "inverter" ||
                          !savedInverterModel ||
                          normalizeName(v.inverter_model) === savedInverterModel
                        )
                    );

                  if (variant) {
                    variantRow.selected_variant =
                      variant.product_name;

                    variantRow.selected_master_id =
                      variant.master_id;

                    variantRow.company =
                      variant.company;

                    variantRow.specification =
                      variant.specification;

                    variantRow.inverter_model =
                      variant.inverter_model || "";

                    variantRow.stock =
                      Number(
                        variant.stock ||
                          0
                      ) +
                      savedQty;

                    variantRow.unit_price =
                      savedUnitPrice ||
                      Number(
                        variant.unit_price ||
                          0
                      );

                    variantRow.qty =
                      savedQty;
                  } else {
                    // Saved variant no longer exists
                    // in Master Inventory.

                    variantRow.selected_variant =
                      `${savedProduct.company || ""} ${
                        savedProduct.specification ||
                        ""
                      }`.trim();

                    variantRow.selected_master_id =
                      savedProduct.master_id ||
                      "";

                    variantRow.company =
                      savedProduct.company ||
                      "";

                    variantRow.specification =
                      savedProduct.specification ||
                      "";

                    variantRow.inverter_model =
                      Array.isArray(savedProduct.inverter_models)
                        ? String(savedProduct.inverter_models[0] || "").trim()
                        : String(savedProduct.inverter_model || "").trim();

                    variantRow.stock =
                      savedQty;

                    variantRow.unit_price =
                      savedUnitPrice;

                    variantRow.qty =
                      savedQty;
                  }

                  return;
                }
              }

              // ------------------------------------------------
              // NORMAL PRODUCT
              // ------------------------------------------------

              const existingIndex =
                restoredMaterials.findIndex(
                  (material) => {
                    const sameName =
                      normalizeName(
                        material.product_name
                      ) ===
                      savedName;

                    const sameCompany =
                      normalizeName(
                        material.company ||
                          ""
                      ) ===
                      savedCompany;

                    const sameSpecification =
                      normalizeName(
                        material.specification ||
                          ""
                      ) ===
                      savedSpecification;

                    return (
                      sameName &&
                      sameCompany &&
                      sameSpecification
                    );
                  }
                );

              // ------------------------------------------------
              // EXISTING MASTER INVENTORY PRODUCT
              // ------------------------------------------------

              if (
                existingIndex !== -1
              ) {
                const material =
                  restoredMaterials[
                    existingIndex
                  ];

                

                    restoredMaterials[
  existingIndex
] = {
  ...material,

  stock:
    Number(
      material.stock ||
        0
    ) +
    savedQty,

  qty:
    savedQty,

  unit_price:
    savedUnitPrice ||
    Number(
      material.unit_price ||
        0
    ),

 unit:
  material.unit ||
  savedProduct.unit ||
  "Nos",

                  company:
                    savedProduct.company ??
                    material.company ??
                    "",

                  specification:
                    savedProduct.specification ??
                    material.specification ??
                    "",
                };

                return;
              }

              // ------------------------------------------------
              // OLD PRODUCT NO LONGER IN MASTER INVENTORY
              // ------------------------------------------------

              restoredMaterials.push({
                id:
                  savedProduct.master_id ||
                  `saved-${savedName}-${Date.now()}-${Math.random()}`,

                product_name:
                  savedProduct.product_name ||
                  "",

                category:
                  savedProduct.category ||
                  "",

                    unit:
    savedProduct.unit ||
    "Nos",

                company:
                  savedProduct.company ||
                  "",

                specification:
                  savedProduct.specification ||
                  "",

                is_variant:
                  false,

                variants: [],

                selected_variant:
                  "",

                selected_master_id:
                  savedProduct.master_id ||
                  "",

                stock:
                  savedQty,

                unit_price:
                  savedUnitPrice,

                qty:
                  savedQty,
              });
            }
          );
        }

        // ======================================================
        // ALPHABETICAL ORDER
        // ======================================================

        restoredMaterials.sort(
          (a, b) =>
            String(
              a.product_name || ""
            ).localeCompare(
              String(
                b.product_name || ""
              ),
              undefined,
              {
                sensitivity:
                  "base",
              }
            )
        );

        console.log(
          "STEP 3 - RESTORED MATERIALS",
          JSON.stringify(
            restoredMaterials,
            null,
            2
          )
        );

        setMaterials(
          restoredMaterials
        );
      } catch (error) {
        console.error(
          "Failed to load material consumption data:",
          error
        );

        alert(
          error?.message ||
            "Failed to load customer, project and inventory data."
        );
      } finally {
        setLoading(false);
        setMaterialLoading(false);
      }
    }

    loadData();
  }, [open, item]);

  // ==========================================================
  // CUSTOMER CHANGE
  // ==========================================================

  function handleCustomerChange(e) {
    const customerId =
      e.target.value;

    if (!customerId) {
      setForm({
        ...INITIAL_FORM,
      });

      return;
    }

    const customer =
      customers.find(
        (c) =>
          String(c.id) ===
          String(customerId)
      );

    const customerProject =
      getLatestCustomerProject(
        projects,
        customerId
      );

    setForm((prev) => ({
      ...prev,

      customer_id:
        customerId,

      project_no:
        customerProject?.project_no ||
        "",

      plant_size:
        customer?.plant_size ||
        customerProject?.project_size ||
        "",

      location:
        customer?.location ||
        "",
    }));
  }

  // ==========================================================
  // SELECT PANEL / INVERTER VARIANT
  // ==========================================================

  function handleVariantChange(
    materialId,
    masterId
  ) {
    const currentMaterial =
      materials.find(
        (material) =>
          material.id ===
          materialId
      );

    // --------------------------------------------------------
    // RESET PANEL SERIALS
    // --------------------------------------------------------

    if (
      currentMaterial?.is_variant &&
      normalizeName(
        currentMaterial.category
      ) === "panel"
    ) {
      setSerialNumbers((prev) => ({
        ...prev,
        panel: [],
      }));
    }

    // --------------------------------------------------------
    // RESET INVERTER SERIALS + MODELS
    // --------------------------------------------------------

    if (
      currentMaterial?.is_variant &&
      normalizeName(
        currentMaterial.category
      ) === "inverter"
    ) {
      setSerialNumbers((prev) => ({
        ...prev,
        inverter: [],
      }));

      setInverterModels([]);
    }

    setMaterials((prev) =>
      prev.map((material) => {
        if (
          material.id !==
          materialId
        ) {
          return material;
        }

        const selectedVariant =
          (
            material.variants ||
            []
          ).find(
            (variant) =>
              String(
                variant.master_id
              ) ===
              String(masterId)
          );

        if (!selectedVariant) {
          return {
            ...material,

            selected_variant:
              "",

            selected_master_id:
              "",

            company: "",

            specification: "",

            inverter_model: "",

            stock: 0,

            unit_price: 0,

            qty: 0,
          };
        }

        return {
          ...material,

          selected_variant:
            selectedVariant.product_name,

          selected_master_id:
            selectedVariant.master_id,

          company:
            selectedVariant.company ||
            "",

          specification:
            selectedVariant.specification ||
            "",

          inverter_model:
            selectedVariant.inverter_model || "",

          stock:
  Number(
    selectedVariant.stock ||
      0
  ),

unit:
  selectedVariant.unit ||
  "Nos",

unit_price:
  Number(
    selectedVariant.unit_price ||
      0
  ),

qty: 0,
        };
      })
    );
  }

  // ==========================================================
  // MATERIAL QTY CHANGE
  // ==========================================================

  function handleMaterialQtyChange(
    materialId,
    value
  ) {
    // --------------------------------------------------------
    // EMPTY VALUE
    // --------------------------------------------------------

    if (value === "") {
      const selectedMaterial =
        materials.find(
          (material) =>
            material.id ===
            materialId
        );

      // Reset Panel serials

      if (
        selectedMaterial?.is_variant &&
        normalizeName(
          selectedMaterial.category
        ) === "panel"
      ) {
        setSerialNumbers((prev) => ({
          ...prev,
          panel: [],
        }));
      }

      // Reset Inverter serials + models

      if (
        selectedMaterial?.is_variant &&
        normalizeName(
          selectedMaterial.category
        ) === "inverter"
      ) {
        setSerialNumbers((prev) => ({
          ...prev,
          inverter: [],
        }));

        setInverterModels([]);
      }

      setMaterials((prev) =>
        prev.map((material) =>
          material.id ===
          materialId
            ? {
                ...material,
                qty: 0,
              }
            : material
        )
      );

      return;
    }

    const qty =
      Number(value);

    if (
      Number.isNaN(qty) ||
      qty < 0
    ) {
      return;
    }

    setMaterials((prev) =>
      prev.map((material) => {
        if (
          material.id !==
          materialId
        ) {
          return material;
        }

        // ------------------------------------------------------
        // PANEL / INVERTER MUST HAVE VARIANT
        // ------------------------------------------------------

        if (
          material.is_variant &&
          !material.selected_variant
        ) {
          alert(
            `Please select ${material.product_name} variant first.`
          );

          return material;
        }

       const availableStock =
  Number(
    material.stock || 0
  );

const productName =
  normalizeName(
    material.product_name
  );

const isCChannel =
  productName ===
    "c channel 140x50x2 mm 9ft" ||
  productName ===
    "c channel 140x50x2 mm 21ft" ||
  productName ===
    "rafter 80*40*2 mm 21ft" ||
  productName ===
    "purlin 41*41*2 mm 21ft" ||
    productName === "sloted purlin 41*41*2 mm 21ft";

if (isCChannel) {
  // C Channel Qty is entered in FEET.
  //
  // material.stock is also maintained as TOTAL FEET.
  //
  // Therefore validation is:
  // entered feet <= available feet.

 if (qty > availableStock) {
  alert(
    `Only ${availableStock} ${formatMaterialUnit(material)} of ${material.product_name} available in Master Inventory.`
  );

  return {
    ...material,
    qty: availableStock,
  };
}
} else {
  if (qty > availableStock) {
    alert(
      `Only ${availableStock} ${
        material.selected_variant ||
        material.product_name
      } available in Master Inventory.`
    );

    return {
      ...material,
      qty: availableStock,
    };
  }
}

        return {
          ...material,
          qty,
        };
      })
    );
  }

  // ==========================================================
  // DELETE MATERIAL
  // ==========================================================

  function handleDeleteMaterial(
    materialId
  ) {
    const material =
      materials.find(
        (item) =>
          item.id === materialId
      );

    // --------------------------------------------------------
    // DELETE PANEL
    // --------------------------------------------------------

    if (
      material?.is_variant &&
      normalizeName(
        material.category
      ) === "panel"
    ) {
      setSerialNumbers((prev) => ({
        ...prev,
        panel: [],
      }));
    }

    // --------------------------------------------------------
    // DELETE INVERTER
    // --------------------------------------------------------

    if (
      material?.is_variant &&
      normalizeName(
        material.category
      ) === "inverter"
    ) {
      setSerialNumbers((prev) => ({
        ...prev,
        inverter: [],
      }));

      setInverterModels([]);
    }

    setMaterials((prev) =>
      prev.filter(
        (item) =>
          item.id !==
          materialId
      )
    );
  }

  // ==========================================================
  // SAVE MATERIAL CONSUMPTION
  // ==========================================================

  // ==========================================================
  // LIVE FIFO PRICE PREVIEW - ADD MODE ONLY
  // Uses the same FIFO calculation as saving, for all products.
  // ==========================================================

  useEffect(() => {
    if (!open || item?.id) return;

    let cancelled = false;

    async function updateFIFOPreview() {
      try {
        const previewProducts = materials
          .map((material, index) => {
            const selectedVariant = material.is_variant
              ? (material.variants || []).find(
                  (variant) =>
                    String(variant.master_id) ===
                    String(material.selected_master_id)
                )
              : null;

            const productName = material.is_variant
              ? material.product_name === "Panel"
                ? "Panel"
                : "Inverter"
              : material.product_name;

            const company = material.is_variant
              ? selectedVariant?.company ||
                material.company ||
                ""
              : material.company || "";

            const specification = material.is_variant
              ? selectedVariant?.specification ||
                material.specification ||
                ""
              : material.specification || "";

            const masterId = material.is_variant
              ? selectedVariant?.master_id ||
                material.selected_master_id ||
                null
              : material.id || null;

            const normalizedProductName = String(productName || "").trim().toLowerCase();
            const isCChannel =
              normalizedProductName.includes("c channel") ||
              normalizedProductName === "rafter 80*40*2 mm 21ft" ||
              normalizedProductName === "purlin 41*41*2 mm 21ft" ||
              normalizedProductName === "sloted purlin 41*41*2 mm 21ft";

            const lengthFt = Number(
              material.length_ft ||
              material.source_length_ft ||
              material.used_length_ft ||
              0
            );

            return {
              _previewMaterialIndex: index,
              product_name: productName,
              category: material.category || "",
              company,
              specification,
              master_id: masterId,
              quantity: Number(material.qty || 0),
              unit: String(material.unit || (isCChannel ? "Ft" : "Nos")),
              length_ft: lengthFt,
              source_length_ft: lengthFt,
              unit_price: Number(material.unit_price || 0),
              total: 0,
            };
          })
          .filter((product) => product.quantity > 0);

        if (previewProducts.length === 0) return;

        // One call is important: FIFO availability is shared across products.
        const validatedProducts =
  await validateLiveStock(previewProducts);

const fifoProducts =
  await calculateFIFOCost(validatedProducts);

        if (cancelled || !Array.isArray(fifoProducts)) return;

        setMaterials((previous) =>
          previous.map((material, index) => {
            const calculated = fifoProducts.find(
              (product) => product._previewMaterialIndex === index
            );

            if (!calculated) return material;

            const nextPrice = Number(calculated.unit_price || 0);
            const currentPrice = Number(material.unit_price || 0);

            if (Math.abs(nextPrice - currentPrice) < 0.005) {
              return material;
            }

            return {
              ...material,
              unit_price: nextPrice,
            };
          })
        );
      } catch (error) {
        console.error("FIFO preview calculation failed:", error);
      }
    }

    updateFIFOPreview();

    return () => {
      cancelled = true;
    };
  }, [open, item?.id, materials]);
  async function handleSave() {
    // --------------------------------------------------------
    // VALIDATE CUSTOMER
    // --------------------------------------------------------

    if (!form.customer_id) {
      alert(
        "Please select a customer."
      );

      return;
    }

    if (!form.plant_installation) {
      alert("Please select Plant Installation status.");
      return;
    }

    if (!form.subsidy_status) {
      alert("Please select Subsidy Status.");
      return;
    }

    // --------------------------------------------------------
    // VALIDATE PROJECT
    // --------------------------------------------------------

    if (!form.project_no) {
      alert(
        "Project number is missing."
      );

      return;
    }

    // ========================================================
    // VALIDATE PANEL SERIAL NUMBERS
    // ========================================================

    const panelMaterial =
      materials.find(
        (material) =>
          material.is_variant &&
          normalizeName(
            material.category
          ) === "panel"
      );

    const panelQty = Number(
      panelMaterial?.qty || 0
    );

    if (panelQty > 0) {
      const panelSerials =
        Array.isArray(
          serialNumbers.panel
        )
          ? serialNumbers.panel.slice(
              0,
              panelQty
            )
          : [];

      const missingPanelSerial =
        panelSerials.some(
          (serial) =>
            !String(
              serial || ""
            ).trim()
        );

      if (
        missingPanelSerial ||
        panelSerials.length !==
          panelQty
      ) {
        alert(
          `Please enter all ${panelQty} Panel Serial Numbers.`
        );

        return;
      }
    }

    // ========================================================
    // VALIDATE INVERTER SERIAL NUMBERS
    // ========================================================

    const inverterMaterial =
      materials.find(
        (material) =>
          material.is_variant &&
          normalizeName(
            material.category
          ) === "inverter"
      );

    const inverterQty =
      Number(
        inverterMaterial?.qty ||
          0
      );

    if (inverterQty > 0) {
      const inverterSerials =
        Array.isArray(
          serialNumbers.inverter
        )
          ? serialNumbers.inverter.slice(
              0,
              inverterQty
            )
          : [];

      const missingInverterSerial =
        inverterSerials.some(
          (serial) =>
            !String(
              serial || ""
            ).trim()
        );

      if (
        missingInverterSerial ||
        inverterSerials.length !==
          inverterQty
      ) {
        alert(
          `Please enter all ${inverterQty} Inverter Serial Numbers.`
        );

        return;
      }
    }

    // ========================================================
    // VALIDATE SELECTED INVENTORY INVERTER MODEL
    // ========================================================

    if (
      inverterQty > 0 &&
      !String(inverterMaterial?.inverter_model || "").trim()
    ) {
      alert(
        "Please select an Inverter Model from Inventory."
      );

      return;
    }

    // ========================================================
    // BUILD PRODUCTS TO SAVE
    // ========================================================

    const productsToSave = [];

    materials
      .filter(
        (material) =>
          Number(
            material.qty || 0
          ) > 0
      )
      .forEach((material) => {
        const qty =
          Number(
            material.qty || 0
          );

        const unitPrice =
          Number(
            material.unit_price ||
              0
          );

        // ==================================================
        // SELECTED VARIANT
        // ==================================================

        const selectedVariant =
          material.is_variant
            ? (
                material.variants ||
                []
              ).find(
                (variant) =>
                  String(
                    variant.master_id
                  ) ===
                  String(
                    material.selected_master_id
                  )
              )
            : null;

        // ==================================================
        // PRODUCT NAME
        // ==================================================

        const productName =
          material.is_variant
            ? material.product_name ===
              "Panel"
              ? "Panel"
              : "Inverter"
            : material.product_name;

        // ==================================================
        // COMPANY
        // ==================================================

        const company =
          material.is_variant
            ? selectedVariant
                ?.company ||
              material.company ||
              ""
            : material.company ||
              "";

        // ==================================================
        // SPECIFICATION
        //
        // IMPORTANT:
        // Keep this for inventory identification.
        // It is NOT the manually entered inverter model.
        // ==================================================

        const specification =
          material.is_variant
            ? selectedVariant
                ?.specification ||
              material.specification ||
              ""
            : material.specification ||
              "";

        // ==================================================
        // MASTER ID
        // ==================================================

        const masterId =
          material.is_variant
            ? selectedVariant
                ?.master_id ||
              material.selected_master_id ||
              null
            : material.id ||
              null;

        // ==================================================
        // SERIAL NUMBERS
        // ==================================================

        let productSerialNumbers =
          [];

        // PANEL SERIAL NUMBERS

        if (
          material.is_variant &&
          normalizeName(
            material.category
          ) === "panel"
        ) {
          productSerialNumbers =
            Array.isArray(
              serialNumbers.panel
            )
              ? serialNumbers.panel
                  .slice(0, qty)
                  .map((serial) =>
                    String(
                      serial || ""
                    ).trim()
                  )
              : [];
        }

        // INVERTER SERIAL NUMBERS

        if (
          material.is_variant &&
          normalizeName(
            material.category
          ) === "inverter"
        ) {
          productSerialNumbers =
            Array.isArray(
              serialNumbers.inverter
            )
              ? serialNumbers.inverter
                  .slice(0, qty)
                  .map((serial) =>
                    String(
                      serial || ""
                    ).trim()
                  )
              : [];
        }

        // ==================================================
        // INVENTORY-SELECTED INVERTER MODEL
        // Keep the array format for older records.
        // ==================================================

        let productInverterModels = [];

        if (
          material.is_variant &&
          normalizeName(material.category) === "inverter"
        ) {
          const selectedInverterModel =
            String(material.inverter_model || "").trim();

          productInverterModels =
            Array(qty).fill(selectedInverterModel);
        }

        const cChannelLengthFt =
  Number(
    material.length_ft ||
    material.source_length_ft ||
    material.used_length_ft ||
    0
  );

console.log("FINAL MATERIAL SAVE DEBUG:", {
  productName,
  quantity: qty,
  materialUnit: material.unit,
  masterId,
  masterUnit: material?.unit,
});

        // ==================================================
        // SAVE MATERIAL
        // ==================================================

     productsToSave.push({
  product_name:
    productName,

  category:
    material.category ||
    "",

  company:
    company,

  specification:
    specification,

  master_id:
    masterId,

  quantity:
    qty,

  unit:
    String(
      material.unit ||
      (
        (
          String(productName || "").trim().toLowerCase().includes("c channel") ||
          ["rafter 80*40*2 mm 21ft", "purlin 41*41*2 mm 21ft", "sloted purlin 41*41*2 mm 21ft"].includes(
            String(productName || "").trim().toLowerCase()
          )
        )
          ? "Ft"
          : "Nos"
      )
    ),

  unit_price:
    unitPrice,

  total:
    qty * unitPrice,

  // ==================================================
  // C CHANNEL LENGTH
  // ==================================================

  length_ft:
    cChannelLengthFt,

  source_length_ft:
    cChannelLengthFt,

  // Panel / Inverter serial numbers
  serial_numbers:
    productSerialNumbers,

  // Manual inverter models
  inverter_models:
    productInverterModels,
});
      });

    // --------------------------------------------------------
    // VALIDATE PRODUCTS
    // --------------------------------------------------------

    if (
      productsToSave.length === 0
    ) {
      alert(
        "Please enter quantity for at least one material."
      );

      return;
    }

    // --------------------------------------------------------
    // TOTAL MATERIAL COST
    // --------------------------------------------------------

    const materialCost =
      productsToSave.reduce(
        (sum, product) =>
          sum +
          Number(
            product.total || 0
          ),
        0
      );

    // --------------------------------------------------------
    // ADDITIONAL CHARGES TOTAL
    // --------------------------------------------------------

    const additionalChargesTotal =
      250 +
      Number(
        form.aggregate_charges ||
          0
      ) +
      Number(
        form.bhada || 0
      ) +
      Number(
        form.cement_charges ||
          0
      ) +
      getFixedInstallationCharge(form.plant_size, form.installation_charges) +
      3300 +
      Number(
        form.load_extention ||
          0
      ) +
      Number(
        form.meter_connection_charge ||
          0
      ) +
      Number(
        form.meter_name_change_charge ||
          0
      ) +
      Number(
        form.meter_change_charge ||
          0
      ) +
      Number(
        form.net_meetering ||
          0
      ) +
      Number(
        form.sand_charges || 0
      ) +
      Number(
        form.vendor_charges ||
          0
      );

    // --------------------------------------------------------
    // TOTAL PLANT COST
    // --------------------------------------------------------

    const totalPlantCost =
      materialCost +
      additionalChargesTotal;

    // --------------------------------------------------------
    // PAYLOAD
    // --------------------------------------------------------

    const payload = {
      customer_id:
        form.customer_id,

      project_no:
        form.project_no,

      plant_size:
        form.plant_size,

      location:
        form.location,

      plant_installation:
        form.plant_installation,

      subsidy_status:
        form.subsidy_status,

      products:
        productsToSave,

      material_cost:
        materialCost,

      

      aggregate_charges:
        Number(
          form.aggregate_charges ||
            0
        ),

        agreement_charges: 250,
      

      bhada_charges:
        Number(
          form.bhada || 0
        ),

      cement_charges:
        Number(
          form.cement_charges ||
            0
        ),

      sand_charges:
        Number(
          form.sand_charges || 0
        ),

      installation_charges: getFixedInstallationCharge(form.plant_size, form.installation_charges),

      vendor_charges:
        Number(
          form.vendor_charges ||
            0
        ),

      load_extension_charges:
        Number(
          form.load_extention ||
            0
        ),

      net_metering_charges:
        Number(
          form.net_meetering ||
            0
        ),

      je_charges: 3300,

      name_change_charges:
        Number(
          form.meter_name_change_charge ||
            0
        ),

      meter_change_charges:
        Number(
          form.meter_change_charge ||
            0
        ),

      meter_connection_charges:
        Number(
          form.meter_connection_charge ||
            0
        ),

      total_plant_cost:
        totalPlantCost,
    };

    // ======================================================
    // DEBUG BEFORE SAVE
    // ======================================================

    console.log(
      "MATERIAL CONSUMPTION SAVE PAYLOAD:",
      payload
    );

const cChannelProduct =
  payload.products?.find((product) => {
    const name = String(product?.product_name || "").trim().toLowerCase();
    return (
      name.includes("c channel") ||
      name === "rafter 80*40*2 mm 21ft" ||
      name === "purlin 41*41*2 mm 21ft" ||
      name === "sloted purlin 41*41*2 mm 21ft"
    );
  });

const cChannelLength =
  Number(
    cChannelProduct?.length_ft ||
    cChannelProduct?.source_length_ft ||
    (String(cChannelProduct?.product_name || "").trim().toLowerCase() === "sloted purlin 41*41*2 mm 21ft" ? 21 : 0) ||
    String(cChannelProduct?.product_name || "")
      .match(/(\d+(?:\.\d+)?)\s*ft\b/i)?.[1] ||
    0
  );

console.log(
  "C CHANNEL EXACT FIELDS:",
  {
    product_name:
      cChannelProduct?.product_name,

    quantity:
      cChannelProduct?.quantity,

    length_ft:
      cChannelLength,

    source_length_ft:
      cChannelLength,

    master_id:
      cChannelProduct?.master_id,

    unit:
      cChannelProduct?.unit,
  }
);

    // ======================================================
    // SAVE
    // ======================================================

    try {
      setLoading(true);

console.log(
  "========== SERIAL SAVE DEBUG =========="
);

console.log(
  "SERIAL STATE:",
  JSON.stringify(
    serialNumbers,
    null,
    2
  )
);

console.log(
  "PRODUCTS TO SAVE:",
  JSON.stringify(
    productsToSave,
    null,
    2
  )
);

console.log(
  "PANEL PRODUCTS:",
  JSON.stringify(
    productsToSave.filter(
      (product) =>
        normalizeName(
          product.category
        ) === "panel"
    ),
    null,
    2
  )
);

console.log(
  "======================================="
);

      if (item?.id) {
        await updateUsedInventory(
          item.id,
          payload
        );
      } else {

        console.log("========== C CHANNEL DEBUG ==========");
console.log("FULL PAYLOAD:", payload);
console.log("PAYLOAD PRODUCTS:", payload?.products);

const cChannelProducts = (payload?.products || []).filter(
  (product) =>
    String(product?.product_name || "")
      .toLowerCase()
      .includes("c channel")
);

console.log(
  "C CHANNEL PRODUCTS:",
  JSON.stringify(cChannelProducts, null, 2)
);

console.log("========== END C CHANNEL DEBUG ==========");

if (Array.isArray(payload.products)) {
  payload.products = payload.products.map((product) => {
    const normalizedProductName = String(product?.product_name || "").trim().toLowerCase();
    const isCChannel =
      normalizedProductName.includes("c channel") ||
      normalizedProductName === "rafter 80*40*2 mm 21ft" ||
      normalizedProductName === "purlin 41*41*2 mm 21ft" ||
      normalizedProductName === "sloted purlin 41*41*2 mm 21ft";

    if (!isCChannel) {
      return product;
    }

    const channelLength =
      Number(
        product?.length_ft ||
        product?.source_length_ft ||
        (String(product?.product_name || "").trim().toLowerCase() === "sloted purlin 41*41*2 mm 21ft" ? 21 : 0) ||
        String(product?.product_name || "")
          .match(/(\d+(?:\.\d+)?)\s*ft\b/i)?.[1] ||
        0
      );

    console.log(
      "C CHANNEL LENGTH BEING SENT TO SAVE:",
      {
        product_name: product?.product_name,
        length_ft: channelLength,
        source_length_ft: channelLength,
      }
    );

    return {
      ...product,
      length_ft: channelLength,
      source_length_ft: channelLength,
    };
  });
}


        await addUsedInventory(
          payload
        );
      }

      onClose();

      if (onSaved) {
        Promise.resolve(
          onSaved()
        ).catch((error) => {
          console.error(
            "Failed to refresh Material Consumption:",
            error
          );
        });
      }
    } catch (error) {
      console.error(
        "Failed to save Material Consumption:",
        error
      );

      alert(
        error?.message ||
          "Failed to save Material Consumption."
      );
    } finally {
      setLoading(false);
    }
  }

  // ==========================================================
  // LIVE MATERIAL COST
  // ==========================================================

  const liveMaterialCost =
    materials.reduce(
      (sum, material) => {
        const qty =
          Number(
            material.qty || 0
          );

        const unitPrice =
          Number(
            material.unit_price ||
              0
          );

        return (
          sum +
          qty * unitPrice
        );
      },
      0
    );

  // ==========================================================
  // LIVE ADDITIONAL CHARGES
  // ==========================================================

  const selectedCustomer = customers.find(
    (customer) =>
      String(customer.id) === String(form.customer_id)
  );

  const isShivShaktiSolarEnergyVendor =
    String(selectedCustomer?.vendor_name || "")
      .trim()
      .toLowerCase() === "shiv shakti solar energy";
  const liveAdditionalCharges =
    Number(
      form.aggregate_charges ||
        0
    ) +

      250 +
  
    Number(
      form.bhada || 0
    ) +
    Number(
      form.cement_charges ||
        0
    ) +
    getFixedInstallationCharge(form.plant_size, form.installation_charges) +
    3300 +
    Number(
      form.load_extention ||
        0
    ) +
    Number(
      form.meter_connection_charge ||
        0
    ) +
    Number(
      form.meter_name_change_charge ||
        0
    ) +
    Number(
      form.meter_change_charge ||
        0
    ) +
    Number(
      form.net_meetering || 0
    ) +
    Number(
      form.sand_charges || 0
    ) +
    Number(
      form.vendor_charges || 0
    );

  // ==========================================================
  // LIVE TOTAL PLANT COST
  // ==========================================================

  const liveTotalPlantCost =
    form.customer_id
      ? liveMaterialCost + liveAdditionalCharges
      : 0;
  // ==========================================================
  // SERIAL NUMBER TABLE DATA
  // ==========================================================

  const panelMaterial =
    getSelectedVariantMaterial(
      "Panel"
    );

  const inverterMaterial =
    getSelectedVariantMaterial(
      "Inverter"
    );

  const panelQty =
    Number(
      panelMaterial?.qty || 0
    );

  const inverterQty =
    Number(
      inverterMaterial?.qty || 0
    );

   

  const serialRowCount =
    Math.max(
      panelQty,
      inverterQty
    );

    // TEMPORARY INVERTER DIAGNOSTICS
if (open && item) {
  console.log("EDIT INVERTER DIAGNOSTICS", {
    savedInverterProducts: (item.products || [])
      .filter((p) =>
        normalizeName(p.category) === "inverter" ||
        normalizeName(p.product_name) === "inverter"
      )
      .map((p) => ({
        category: p.category,
        product_name: p.product_name,
        company: p.company,
        quantity: p.quantity,
        qty: p.qty,
        inverter_model: p.inverter_model,
        inverter_models: p.inverter_models,
        serial_count: Array.isArray(p.serial_numbers)
          ? p.serial_numbers.filter(Boolean).length
          : 0,
      })),
    restoredInverterMaterials: materials
      .filter((m) =>
        m.is_variant &&
        normalizeName(m.category) === "inverter"
      )
      .map((m) => ({
        company: m.company,
        inverter_model: m.inverter_model,
        qty: m.qty,
        selected_variant: m.selected_variant,
      })),
    inverterModels,
    inverterSerialCount: serialNumbers.inverter.filter(Boolean).length,
    inverterSerialArrayLength: serialNumbers.inverter.length,
    inverterQty,
    panelQty,
  });
}

  // ==========================================================
  // CLOSE
  // ==========================================================

  if (!open) {
    return null;
  }

  // ==========================================================
  // UI
  // ==========================================================

  return (
    <div className="fixed inset-0 z-50 overflow-x-hidden bg-black/60">
      <div
        className="w-full h-full min-w-0 overflow-x-hidden overflow-y-auto bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50"
        onWheel={(e) => {
          if (
            e.target.type ===
            "number"
          ) {
            e.target.blur();
          }
        }}
      >
        <div className="w-full min-w-0 max-w-[1600px] mx-auto p-3 sm:p-8">

          {/* ==================================================
              HEADER
          ================================================== */}

          <div className="flex justify-between items-center mb-8">
            <div>
              <h2 className="text-3xl font-extrabold bg-gradient-to-r from-indigo-600 via-purple-600 to-blue-600 bg-clip-text text-transparent">
                {item
                  ? "Edit Material Consumption"
                  : "Add Material Consumption"}
              </h2>

              <p className="text-indigo-500 font-medium mt-1">
                Material Consumption {"\u2022"} Inventory Usage
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="bg-red-600 hover:bg-red-700 text-white px-5 py-2 rounded-lg"
            >
              Close
            </button>



          </div>

          {/* ==================================================
              CUSTOMER DETAILS
          ================================================== */}

          <div className="min-w-0 border border-blue-200 rounded-2xl p-3 sm:p-6 mb-8 bg-white/90 shadow-lg shadow-blue-100">
            <h3 className="text-xl font-bold mb-5 text-blue-700 flex items-center gap-2">
              <span className="w-2 h-7 bg-blue-600 rounded-full"></span>
              Customer Details
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">

              {/* CUSTOMER */}

              <div>
                <label className="block font-semibold mb-1">
                  Customer
                </label>

                <select
                  name="customer_id"
                  value={
                    form.customer_id
                  }
                  onChange={
                    handleCustomerChange
                  }
                  disabled={Boolean(
                    item
                  )}
                  className={`border p-2.5 rounded-lg w-full ${
                    item
                      ? "bg-gray-200 cursor-not-allowed"
                      : "bg-white"
                  }`}
                >
                  <option value="">
                    Select Customer
                  </option>

                  {customers.map(
                    (customer) => (
                      <option
                        key={
                          customer.id
                        }
                        value={
                          customer.id
                        }
                      >
                        {
                          customer.customer_name
                        }
                      </option>
                    )
                  )}
                </select>
              </div>

              {/* PROJECT NUMBER */}

              <div>
                <label className="block font-semibold mb-1">
                  Project Number
                </label>

                <input
                  type="text"
                  value={
                    form.project_no ||
                    ""
                  }
                  readOnly
                  className="border p-2.5 rounded-lg w-full bg-gray-100"
                />
              </div>

              {/* PLANT SIZE */}

              <div>
                <label className="block font-semibold mb-1">
                  Plant Size
                </label>

                <input
                  type="text"
                  value={
                    form.plant_size
                      ? `${form.plant_size} KW`
                      : ""
                  }
                  readOnly
                  className="border p-2.5 rounded-lg w-full bg-gray-100"
                />
              </div>

              {/* LOCATION */}

              <div>
                <label className="block font-semibold mb-1">
                  Location
                </label>

                <input
                  type="text"
                  value={
                    form.location ||
                    ""
                  }
                  readOnly
                  className="border p-2.5 rounded-lg w-full bg-gray-100"
                />
              </div>

              {/* PLANT INSTALLATION */}

              <div>
                <label className="block font-semibold mb-1">
                  Plant Installation <span className="text-red-600">*</span>
                </label>

                <select
                  name="plant_installation"
                  value={form.plant_installation || ""}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      plant_installation: e.target.value,
                    }))
                  }
                  required
                  className="border p-2.5 rounded-lg w-full bg-white"
                >
                  <option value="">Select</option>
                  <option value="Completed">Completed</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>

              {/* SUBSIDY STATUS */}

              <div>
                <label className="block font-semibold mb-1">
                  Subsidy Status <span className="text-red-600">*</span>
                </label>

                <select
                  name="subsidy_status"
                  value={form.subsidy_status || ""}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      subsidy_status: e.target.value,
                    }))
                  }
                  required
                  className="border p-2.5 rounded-lg w-full bg-white"
                >
                  <option value="">Select</option>
                  <option value="Pending">Pending</option>
                  <option value="Disbursed">Disbursed</option>
                </select>
              </div>

   {/* TOTAL PLANT COST + SAVE BUTTON */}
<div className="col-span-full flex items-end justify-between gap-4 mt-3 mb-4">

  <div className="flex-1">
    <label className="block font-semibold mb-1">
      Total Plant Cost
    </label>

    <input
      type="text"
      value={` ${liveTotalPlantCost.toFixed(2)}`}
      readOnly
      className="border-2 border-green-300 p-2.5 rounded-lg w-150 bg-gradient-to-r from-green-50 to-emerald-100 text-green-700 font-extrabold"
    />
  </div>


   <button
    type="button"
    onClick={handleSave}
    disabled={loading}
    className="px-8 py-3 rounded-xl bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white font-bold shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
  >
    {loading
      ? "Saving..."
      : item
      ? "Save"
      : "Save Material Consumption"}
  </button>
</div>
            
</div>
          </div>

          {/* ==================================================
              MATERIAL LIST
          ================================================== */}

          <div className="border border-indigo-200 rounded-2xl p-6 mb-8 bg-white/90 shadow-lg shadow-indigo-100">

            <div className="flex items-center justify-between mb-5">
              <h3 className="text-xl font-bold text-indigo-700 flex items-center gap-2">
                <span className="w-2 h-7 bg-indigo-600 rounded-full"></span>
                Material List
              </h3>
            </div>

            {materialLoading ? (
              <div className="text-center py-10 text-gray-500">
                Loading materials...
              </div>
            ) : materials.length ===
              0 ? (
              <div className="text-center py-10 text-gray-500">
                No materials available in stock.
              </div>
            ) : (
              <>
              <div className="sm:hidden space-y-3 mb-4">
                {materials.map((material) => {
                  const qty = Number(material.qty || 0);
                  const unitPrice = Number(material.unit_price || 0);
                  const total = qty * unitPrice;

                  const productName = String(material.product_name || "").trim().toLowerCase();
                  const isCChannel = (productName.includes("c channel") || productName === "rafter 80*40*2 mm 21ft" || productName === "purlin 41*41*2 mm 21ft" || productName === "sloted purlin 41*41*2 mm 21ft");
                  const liveStock = Math.max(0, Number(material.stock || 0) - qty);

                  const unit = String(material.unit || "").trim().toLowerCase();
                  let displayUnit = "Nos";

                  if (isCChannel || ["ft", "feet", "foot"].includes(unit)) {
                    displayUnit = "Ft";
                  } else if (["mtr", "meter", "metre", "meters", "metres"].includes(unit)) {
                    displayUnit = "Mtr";
                  } else if (["kg", "kgs"].includes(unit)) {
                    displayUnit = "Kg";
                  }

                  return (
                    <div key={material.id} className="min-w-0 rounded-xl border border-indigo-200 bg-white p-3 shadow-sm">
                      <div className="font-bold text-slate-800 break-words">
                        {material.product_name}
                      </div>

                      {material.is_variant && (
                        <select
                          value={material.selected_master_id || ""}
                          onChange={(e) => handleVariantChange(material.id, e.target.value)}
                          className="mt-2 w-full min-w-0 border border-indigo-300 rounded-lg p-2 bg-white text-sm"
                        >
                          <option value="">Select</option>
                          {material.variants.map((variant) => (
                            <option key={variant.master_id} value={variant.master_id}>
                              {variant.product_name}
                            </option>
                          ))}
                        </select>
                      )}

                      <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <div className="text-xs text-slate-500">Category</div>
                          <div className="font-medium break-words">{material.category || "-"}</div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Available Stock</div>
                          <div className="font-semibold">{liveStock} {displayUnit}</div>
                        </div>
                      </div>

                      <div className="mt-3">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Qty Used
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={material.stock}
                          step="0.01"
                          disabled={material.is_variant && !material.selected_variant}
                          value={material.qty || ""}
                          onChange={(e) => handleMaterialQtyChange(material.id, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();

                              const qtyInputs = Array.from(
                                document.querySelectorAll('input[data-material-qty="true"]')
                              );

                              const currentIndex = qtyInputs.indexOf(e.currentTarget);
                              const nextInput = qtyInputs[currentIndex + 1];

                              if (nextInput) {
                                nextInput.focus();
                                nextInput.select();
                              }
                            }
                          }}
                          data-material-qty="true"
                          className="w-full border border-gray-300 rounded-lg p-2 text-right focus:outline-none focus:ring-2 focus:ring-indigo-400 disabled:bg-gray-100 disabled:cursor-not-allowed"
                        />
                      </div>

                      <div className="mt-3 flex justify-between gap-2 text-sm">
                        <div>
                          <div className="text-xs text-slate-500">Unit Price</div>
                          <div className="font-semibold">{"\u20B9"} {unitPrice.toFixed(2)}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs text-slate-500">Total</div>
                          <div className="font-bold text-green-700">{"\u20B9"} {total.toFixed(2)}</div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteMaterial(material.id)}
                        className="mt-3 w-full px-4 py-2 rounded-lg font-semibold bg-red-600 hover:bg-red-700 text-white"
                      >
                        Delete
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="hidden sm:block w-full min-w-0 max-w-full overflow-x-auto">
                <table className="w-full border-collapse">

                  <thead>
                    <tr className="bg-indigo-50 border-b border-indigo-200">

                      <th className="text-left p-3 font-bold whitespace-nowrap">
                        Product Name
                      </th>

                      <th className="text-left p-3 font-bold whitespace-nowrap">
                        Category
                      </th>

                      <th className="text-right p-3 font-bold whitespace-nowrap">
                        Stock
                      </th>

                      <th className="text-right p-3 font-bold whitespace-nowrap">
  Qty Used
</th> 

                      <th className="text-right p-3 font-bold whitespace-nowrap">
                        Unit Price
                      </th>

                      <th className="text-right p-3 font-bold whitespace-nowrap">
                        Total
                      </th>

                      <th className="text-center p-3 font-bold whitespace-nowrap">
                        Action
                      </th>

                    </tr>
                  </thead>

                  <tbody>
                    {materials.map(
                      (material) => {
                        const qty =
                          Number(
                            material.qty ||
                              0
                          );

                        const unitPrice =
                          Number(
                            material.unit_price ||
                              0
                          );

                        const total =
                          qty *
                          unitPrice;

                        return (
                          <tr
                            key={
                              material.id
                            }
                            className="border-b hover:bg-indigo-50/50"
                          >

                            {/* PRODUCT */}

                            <td className="p-3 font-semibold">

                              {
                                material.product_name
                              }

                              {material.is_variant && (
                                <select
                                  value={
                                    material.selected_master_id ||
                                    ""
                                  }
                                  onChange={(
                                    e
                                  ) =>
                                    handleVariantChange(
                                      material.id,
                                      e.target
                                        .value
                                    )
                                  }
                                  className="mt-2 border border-indigo-300 rounded-lg p-2 w-full bg-white font-normal"
                                >

                                  <option value="">
                                    Select
                                  </option>

                                  {material.variants.map(
                                    (
                                      variant
                                    ) => (
                                      <option
                                        key={
                                          variant.master_id
                                        }
                                        value={
                                          variant.master_id
                                        }
                                      >
                                        {
                                          variant.product_name
                                        }
                                      </option>
                                    )
                                  )}

                                </select>
                              )}

                            </td>

                            {/* CATEGORY */}

                            <td className="p-3">
                              {material.category ||
                                "-"}
                            </td>

{/* STOCK */}

<td className="p-3 text-right font-semibold">
  {(() => {
    const productName =
      String(
        material.product_name || ""
      )
        .trim()
        .toLowerCase();

    const isCChannel =
      (productName.includes("c channel") || productName === "rafter 80*40*2 mm 21ft" || productName === "purlin 41*41*2 mm 21ft" || productName === "sloted purlin 41*41*2 mm 21ft");

    const enteredQty =
      Number(
        material.qty || 0
      );

    const liveStock =
      Math.max(
        0,
        Number(
          material.stock || 0
        ) - enteredQty
      );

    const unit =
      String(
        material.unit || ""
      )
        .trim()
        .toLowerCase();

    let displayUnit = "Nos";

    if (isCChannel) {
      displayUnit = "Ft";
    } else if (
      unit === "ft" ||
      unit === "feet" ||
      unit === "foot"
    ) {
      displayUnit = "Ft";
    } else if (
      unit === "mtr" ||
      unit === "meter" ||
      unit === "metre" ||
      unit === "meters" ||
      unit === "metres"
    ) {
      displayUnit = "Mtr";
    } else if (
      unit === "nos" ||
      unit === "no" ||
      unit === "pcs" ||
      unit === "pc" ||
      unit === "piece" ||
      unit === "pieces"
    ) {
      displayUnit = "Nos";
    } else if (
      unit === "kg" ||
      unit === "kgs"
    ) {
      displayUnit = "Kg";
    }

    return `${liveStock} ${displayUnit}`;
  })()}
</td>


                            {/* QTY */}

                            <td className="p-3 text-right">

                             <input
  type="number"
  min="0"
  max={material.stock}
  step="0.01"
  disabled={
    material.is_variant &&
    !material.selected_variant
  }
  value={material.qty || ""}
  onChange={(e) =>
    handleMaterialQtyChange(
      material.id,
      e.target.value
    )
  }
  onKeyDown={(e) => {
    if (e.key === "Enter") {
      e.preventDefault();

      const qtyInputs = Array.from(
        document.querySelectorAll(
          'input[data-material-qty="true"]'
        )
      );

      const currentIndex =
        qtyInputs.indexOf(e.currentTarget);

      const nextInput =
        qtyInputs[currentIndex + 1];

      if (nextInput) {
        nextInput.focus();
        nextInput.select();
      }
    }
  }}
  data-material-qty="true"
  className="border border-gray-300 rounded-lg p-2 w-24 text-right focus:outline-none focus:ring-2 focus:ring-indigo-400 disabled:bg-gray-100 disabled:cursor-not-allowed"
/>

                            </td>

                            {/* UNIT PRICE */}

                            <td className="p-3 text-right font-semibold whitespace-nowrap">
                              {"\u20B9"}{" "}
                              {unitPrice.toFixed(
                                2
                              )}
                            </td>

                            {/* TOTAL */}

                            <td className="p-3 text-right font-bold text-green-700 whitespace-nowrap">
                              {"\u20B9"}{" "}
                              {total.toFixed(
                                2
                              )}
                            </td>

                            {/* DELETE */}

                            <td className="p-3 text-center">

                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteMaterial(
                                    material.id
                                  )
                                }
                                className="px-4 py-2 rounded-lg font-semibold bg-red-600 hover:bg-red-700 text-white"
                              >
                                Delete
                              </button>



                            </td>

                          </tr>
                        );
                      }
                    )}
                  </tbody>

                </table>
              </div>
            </>
            )}
          </div>

          {/* ==================================================
              ADDITIONAL CHARGES
          ================================================== */}

          <div className="border border-green-200 rounded-2xl p-6 mb-8 bg-white/90 shadow-lg shadow-green-100">

            <div className="flex items-center justify-between mb-5">
              <h3 className="text-xl font-bold text-green-700 flex items-center gap-2">
                <span className="w-2 h-7 bg-green-600 rounded-full"></span>
                Additional Charges
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-5">

              {/* AGGREGATE */}

              <div>
                <label className="block font-semibold mb-1">
                  Aggregate
                </label>

                <input
                  type="number"
                  min="0"
                  value={
                    form.aggregate_charges ||
                    ""
                  }
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,

                      aggregate_charges:
                        Number(
                          e.target.value
                        ) || 0,
                    }))
                  }
                  placeholder="0"
                  className="border border-gray-300 rounded-lg p-2.5 w-full bg-white"
                />
              </div>

              {/* AGREEMENT CHARGES */}

<div>
  <label className="block font-semibold mb-1">
    Agreement Charges
  </label>

  <input
    type="number"
    min="0"
    value={250}
    readOnly
    onChange={(e) =>
      setForm((prev) => ({
        ...prev,
        agreement_charges:
          Number(e.target.value) || 0,
      }))
    }
    placeholder="0"
    className="border border-gray-300 rounded-lg p-2.5 w-full bg-white"
  />
</div>

              {/* BHADA */}

              <div>
                <label className="block font-semibold mb-1">
                  Bhada
                </label>

                <input
                  type="number"
                  min="0"
                  value={
                    form.bhada || ""
                  }
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,

                      bhada:
                        Number(
                          e.target.value
                        ) || 0,
                    }))
                  }
                  placeholder="0"
                  className="border border-gray-300 rounded-lg p-2.5 w-full bg-white"
                />
              </div>

              {/* CEMENT */}

              <div>
                <label className="block font-semibold mb-1">
                  Cement
                </label>

                <input
                  type="number"
                  min="0"
                  value={
                    form.cement_charges ||
                    ""
                  }
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,

                      cement_charges:
                        Number(
                          e.target.value
                        ) || 0,
                    }))
                  }
                  placeholder="0"
                  className="border border-gray-300 rounded-lg p-2.5 w-full bg-white"
                />
              </div>

              {/* INSTALLATION */}

              <div>
                <label className="block font-semibold mb-1">
                  Installation Charges
                </label>

                <input
                  type="number"
                  min="0"
                  value={getFixedInstallationCharge(form.plant_size, form.installation_charges)}
                  readOnly={[3, 3.5, 5].includes(getPlantSizeNumber(form.plant_size))}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,

                      installation_charges:
                        Number(
                          e.target.value
                        ) || 0,
                    }))
                  }
                  placeholder="0"
                  className="border border-gray-300 rounded-lg p-2.5 w-full bg-white"
                />
              </div>

              {/* JE */}

              <div>
                <label className="block font-semibold mb-1">
                  JE
                </label>

                <input
                  type="number"
                  min="0"
                  value={3300}
                  readOnly
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,

                      je_charges:
                        Number(
                          e.target.value
                        ) || 0,
                    }))
                  }
                  placeholder="0"
                  className="border border-gray-300 rounded-lg p-2.5 w-full bg-white"
                />
              </div>

              {/* LOAD EXTENTION */}
              {!isShivShaktiSolarEnergyVendor && (

              <div>
                <label className="block font-semibold mb-1">
                  Load Extention
                </label>

                <input
                  type="number"
                  min="0"
                  value={
                    form.load_extention ||
                    ""
                  }
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,

                      load_extention:
                        Number(
                          e.target.value
                        ) || 0,
                    }))
                  }
                  placeholder="0"
                  className="border border-gray-300 rounded-lg p-2.5 w-full bg-white"
                />
              </div>
              )}

              {/* METER CONNECTION */}

              <div>
                <label className="block font-semibold mb-1">
                  Meter Connection Charge
                </label>

                <input
                  type="number"
                  min="0"
                  value={
                    form.meter_connection_charge ||
                    ""
                  }
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,

                      meter_connection_charge:
                        Number(
                          e.target.value
                        ) || 0,
                    }))
                  }
                  placeholder="0"
                  className="border border-gray-300 rounded-lg p-2.5 w-full bg-white"
                />
              </div>

              {/* METER NAME CHANGE */}

              <div>
                <label className="block font-semibold mb-1">
                  Meter Name Change Charge
                </label>

                <input
                  type="number"
                  min="0"
                  value={
                    form.meter_name_change_charge ||
                    ""
                  }
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,

                      meter_name_change_charge:
                        Number(
                          e.target.value
                        ) || 0,
                    }))
                  }
                  placeholder="0"
                  className="border border-gray-300 rounded-lg p-2.5 w-full bg-white"
                />
              </div>

              {/* METER CHANGE */}

              <div>
                <label className="block font-semibold mb-1">
                  Meter Change Charge
                </label>

                <input
                  type="number"
                  min="0"
                  value={
                    form.meter_change_charge ||
                    ""
                  }
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,

                      meter_change_charge:
                        Number(
                          e.target.value
                        ) || 0,
                    }))
                  }
                  placeholder="0"
                  className="border border-gray-300 rounded-lg p-2.5 w-full bg-white"
                />
              </div>

              {/* NET METERING */}
              {!isShivShaktiSolarEnergyVendor && (

              <div>
                <label className="block font-semibold mb-1">
                  Net Meetering
                </label>

                <input
                  type="number"
                  min="0"
                  value={
                    form.net_meetering ||
                    ""
                  }
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,

                      net_meetering:
                        Number(
                          e.target.value
                        ) || 0,
                    }))
                  }
                  placeholder="0"
                  className="border border-gray-300 rounded-lg p-2.5 w-full bg-white"
                />
              </div>
              )}

              {/* SAND */}

              <div>
                <label className="block font-semibold mb-1">
                  Sand
                </label>

                <input
                  type="number"
                  min="0"
                  value={
                    form.sand_charges ||
                    ""
                  }
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,

                      sand_charges:
                        Number(
                          e.target.value
                        ) || 0,
                    }))
                  }
                  placeholder="0"
                  className="border border-gray-300 rounded-lg p-2.5 w-full bg-white"
                />
              </div>

              {/* VENDOR */}
              {!isShivShaktiSolarEnergyVendor && (

              <div>
                <label className="block font-semibold mb-1">
                  Vendor Charges
                </label>

                <input
                  type="number"
                  min="0"
                  value={
                    form.vendor_charges ||
                    ""
                  }
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,

                      vendor_charges:
                        Number(
                          e.target.value
                        ) || 0,
                    }))
                  }
                  placeholder="0"
                  className="border border-gray-300 rounded-lg p-2.5 w-full bg-white"
                />
              </div>
              )}

            </div>

            {/* ==================================================
                PANEL / INVERTER SERIAL NUMBERS
            ================================================== */}

            {serialRowCount > 0 && (
              <div className="mt-8">
                <div className="bg-purple-100 border border-purple-200 rounded-t-xl px-5 py-3">
                  <h3 className="text-lg font-bold text-purple-900">
                    Panel / Inverter Serial Numbers
                  </h3>
                </div>

                <div className="border border-gray-200 border-t-0 rounded-b-xl p-4 space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">
                        Panel Serial Number
                      </label>

                      {serialNumbers.panel.filter(value => String(value || "").trim()).length < panelQty ? (
                        <RegisteredSerialPicker
                          index={Math.max(0, serialNumbers.panel.findIndex(value => !String(value || "").trim()))}
                          value=""
                          options={serialOptions.panel}
                          selectedValues={serialNumbers.panel}
                          loading={serialOptionsLoading.panel}
                          onChange={(value) => {
                            const index = serialNumbers.panel.findIndex(serial => !String(serial || "").trim());
                            if (index >= 0 && value) handleSerialNumberChange("panel", index, value);
                          }}
                          placeholder="Select panel serial number"
                        />
                      ) : (
                        <div className="border border-green-300 bg-green-50 rounded-lg px-3 py-2.5 text-sm font-semibold text-green-700">
                          All panel serials assigned
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">
                        Panel Qty
                      </label>
                      <div className="w-36 border border-blue-200 bg-blue-50 rounded-lg px-4 py-2.5 flex items-center justify-between">
                        
                        <span className="text-lg font-extrabold text-blue-700">
                          {Math.max(0, panelQty - serialNumbers.panel.filter(value => String(value || "").trim()).length)}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-2">
                        Inverter Serial Number
                      </label>

                      {serialNumbers.inverter.filter(value => String(value || "").trim()).length < inverterQty ? (
                        <RegisteredSerialPicker
                          index={Math.max(0, serialNumbers.inverter.findIndex(value => !String(value || "").trim()))}
                          value=""
                          options={serialOptions.inverter}
                          selectedValues={serialNumbers.inverter}
                          loading={serialOptionsLoading.inverter}
                          onChange={(value) => {
                            const index = serialNumbers.inverter.findIndex(serial => !String(serial || "").trim());
                            if (index >= 0 && value) handleSerialNumberChange("inverter", index, value);
                          }}
                          placeholder="Select inverter serial number"
                        />
                      ) : (
                        <div className="border border-green-300 bg-green-50 rounded-lg px-3 py-2.5 text-sm font-semibold text-green-700">
                          {inverterQty > 0 ? "All inverter serials assigned" : "No inverter quantity"}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="sm:hidden space-y-3 mb-4">
                    <div className="rounded-xl border border-purple-200 bg-white p-3">
                      <div className="mb-2 text-xs font-bold uppercase text-slate-500">Panel</div>
                      <div className="text-sm font-semibold text-slate-800">
                        Company: {panelMaterial?.company || "-"}
                      </div>
                      <div className="mt-2 text-sm font-semibold text-slate-800">Serial Numbers</div>
                      <div className="mt-2 space-y-2">
                        {serialNumbers.panel.map((serial, index) => {
                          if (!String(serial || "").trim()) return null;
                          return (
                            <div key={`mobile-panel-${index}`} className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2">
                              <span className="min-w-0 break-all text-sm font-medium text-gray-800">{serial}</span>
                              <button
                                type="button"
                                onClick={() => handleSerialNumberChange("panel", index, "")}
                                title="Remove panel serial"
                                className="shrink-0 h-7 w-7 rounded-full bg-red-50 text-red-600 font-bold"
                              >
                                ×
                              </button>
                            </div>
                          );
                        })}
                        {!serialNumbers.panel.some(serial => String(serial || "").trim()) && (
                          <span className="text-sm text-gray-400">No panel serial assigned</span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-purple-200 bg-white p-3">
                      <div className="mb-2 text-xs font-bold uppercase text-slate-500">Inverter</div>
                      <div className="text-sm font-semibold text-slate-800">
                        Company: {inverterMaterial?.company || "-"}
                      </div>
                      <div className="mt-1 break-words text-sm font-semibold text-slate-800">
                        Model: {inverterModels.filter((model) => String(model || "").trim()).join(", ") || inverterMaterial?.inverter_model || "-"}
                      </div>
                      <div className="mt-2 text-sm font-semibold text-slate-800">Serial Numbers</div>
                      <div className="mt-2 space-y-2">
                        {serialNumbers.inverter.map((serial, index) => {
                          if (!String(serial || "").trim()) return null;
                          return (
                            <div key={`mobile-inverter-${index}`} className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2">
                              <span className="min-w-0 break-all text-sm font-medium text-gray-800">{serial}</span>
                              <button
                                type="button"
                                onClick={() => handleSerialNumberChange("inverter", index, "")}
                                title="Remove inverter serial"
                                className="shrink-0 h-7 w-7 rounded-full bg-red-50 text-red-600 font-bold"
                              >
                                ×
                              </button>
                            </div>
                          );
                        })}
                        {!serialNumbers.inverter.some(serial => String(serial || "").trim()) && (
                          <span className="text-sm text-gray-400">No inverter serial assigned</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="hidden sm:block overflow-x-auto border border-gray-200 rounded-lg">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-100">
                        <tr>
                          <th className="border-b border-gray-200 px-4 py-3 text-left whitespace-nowrap">Panel Company</th>
                          <th className="border-b border-gray-200 px-4 py-3 text-left min-w-[180px]">Panel Serial Number</th>
                          <th className="border-b border-gray-200 px-4 py-3 text-left whitespace-nowrap">Inverter Company</th>
                          <th className="border-b border-gray-200 px-4 py-3 text-left whitespace-nowrap">Model</th>
                          <th className="border-b border-gray-200 px-4 py-3 text-left min-w-[180px]">Inverter Serial Number</th>
                        </tr>
                      </thead>

                      <tbody>
                        <tr className="align-top hover:bg-purple-50/30">
                          <td className="px-4 py-4 font-semibold text-gray-700">
                            {panelMaterial?.company || "-"}
                          </td>

                          <td className="px-4 py-4">
                            <div className="flex flex-col gap-2">
                              {serialNumbers.panel.map((serial, index) => {
                                if (!String(serial || "").trim()) return null;
                                return (
                                  <div key={`panel-${index}`} className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2">
                                    <span className="font-medium text-gray-800 break-all">{serial}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleSerialNumberChange("panel", index, "")}
                                      title="Remove panel serial"
                                      className="shrink-0 h-7 w-7 rounded-full bg-red-50 text-red-600 hover:bg-red-100 font-bold"
                                    >
                                      ×
                                    </button>
                                  </div>
                                );
                              })}
                              {!serialNumbers.panel.some(serial => String(serial || "").trim()) && (
                                <span className="text-gray-400">No panel serial assigned</span>
                              )}
                            </div>
                          </td>

                          <td className="px-4 py-4 font-semibold text-gray-700">
                            {inverterMaterial?.company || "-"}
                          </td>

                          <td className="px-4 py-4 font-semibold text-gray-700">
                            {inverterMaterial?.inverter_model || "-"}
                          </td>

                          <td className="px-4 py-4">
                            <div className="flex flex-col gap-2">
                              {serialNumbers.inverter.map((serial, index) => {
                                if (!String(serial || "").trim()) return null;
                                return (
                                  <div key={`inverter-${index}`} className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2">
                                    <span className="font-medium text-gray-800 break-all">{serial}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleSerialNumberChange("inverter", index, "")}
                                      title="Remove inverter serial"
                                      className="shrink-0 h-7 w-7 rounded-full bg-red-50 text-red-600 hover:bg-red-100 font-bold"
                                    >
                                      ×
                                    </button>
                                  </div>
                                );
                              })}
                              {!serialNumbers.inverter.some(serial => String(serial || "").trim()) && (
                                <span className="text-gray-400">No inverter serial assigned</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
            {/* ==================================================
                TOTAL SUMMARY
            ================================================== */}

            <div className="mt-8 flex justify-end">

              <div className="w-full md:w-[420px] border-2 border-indigo-200 rounded-xl bg-white shadow-lg overflow-hidden">

                <div className="bg-indigo-50 px-4 py-3 border-b border-indigo-200">
                  <h3 className="text-lg font-extrabold text-indigo-700">
                    Total Summary
                  </h3>
                </div>

                <table className="w-full">

                  <tbody>

                    {/* MATERIAL COST */}

                    <tr className="border-b border-gray-200">

                      <td className="px-4 py-2.5 text-sm font-semibold text-gray-600">
                        Material Cost
                      </td>

                      <td className="px-4 py-2.5 text-right text-sm font-bold text-blue-700">
                        {"\u20B9"}{" "}
                        {liveMaterialCost.toFixed(
                          2
                        )}
                      </td>

                    </tr>

                    {/* ADDITIONAL CHARGES */}

                    <tr className="border-b border-gray-200">

                      <td className="px-4 py-2.5 text-sm font-semibold text-gray-600">
                        Additional Charges
                      </td>

                      <td className="px-4 py-2.5 text-right text-sm font-bold text-orange-600">
                       {"\u20B9"}{" "}
                        {liveAdditionalCharges.toFixed(
                          2
                        )}
                      </td>

                    </tr>

                    {/* TOTAL PLANT COST */}

                    <tr className="bg-green-50">

                      <td className="px-4 py-3 text-sm font-extrabold text-green-800">
                        Total Plant Cost
                      </td>

                      <td className="px-4 py-3 text-right text-lg font-extrabold text-green-700">
                        {"\u20B9"}{" "}
                        {liveTotalPlantCost.toFixed(
                          2
                        )}
                      </td>

                    </tr>

                  </tbody>

                </table>

              </div>
            </div>

            {/* ==================================================
                SAVE BUTTON
            ================================================== */}

            <div className="flex justify-end gap-4 mt-8 pb-8">

              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-6 py-3 rounded-xl bg-gray-500 hover:bg-gray-600 text-white font-bold shadow-lg disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={loading}
                className="px-8 py-3 rounded-xl bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white font-bold shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading
                  ? "Saving..."
                  : item
                  ? "Update Material Consumption"
                  : "Save Material Consumption"}
              </button>

            </div>

          </div>
        </div>
      </div>
    </div>
  );
}


