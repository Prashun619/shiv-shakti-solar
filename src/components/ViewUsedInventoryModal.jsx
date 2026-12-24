import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import { getAvailableProductSerials } from "../services/serialManagementService";

function RegisteredSerialPicker({
  value,
  options = [],
  selectedValues = [],
  loading = false,
  disabled = false,
  onChange,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");

  const currentValue = String(value || "").trim();
  const normalize = (entry) => String(entry || "").trim().toLowerCase();

  const currentOption = options.find(
    (option) => normalize(option.serial_number) === normalize(currentValue)
  );

  const isLegacyValue = Boolean(currentValue) && !currentOption;

  const filteredOptions = options.filter((option) => {
    const serial = String(option.serial_number || "").trim();
    if (!serial) return false;

    const alreadySelected = selectedValues.some(
      (selected) => normalize(selected) === normalize(serial)
    );
    if (alreadySelected) return false;

    const searchText = serial.toLowerCase();

    return searchText.includes(query.trim().toLowerCase());
  });

  const chooseSerial = (serial) => {
    onChange(serial);
    setQuery("");
    setIsOpen(false);
  };

  return (
    <div className="relative min-w-[190px] text-left font-normal">
      <input
        type="text"
        value={isOpen ? query : currentValue}
        disabled={disabled}
        placeholder={loading ? "Loading serials..." : "Search serial number"}
        onFocus={() => {
          if (!disabled) {
            setQuery("");
            setIsOpen(true);
          }
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setIsOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setIsOpen(false);
            setQuery("");
          }
        }}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
      />

      {!disabled && isOpen && (
        <div className="absolute left-0 top-full z-50 mt-1 max-h-56 w-full min-w-[240px] overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 text-left shadow-xl">
          {currentValue && (
            <button
              type="button"
              onClick={() => chooseSerial("")}
              className="block w-full rounded-md px-3 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              Clear current serial
            </button>
          )}

          {isLegacyValue && (
            <div className="px-3 py-2 text-xs text-amber-700">
              Existing legacy serial: {currentValue}
            </div>
          )}

          {loading ? (
            <div className="px-3 py-3 text-xs text-slate-500">Loading registered serials...</div>
          ) : filteredOptions.length > 0 ? (
            filteredOptions.map((option) => (
              <button
                key={option.id || option.serial_number}
                type="button"
                onClick={() => chooseSerial(option.serial_number)}
                className="block w-full rounded-md px-3 py-2 text-left hover:bg-blue-50"
              >
                <span className="block text-sm font-semibold text-slate-800">
                  {option.serial_number}
                </span>
              </button>
            ))
          ) : (
            <div className="px-3 py-3 text-xs text-slate-500">
              No available registered serials found.
            </div>
          )}

          <button
            type="button"
            onClick={() => { setIsOpen(false); setQuery(""); }}
            className="mt-1 block w-full border-t border-slate-100 px-3 py-2 text-center text-xs font-semibold text-slate-500 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
}


export default function ViewUsedInventoryModal({
  open,
  onClose,
  item,
  onSaved,
  pdfMode = false,
}) {
  const [plantTotalValue, setPlantTotalValue] = useState(0);
  const [inventoryUnits, setInventoryUnits] = useState([]);
  const [editableEntries, setEditableEntries] = useState([]);
  const [serialOptions, setSerialOptions] = useState({});
  const [serialLoading, setSerialLoading] = useState({});
  const [savingSerials, setSavingSerials] = useState(false);
  const [serialSaveError, setSerialSaveError] = useState("");

  const sourceRecords =
    Array.isArray(item?.allEntries) && item.allEntries.length
      ? item.allEntries
      : item
        ? [item]
        : [];

  // Load registered serial options from each original database record.
  useEffect(() => {
    let active = true;

    async function loadRegisteredSerialOptions() {
      if (!open || !item) {
        setEditableEntries([]);
        setSerialOptions({});
        setSerialLoading({});
        setSerialSaveError("");
        return;
      }

      const records = sourceRecords.map((entry) => ({
        ...entry,
        products: (entry.products || []).map((product) => ({
          ...product,
          serial_numbers: Array.isArray(product.serial_numbers)
            ? [...product.serial_numbers]
            : [],
          inverter_models: Array.isArray(product.inverter_models)
            ? [...product.inverter_models]
            : [],
        })),
      }));

      setEditableEntries(records);
      setSerialOptions({});
      setSerialSaveError("");

      const requests = [];
      const loadingKeys = {};

      records.forEach((entry) => {
        (entry.products || []).forEach((product, productIndex) => {
          const category = String(
            product.category || product.product_name || ""
          ).trim().toLowerCase();

          const isSerialProduct =
            category === "panel" || category === "inverter";

          if (!isSerialProduct || !product.master_id || !entry.id) {
            return;
          }

          const key = `${entry.id}:${productIndex}`;
          loadingKeys[key] = true;

          requests.push(
            getAvailableProductSerials(product.master_id, entry.id)
              .then((options) => ({ key, options: options || [] }))
              .catch((error) => {
                console.error(
                  "Unable to load registered serials:",
                  key,
                  error
                );
                return { key, options: [] };
              })
          );
        });
      });

      setSerialLoading(loadingKeys);

      const results = await Promise.all(requests);

      if (!active) return;

      const nextOptions = {};
      results.forEach(({ key, options }) => {
        nextOptions[key] = options;
      });

      setSerialOptions(nextOptions);
      setSerialLoading({});
    }

    loadRegisteredSerialOptions();

    return () => {
      active = false;
    };
  }, [open, item]);


  useEffect(() => {
    async function loadPlantTotalValue() {
      if (!open || !item) {
        setPlantTotalValue(0);
        return;
      }

      const { data, error } = await supabase
        .from("projects")
        .select("total_amount")
        .eq("project_no", item.project_no)
        .maybeSingle();

      if (error) {
        console.error(
          "Error fetching plant total value:",
          error
        );

        setPlantTotalValue(0);
        return;
      }

      setPlantTotalValue(
        Number(data?.total_amount || 0)
      );
    }

    loadPlantTotalValue();
  }, [open, item]);

 // ============================================================
// HELPERS
// ============================================================

  useEffect(() => {
  async function loadInventoryUnits() {
    if (!open || !item) {
      setInventoryUnits([]);
      return;
    }

    const { data, error } = await supabase
      .from("inventory")
      .select(
        "product_name, unit, company, specification"
      );

    if (error) {
      console.error(
        "Error fetching inventory units:",
        error
      );

      setInventoryUnits([]);
      return;
    }

    setInventoryUnits(data || []);
  }

  loadInventoryUnits();
}, [open, item]);

  const handleSerialChange = (entryId, productIndex, serialIndex, value) => {
    setEditableEntries((previous) =>
      previous.map((entry) => {
        if (entry.id !== entryId) return entry;

        return {
          ...entry,
          products: entry.products.map((product, index) => {
            if (index !== productIndex) return product;

            const serialNumbers = [...(product.serial_numbers || [])];
            while (serialNumbers.length <= serialIndex) {
              serialNumbers.push("");
            }
            serialNumbers[serialIndex] = value;

            return { ...product, serial_numbers: serialNumbers };
          }),
        };
      })
    );
    setSerialSaveError("");
  };

  const handleSaveSerials = async () => {
    if (savingSerials) return;

    setSavingSerials(true);
    setSerialSaveError("");

    try {
      const changedEntries = editableEntries.filter((entry) => {
        const original = sourceRecords.find(
          (record) => record.id === entry.id
        );

        if (!original || !Array.isArray(original.products)) return false;

        return entry.products.some((product, productIndex) =>
          JSON.stringify(product.serial_numbers || []) !==
          JSON.stringify(original.products[productIndex]?.serial_numbers || [])
        );
      });

      for (const entry of changedEntries) {
        const { error } = await supabase
          .from("used_inventory")
          .update({ products: entry.products })
          .eq("id", entry.id)
          .select("id")
          .single();

        if (error) throw error;
      }

      if (changedEntries.length > 0) {
        await onSaved?.();
      }
    } catch (error) {
      console.error("Unable to save serial assignments:", error);
      setSerialSaveError(
        error?.message || "Unable to save serial assignments. Please try again."
      );
    } finally {
      setSavingSerials(false);
    }
  };

if (!open || !item) return null;

  // ============================================================
  // HELPERS
  // ============================================================

 function getDisplayProductName(product) {
  const productName = String(
    product?.product_name || ""
  ).trim();

  const category = String(
    product?.category || ""
  ).trim();

  const company = String(
    product?.company ||
      product?.brand ||
      product?.manufacturer ||
      ""
  ).trim();

  const specification = String(
    product?.specification ||
      product?.capacity ||
      product?.panel_capacity ||
      product?.inverter_capacity ||
      ""
  ).trim();

  const lowerName = productName.toLowerCase();
  const lowerCategory = category.toLowerCase();

  // ============================================================
  // PANEL
  // ============================================================

  if (
    lowerName === "panel" ||
    lowerCategory === "panel"
  ) {
    return [
      company,
      "Panel",
      specification,
    ]
      .filter(Boolean)
      .join(" ");
  }

  // ============================================================
  // INVERTER
  // ============================================================

  if (
    lowerName === "inverter" ||
    lowerCategory === "inverter"
  ) {
    return [
      company,
      "Inverter",
      specification,
    ]
      .filter(Boolean)
      .join(" ");
  }

  // ============================================================
  // FALLBACK
  // ============================================================

  return productName || "-";
}

  function isPanel(product) {
    return (
      String(product?.category || "")
        .trim()
        .toLowerCase() === "panel" ||
      String(product?.product_name || "")
        .trim()
        .toLowerCase() === "panel"
    );
  }

  function isInverter(product) {
    return (
      String(product?.category || "")
        .trim()
        .toLowerCase() === "inverter" ||
      String(product?.product_name || "")
        .trim()
        .toLowerCase() === "inverter"
    );
  }

  function cleanArray(value) {
    if (!Array.isArray(value)) return [];

    return value.map((entry) =>
      String(entry ?? "").trim()
    );
  }

   function formatInventoryUnit(product) {
  const productName = String(
    product?.product_name || ""
  )
    .trim()
    .toLowerCase();

  // ============================================================
  // C CHANNEL
  // Consumption is always displayed in FEET
  // ============================================================

  if (
    productName.includes("c channel") ||
    productName === "rafter 80*40*2 mm 21ft" ||
    productName === "purlin 41*41*2 mm 21ft" ||
    productName === "sloted purlin 41*41*2 mm 21ft"
  ) {
    return "Ft";
  }

  // ============================================================
  // FIND ACTUAL UNIT FROM INVENTORY
  // This fixes old saved consumption records where unit was
  // incorrectly stored as "Nos".
  // ============================================================

  const productCompany = String(
    product?.company || ""
  )
    .trim()
    .toLowerCase();

  const productSpecification = String(
    product?.specification || ""
  )
    .trim()
    .toLowerCase();

  const inventoryProduct =
    inventoryUnits.find((inventoryItem) => {
      const inventoryName = String(
        inventoryItem?.product_name || ""
      )
        .trim()
        .toLowerCase();

      const inventoryCompany = String(
        inventoryItem?.company || ""
      )
        .trim()
        .toLowerCase();

      const inventorySpecification = String(
        inventoryItem?.specification || ""
      )
        .trim()
        .toLowerCase();

      const sameName =
        inventoryName === productName;

      const sameCompany =
        !productCompany ||
        !inventoryCompany ||
        inventoryCompany === productCompany;

      const sameSpecification =
        !productSpecification ||
        !inventorySpecification ||
        inventorySpecification ===
          productSpecification;

      return (
        sameName &&
        sameCompany &&
        sameSpecification
      );
    });

  // Use actual Inventory unit first
  const unit = String(
    inventoryProduct?.unit ||
      product?.unit ||
      ""
  )
    .trim()
    .toLowerCase();

  // ============================================================
  // UNIT FORMAT
  // ============================================================

  if (
    unit === "ft" ||
    unit === "feet" ||
    unit === "foot"
  ) {
    return "Ft";
  }

  if (
    unit === "mtr" ||
    unit === "meter" ||
    unit === "metre" ||
    unit === "meters" ||
    unit === "metres"
  ) {
    return "Mtr";
  }

  if (
    unit === "nos" ||
    unit === "no" ||
    unit === "pcs" ||
    unit === "pc" ||
    unit === "piece" ||
    unit === "pieces"
  ) {
    return "Nos";
  }

  if (
    unit === "kg" ||
    unit === "kgs"
  ) {
    return "Kg";
  }

  if (
    unit === "pair" ||
    unit === "pairs"
  ) {
    return "Pair";
  }

  if (
    unit === "set" ||
    unit === "sets"
  ) {
    return "Set";
  }

  if (
    unit === "pack" ||
    unit === "packs"
  ) {
    return "Pack";
  }

  if (
    unit === "roll" ||
    unit === "rolls"
  ) {
    return "Roll";
  }

  if (
    unit === "box" ||
    unit === "boxes"
  ) {
    return "Box";
  }

  return "Nos";
}

console.log(
  "========== VIEW PANEL PRODUCTS =========="
);

console.log(
  (item?.products || []).filter(
    (product) =>
      String(product?.category || "")
        .trim()
        .toLowerCase() === "panel" ||
      String(product?.product_name || "")
        .trim()
        .toLowerCase() === "panel"
  )
);

console.log(
  "========== VIEW INVERTER PRODUCTS =========="
);

console.log(
  (item?.products || []).filter(
    (product) =>
      String(product?.category || "")
        .trim()
        .toLowerCase() === "inverter" ||
      String(product?.product_name || "")
        .trim()
        .toLowerCase() === "inverter"
  )
);

  // ============================================================
  // PRODUCTS
  // ============================================================

  const allProducts = Object.values(
    (item.products || [])
      .filter(
        (product) =>
          Number(product.quantity || 0) > 0
      )
      .reduce((acc, product) => {
        const unitPrice = Number(
          product.unit_price ??
            product.unit_cost ??
            product.price ??
            0
        );

        const key =
          (product.product_name || "") +
          "_" +
          (product.category || "") +
          "_" +
          (product.company || "") +
          "_" +
          (product.specification || "") +
          "_" +
          unitPrice;

        const productSerialNumbers = cleanArray(
          product.serial_numbers
        );

        const productInverterModels = cleanArray(
          product.inverter_models
        );

        const productSerialSlots = Array.from(
          { length: Math.max(Number(product.quantity || 0), productSerialNumbers.length) },
          (_, serialIndex) => productSerialNumbers[serialIndex] || ""
        );

        if (!acc[key]) {
  acc[key] = {
    ...product,

    display_product_name:
  String(product.product_name || "")
    .trim()
    .toLowerCase() === "panel"
    ? [
        product.company,
        "Panel",
        product.specification,
      ]
        .filter(Boolean)
        .join(" ")
    : String(product.product_name || "")
        .trim()
        .toLowerCase() === "inverter"
      ? [
          product.company,
          "Inverter",
          product.specification,
        ]
          .filter(Boolean)
          .join(" ")
      : product.product_name || "-",

    category:
      product.category || "",

            company:
              product.company || "",

            specification:
              product.specification || "",

            quantity:
              Number(product.quantity || 0),

            unit_price:
              unitPrice,

            total:
              Number(product.total || 0),

            serial_numbers:
              [...productSerialSlots],

            inverter_models:
              [...productInverterModels],
          };
        } else {
          acc[key].quantity +=
            Number(product.quantity || 0);

          acc[key].total +=
            Number(product.total || 0);

          // Merge serial numbers while preserving empty positions.
          acc[key].serial_numbers = [
            ...(acc[key].serial_numbers || []),
            ...productSerialSlots,
          ];

          // Merge inverter models
          if (productInverterModels.length) {
            acc[key].inverter_models = [
              ...(acc[key].inverter_models || []),
              ...productInverterModels,
            ];
          }
        }

        return acc;
      }, {})
  ).map((product) => {
    const quantity =
      Number(product.quantity || 0);

    const unitPrice =
      Number(product.unit_price || 0);

    return {
      ...product,

      total:
        Number(product.total || 0) > 0
          ? Number(product.total)
          : quantity * unitPrice,

      serial_numbers: cleanArray(
        product.serial_numbers
      ),

      inverter_models: cleanArray(
        product.inverter_models
      ),
    };
  });

  // ============================================================
  // PANEL / INVERTER PRODUCTS
  // ============================================================

  const panelProducts = allProducts.filter(
    (product) => isPanel(product)
  );

  const inverterProducts = allProducts.filter(
    (product) => isInverter(product)
  );

  // Map grouped display products back to their original database serial slots.
  const getProductGroupKey = (product) => {
    const unitPrice = Number(
      product.unit_price ?? product.unit_cost ?? product.price ?? 0
    );

    return (
      (product.product_name || "") + "_" +
      (product.category || "") + "_" +
      (product.company || "") + "_" +
      (product.specification || "") + "_" +
      unitPrice
    );
  };

  const getSourceSerialSlots = (displayProduct) => {
    if (!displayProduct) return [];

    const targetKey = getProductGroupKey(displayProduct);

    return editableEntries.flatMap((entry) =>
      (entry.products || []).flatMap((sourceProduct, sourceProductIndex) => {
        if (
          Number(sourceProduct.quantity || 0) <= 0 ||
          getProductGroupKey(sourceProduct) !== targetKey
        ) {
          return [];
        }

        const serials = Array.isArray(sourceProduct.serial_numbers)
          ? sourceProduct.serial_numbers
          : [];

        const slotCount = Math.max(
          Number(sourceProduct.quantity || 0),
          serials.length
        );

        return Array.from({ length: slotCount }, (_, serialIndex) => ({
          entryId: entry.id,
          productIndex: sourceProductIndex,
          serialIndex,
          serial: serials[serialIndex] || "",
          masterId: sourceProduct.master_id || null,
        }));
      })
    );
  };

  // Exclude the current slot, but block assignments already used by the same variant.
  const getSelectedSerials = (masterId, currentSlot) =>
    editableEntries.flatMap((entry) =>
      (entry.products || []).flatMap((product, productIndex) => {
        if (String(product.master_id || "") !== String(masterId || "")) {
          return [];
        }

        const serials = Array.isArray(product.serial_numbers)
          ? product.serial_numbers
          : [];

        return serials.filter((serial, serialIndex) => {
          const isCurrentSlot =
            String(entry.id) === String(currentSlot?.entryId) &&
            productIndex === currentSlot?.productIndex &&
            serialIndex === currentSlot?.serialIndex;

          return !isCurrentSlot && Boolean(String(serial || "").trim());
        });
      })
    );


  // ============================================================
  // ADDITIONAL CHARGES
  // ============================================================

  const additionalCharges = [
    {
      name: "Bhada Charges",
      amount: Number(
        item.bhada_charges ?? 0
      ),
    },

    {
      name: "Cement Charges",
      amount: Number(
        item.cement_charges ?? 0
      ),
    },

    {
      name: "Gitti Charges",
      amount: Number(
        item.gitti_charges ?? 0
      ),
    },

    {
      name: "Installation Charges",
      amount: Number(
        item.installation_charges ?? 0
      ),
    },

    {
      name: "JE Charges",
      amount: Number(
        item.je_charges ?? 0
      ),
    },

    {
      name: "Load Extension Charges",
      amount: Number(
        item.load_extension_charges ?? 0
      ),
    },

    {
      name: "Meter Connection Charges",
      amount: Number(
        item.meter_connection_charges ?? 0
      ),
    },

    {
      name: "Meter Name Change Charge",
      amount: Number(
        item.name_change_charges ?? 0
      ),
    },

    {
      name: "Meter Change Charge",
      amount: Number(
        item.meter_change_charges ?? 0
      ),
    },

    {
      name: "Net Metering Charges",
      amount: Number(
        item.net_metering_charges ?? 0
      ),
    },

    {
      name: "Sand Charges",
      amount: Number(
        item.sand_charges ?? 0
      ),
    },

    {
      name: "Vendor Charges",
      amount: Number(
        item.vendor_charges ?? 0
      ),
    },
  ].filter(
    (charge) => charge.amount > 0
  );

  // ============================================================
  // COST CALCULATIONS
  // ============================================================

  const productCost =
    allProducts.reduce(
      (sum, product) =>
        sum + Number(product.total || 0),
      0
    );

  const extraCost =
    additionalCharges.reduce(
      (sum, charge) =>
        sum + Number(charge.amount || 0),
      0
    );

  const grandTotal =
    productCost + extraCost;

  const profit =
    plantTotalValue - grandTotal;

  const profitPercent =
    plantTotalValue > 0
      ? (profit / plantTotalValue) * 100
      : 0;

  // ============================================================
  // SERIAL NUMBERS
  // ============================================================

  function renderSerialNumbers(product) {
    const serials = cleanArray(
      product.serial_numbers
    ).filter(Boolean);

    if (!serials.length) {
      return (
        <span className="text-slate-400">
          -
        </span>
      );
    }

    return (
      <div className="flex flex-col gap-1">
        {serials.map((serial, index) => (
          <div
            key={`${serial}-${index}`}
            className="bg-slate-100 border border-slate-300 rounded px-3 py-1 text-xs font-semibold text-slate-800"
          >
            {index + 1}. {serial}
          </div>
        ))}
      </div>
    );
  }

  // ============================================================
  // INVERTER MODELS
  // ============================================================

  function renderInverterModels(product) {
    let models = cleanArray(
      product.inverter_models
    ).filter(Boolean);

    // Backward compatibility for old records
    if (!models.length) {
      const oldSpecification =
        String(
          product.specification || ""
        ).trim();

      if (oldSpecification) {
        models = [oldSpecification];
      }
    }

    if (!models.length) {
      return (
        <span className="text-slate-400">
          -
        </span>
      );
    }

    return (
      <div className="flex flex-col gap-1">
        {models.map((model, index) => (
          <div
            key={`${model}-${index}`}
            className="bg-indigo-50 border border-indigo-200 rounded px-3 py-1 text-xs font-semibold text-indigo-800"
          >
            {index + 1}. {model}
          </div>
        ))}
      </div>
    );
  }

  // ============================================================
  // RENDER
  // ============================================================

  return (
  <div
    className={`fixed inset-0 overflow-x-hidden bg-black/60 flex items-center justify-center z-50 p-2 sm:p-5 ${
      pdfMode
        ? "pointer-events-none"
        : ""
    }`}
  >

     <div
  id="used-inventory-print-area"
  className={`min-w-0 max-w-full bg-white rounded-3xl shadow-[0_25px_80px_rgba(0,0,0,0.25)] border border-slate-200 w-full max-w-7xl max-h-[92vh] overflow-x-hidden overflow-y-auto ${
    pdfMode ? "fixed -left-[10000px] top-0" : ""
  }`}
>
  <button
  type="button"
  onClick={onClose}
  className="absolute top-3 right-3 z-50 print:hidden
             w-9 h-9 flex items-center justify-center
             rounded-full bg-red-600 text-white
             text-2xl font-bold shadow-md
             hover:bg-red-700 transition"
  title="Close"
  aria-label="Close Material Consumption"
>
  ×
</button>

        {/* =====================================================
            HEADER
        ====================================================== */}

        <div className="bg-gradient-to-r from-slate-900 via-indigo-900 to-blue-700 p-5 rounded-t-2xl">

          <h2 className="text-2xl font-bold text-white">
            Material Consumption Details
          </h2>

          <p className="text-blue-100 text-sm mt-1">
            Customer Material Consumption Report
          </p>

        </div>

        <div className="min-w-0 p-3 sm:p-6">

          {/* ===================================================
              CUSTOMER DETAILS
          ==================================================== */}

          <div className="min-w-0 border rounded-xl shadow-sm bg-gray-50 p-3 sm:p-5 mb-6">

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 text-sm">

              {/* Customer Name */}

              <div className="bg-white border border-slate-200 rounded-lg p-3">

                <div className="text-xs font-semibold text-slate-500 uppercase">
                  Customer Name
                </div>

                <div className="mt-1 text-base font-bold text-slate-900">
                  {item.customers?.customer_name ||
                    item.customer_name ||
                    "-"}
                </div>

              </div>

              {/* Plant Size */}

              <div className="bg-white border border-slate-200 rounded-lg p-3">

                <div className="text-xs font-semibold text-slate-500 uppercase">
                  Plant Size
                </div>

                <div className="mt-1 text-base font-bold text-slate-900">
                  {item.plant_size || "-"} KW
                </div>

              </div>

              {/* Location */}

              <div className="bg-white border border-slate-200 rounded-lg p-3">

                <div className="text-xs font-semibold text-slate-500 uppercase">
                  Location
                </div>

                <div className="mt-1 text-base font-bold text-slate-900">
                  {item.location || "-"}
                </div>

              </div>

              {/* Plant Installation */}

              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-xs font-semibold text-slate-500 uppercase">
                  Plant Installation
                </div>

                <div className="mt-1 text-base font-bold text-slate-900">
                  {item.plant_installation || "-"}
                </div>
              </div>

              {/* Plant Total Value */}

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">

                <div className="text-xs font-semibold text-blue-600 uppercase">
                  Plant Total Value
                </div>

                <div className="mt-1 text-lg font-extrabold text-blue-700">
                  ₹{" "}
                  {plantTotalValue.toLocaleString(
                    "en-IN",
                    {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }
                  )}
                </div>

              </div>

              {/* Plant Cost */}

              <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">

                <div className="text-xs font-semibold text-orange-600 uppercase">
                  Plant Cost
                </div>

                <div className="mt-1 text-lg font-extrabold text-orange-700">
                  ₹{" "}
                  {grandTotal.toLocaleString(
                    "en-IN",
                    {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }
                  )}
                </div>

              </div>

              {/* Profit */}

              <div
                className={`rounded-lg p-3 border ${
                  profit >= 0
                    ? "bg-green-50 border-green-200"
                    : "bg-red-50 border-red-200"
                }`}
              >

                <div
                  className={`text-xs font-semibold uppercase ${
                    profit >= 0
                      ? "text-green-600"
                      : "text-red-600"
                  }`}
                >
                  Profit
                </div>

                <div
                  className={`mt-1 text-lg font-extrabold ${
                    profit >= 0
                      ? "text-green-700"
                      : "text-red-700"
                  }`}
                >
                  ₹{" "}
                  {profit.toLocaleString(
                    "en-IN",
                    {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }
                  )}
                </div>

              </div>

              {/* Profit % */}

              <div
                className={`rounded-lg p-3 border ${
                  profit >= 0
                    ? "bg-emerald-50 border-emerald-200"
                    : "bg-red-50 border-red-200"
                }`}
              >

                <div
                  className={`text-xs font-semibold uppercase ${
                    profit >= 0
                      ? "text-emerald-600"
                      : "text-red-600"
                  }`}
                >
                  Profit %
                </div>

                <div
                  className={`mt-1 text-lg font-extrabold ${
                    profit >= 0
                      ? "text-emerald-700"
                      : "text-red-700"
                  }`}
                >
                  {profitPercent.toFixed(2)}%
                </div>

              </div>

            </div>

          </div>

          {/* ===================================================
              PRODUCTS USED
          ==================================================== */}

          <div className="overflow-x-auto rounded-lg border border-black shadow-sm">

  <table className="w-full min-w-0 table-fixed border-collapse text-sm">

    <thead className="bg-gradient-to-r from-indigo-700 to-blue-700 text-white">

      <tr>

        <th className="border border-black px-3 py-2 text-center text-xs font-bold">
          Product
        </th>

        <th className="border border-black px-3 py-2 text-center text-xs font-bold">
          Quantity
        </th>

        <th className="border border-black px-3 py-2 text-center text-xs font-bold">
          Unit Price
        </th>

        <th className="border border-black px-3 py-2 text-center text-xs font-bold">
          Total
        </th>

      </tr>

    </thead>

    <tbody>

      {allProducts.map((product, index) => {

      

        return (
          <tr
            key={index}
            className="hover:bg-blue-50 transition border border-black"
          >

           <td className="border border-black px-3 py-2 font-semibold text-center text-sm">
  {getDisplayProductName(product)}
</td>

            <td className="border border-black px-3 py-2 text-center text-sm">
              <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded font-semibold text-sm">
                {product.quantity}{" "}
                {formatInventoryUnit(product)}
              </span>
            </td>

            <td className="border border-black px-3 py-2 text-center font-semibold text-indigo-700">
              ₹{" "}
              {Number(
                product.unit_price || 0
              ).toLocaleString(
                "en-IN",
                {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }
              )}
            </td>

            <td className="border border-black px-3 py-2 text-center font-bold text-emerald-700 text-sm">
              ₹{" "}
              {Number(
                product.total || 0
              ).toLocaleString(
                "en-IN",
                {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }
              )}
            </td>

          </tr>
        );
      })}

      {additionalCharges.map(
        (charge, index) => (
          <tr
            key={`charge-${index}`}
            className="hover:bg-blue-50 transition border border-black"
          >

            <td className="border border-black px-3 py-2 font-semibold text-center text-sm">
              {charge.name}
            </td>

            <td className="border border-black px-3 py-2 text-center text-sm">
              1
            </td>

            <td className="border border-black px-3 py-2 text-center font-semibold text-indigo-700">
              ₹{" "}
              {charge.amount.toLocaleString(
                "en-IN",
                {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }
              )}
            </td>

            <td className="border border-black px-3 py-2 text-center font-bold text-emerald-700 text-sm">
              ₹{" "}
              {charge.amount.toLocaleString(
                "en-IN",
                {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }
              )}
            </td>

          </tr>
        )
      )}

    </tbody>

  </table>

</div>

          

      
{/* ===================================================
    PANEL / INVERTER SERIAL NUMBERS
==================================================== */}

{(panelProducts.length > 0 || inverterProducts.length > 0) && (() => {
  const panelSlots = panelProducts.flatMap((product) =>
    getSourceSerialSlots(product)
  );

  const inverterSlots = inverterProducts.flatMap((product) =>
    getSourceSerialSlots(product)
  );

  const panelQuantity = panelProducts.reduce(
    (total, product) => total + Number(product.quantity || 0),
    0
  );

  const assignedPanelCount = panelSlots.filter(
    (slot) => String(slot.serial || "").trim()
  ).length;

  const panelRemaining = Math.max(
    0,
    panelQuantity - assignedPanelCount
  );

  const panelRegisteredSlots = panelSlots.filter(
    (slot) => slot.masterId
  );

  const inverterRegisteredSlots = inverterSlots.filter(
    (slot) => slot.masterId
  );

  const getOptionsForSlots = (slots) => {
    const uniqueOptions = new Map();

    slots.forEach((slot) => {
      const key = `${slot.entryId}:${slot.productIndex}`;
      (serialOptions[key] || []).forEach((option) => {
        const serial = String(option.serial_number || "").trim();
        if (serial) {
          uniqueOptions.set(serial.toLowerCase(), option);
        }
      });
    });

    return Array.from(uniqueOptions.values());
  };

  const panelOptions = getOptionsForSlots(panelRegisteredSlots);
  const inverterOptions = getOptionsForSlots(inverterRegisteredSlots);

  const panelSelectedValues = panelSlots
    .map((slot) => slot.serial)
    .filter((serial) => String(serial || "").trim());

  const inverterSelectedValues = inverterSlots
    .map((slot) => slot.serial)
    .filter((serial) => String(serial || "").trim());

  const panelLoading = panelRegisteredSlots.some((slot) =>
    Boolean(serialLoading[`${slot.entryId}:${slot.productIndex}`])
  );

  const inverterLoading = inverterRegisteredSlots.some((slot) =>
    Boolean(serialLoading[`${slot.entryId}:${slot.productIndex}`])
  );

  const panelCompany = [...new Set(
    panelProducts.map((product) => product.company).filter(Boolean)
  )].join(", ");

  const inverterCompany = [...new Set(
    inverterProducts.map((product) => product.company).filter(Boolean)
  )].join(", ");

  const inverterModel = [...new Set(
    inverterProducts.flatMap((product) => {
      const models = cleanArray(product.inverter_models).filter(Boolean);
      return models.length ? models : [product.specification].filter(Boolean);
    })
  )].join(", ");

  const renderAssignedSerials = (slots, type) => {
    const assigned = slots.filter(
      (slot) => String(slot.serial || "").trim()
    );

    if (!assigned.length) {
      return <span className="text-slate-400">-</span>;
    }

    return (
      <div className="flex flex-col items-center gap-2">
        {assigned.map((slot) => (
          <div
            key={`${type}-${slot.entryId}-${slot.productIndex}-${slot.serialIndex}`}
            className="inline-flex items-center justify-center gap-2"
          >
            <span className="break-all">{slot.serial}</span>

            {!pdfMode && (
              <button
                type="button"
                disabled={savingSerials}
                title="Remove serial number"
                onClick={() =>
                  handleSerialChange(
                    slot.entryId,
                    slot.productIndex,
                    slot.serialIndex,
                    ""
                  )
                }
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 text-sm font-bold text-red-600 hover:bg-red-200 disabled:opacity-50"
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
    );
  };

  const assignNextSerial = (slots, value) => {
    const target = slots.find(
      (slot) =>
        slot.masterId &&
        !String(slot.serial || "").trim()
    );

    if (!target || !value) return;

    handleSerialChange(
      target.entryId,
      target.productIndex,
      target.serialIndex,
      value
    );
  };

  return (
    <div className="mt-8">
      <h3 className="mb-4 border-l-4 border-indigo-700 pl-3 text-xl font-bold">
        Panel / Inverter Serial Numbers
      </h3>

      {!pdfMode && (
        <div className="mb-5 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-3">

          <div className="min-w-0">
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Panel Serial Number
            </label>

            <RegisteredSerialPicker
              value=""
              options={panelOptions}
              selectedValues={panelSelectedValues}
              loading={panelLoading}
              disabled={
                savingSerials ||
                panelRemaining <= 0 ||
                !panelRegisteredSlots.some((slot) => !String(slot.serial || "").trim())
              }
              onChange={(value) => assignNextSerial(panelRegisteredSlots, value)}
            />
          </div>

          <div className="min-w-0">
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Panel Qty
            </label>

            <div className="flex min-h-[42px] items-center rounded-lg border border-slate-300 bg-white px-4">
              <span className="text-lg font-bold text-indigo-700">
                {panelRemaining}
              </span>
              <span className="ml-2 text-xs text-slate-500">
                Remaining
              </span>
            </div>
          </div>

          <div className="min-w-0">
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Inverter Serial Number
            </label>

            <RegisteredSerialPicker
              value=""
              options={inverterOptions}
              selectedValues={inverterSelectedValues}
              loading={inverterLoading}
              disabled={
                savingSerials ||
                !inverterRegisteredSlots.some((slot) => !String(slot.serial || "").trim())
              }
              onChange={(value) => assignNextSerial(inverterRegisteredSlots, value)}
            />
          </div>

        </div>
      )}

      {!pdfMode && (
        <div className="sm:hidden space-y-3">
          <div className="rounded-xl border border-slate-300 p-3">
            <div className="mb-2 text-xs font-bold uppercase text-slate-500">Panel</div>
            <div className="text-sm font-semibold text-slate-800 break-words">
              Company: {panelCompany || "-"}
            </div>
            <div className="mt-2 text-sm font-semibold text-slate-800">
              Serial Number
            </div>
            <div className="mt-1 break-words">
              {renderAssignedSerials(panelSlots, "panel")}
            </div>
          </div>

          <div className="rounded-xl border border-slate-300 p-3">
            <div className="mb-2 text-xs font-bold uppercase text-slate-500">Inverter</div>
            <div className="text-sm font-semibold text-slate-800 break-words">
              Company: {inverterCompany || "-"}
            </div>
            <div className="mt-2 text-sm font-semibold text-slate-800 break-words">
              Model: {inverterModel || "-"}
            </div>
            <div className="mt-2 text-sm font-semibold text-slate-800">
              Serial Number
            </div>
            <div className="mt-1 break-words">
              {renderAssignedSerials(inverterSlots, "inverter")}
            </div>
          </div>
        </div>
      )}

      <div className={`${pdfMode ? "" : "hidden sm:block"} overflow-x-auto rounded-lg border border-black shadow-sm`}>
        <table className="w-full min-w-[1000px] border-collapse text-sm">
          <thead className="bg-gradient-to-r from-indigo-700 to-blue-700 text-white">
            <tr>
              <th className="border border-black px-4 py-3 text-center text-xs font-bold">
                Panel Company
              </th>

              <th className="border border-black px-4 py-3 text-center text-xs font-bold">
                Panel Serial Number
              </th>

              <th className="border border-black px-4 py-3 text-center text-xs font-bold">
                Inverter Company
              </th>

              <th className="border border-black px-4 py-3 text-center text-xs font-bold">
                Model
              </th>

              <th className="border border-black px-4 py-3 text-center text-xs font-bold">
                Inverter Serial Number
              </th>
            </tr>
          </thead>

          <tbody>
            <tr className="hover:bg-blue-50">
              <td className="border border-black px-4 py-4 text-center align-middle font-semibold text-slate-800">
                {panelCompany || "-"}
              </td>

              <td className="border border-black px-4 py-4 text-center align-middle font-semibold text-slate-800">
                {renderAssignedSerials(panelSlots, "panel")}
              </td>

              <td className="border border-black px-4 py-4 text-center align-middle font-semibold text-slate-800">
                {inverterCompany || "-"}
              </td>

              <td className="border border-black px-4 py-4 text-center align-middle font-semibold text-slate-800">
                {inverterModel || "-"}
              </td>

              <td className="border border-black px-4 py-4 text-center align-middle font-semibold text-slate-800">
                {renderAssignedSerials(inverterSlots, "inverter")}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
})()}
          {/* ===================================================
              COST SUMMARY
          ==================================================== */}

          <div className="flex justify-end mt-8">

            <div className="w-full max-w-96 min-w-0 border border-black rounded-xl overflow-hidden text-sm">

              {/* Product Cost */}

              <div className="flex justify-between px-4 py-3 border-b">

                <span className="font-semibold">
                  Product Cost
                </span>

                <span className="font-bold">
                  ₹{" "}
                  {productCost.toLocaleString(
                    "en-IN",
                    {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }
                  )}
                </span>

              </div>

              {/* Additional Charges */}

              <div className="flex justify-between px-4 py-3 border-b">

                <span className="font-semibold">
                  Additional Charges
                </span>

                <span className="font-bold">
                  ₹{" "}
                  {extraCost.toLocaleString(
                    "en-IN",
                    {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }
                  )}
                </span>

              </div>

              {/* Total */}

              <div className="flex justify-between px-4 py-3 bg-indigo-700 text-white">

                <span className="font-bold">
                  Total
                </span>

                <span className="font-bold">
                  ₹{" "}
                  {grandTotal.toLocaleString(
                    "en-IN",
                    {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }
                  )}
                </span>

              </div>

            </div>

          </div>

          {/* ===================================================
    CLOSE BUTTON
=================================================== */}

{!pdfMode && (
  <div className="mt-8">

    {serialSaveError && (
      <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {serialSaveError}
      </div>
    )}

    <div className="flex justify-end gap-3">
      <button
        type="button"
        onClick={onClose}
        className="bg-slate-600 hover:bg-slate-700 transition text-white px-6 py-3 rounded-xl font-semibold"
      >
        Close
      </button>

      <button
        type="button"
        onClick={handleSaveSerials}
        disabled={savingSerials}
        className="bg-gradient-to-r from-indigo-700 to-blue-700 hover:from-indigo-800 hover:to-blue-800 disabled:opacity-60 disabled:cursor-not-allowed shadow-lg transition-all text-white px-8 py-3 rounded-xl font-semibold"
      >
        {savingSerials ? "Saving..." : "Save Serial Changes"}
      </button>
    </div>

  </div>
)}

        </div>

      </div>

    </div>
  );
}