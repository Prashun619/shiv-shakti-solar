import { supabase } from "./supabase";
import { addBilling } from "./billingService";


  // =====================================================
  // HELPERS
  // =====================================================

  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function normalize(value) {
    return String(value ?? "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();
  }

  // =====================================================
// PRODUCT SERIAL NUMBER FUNCTIONS
// =====================================================

function normalizeSerialNumber(value) {
  return String(value ?? "").trim().toUpperCase();
}

// =====================================================
// VALIDATE SERIAL NUMBERS BEFORE INVENTORY SAVE
// =====================================================

export async function validateInventorySerials(products = []) {
  if (!Array.isArray(products)) {
    throw new Error("Invalid product serial data.");
  }

  const submittedSerials = new Set();
  const normalizedNumbers = [];

  products.forEach((item) => {
    const serialNumbers = Array.isArray(item.serial_numbers)
      ? item.serial_numbers
      : [];
    // Serial tracking is restricted to Panel and Inverter products.
    if (
      serialNumbers.some((value) => String(value ?? "").trim()) &&
      !["Panel", "Inverter"].includes(item.product_name)
    ) {
      throw new Error(
        `Serial numbers can only be registered for Panel and Inverter products. "${item.product_name || "Unnamed product"}" does not support serial tracking.`
      );
    }

    serialNumbers.forEach((value) => {
      const serialNumber = String(value ?? "").trim();

      if (!serialNumber) {
        return;
      }

      const normalized = normalizeSerialNumber(serialNumber);

      if (submittedSerials.has(normalized)) {
        throw new Error(
          `Duplicate serial number entered: ${serialNumber}`
        );
      }

      submittedSerials.add(normalized);
      normalizedNumbers.push(normalized);
    });
  });

  // No serial numbers is allowed.
  if (normalizedNumbers.length === 0) {
    return true;
  }

  const { data, error } = await supabase
    .from("product_serial_numbers")
    .select("serial_number")
    .in("serial_number_normalized", normalizedNumbers)
    .is("deleted_at", null);

  if (error) {
    throw error;
  }

  if (data?.length > 0) {
    const duplicates = data
      .map((item) => item.serial_number)
      .join(", ");

    throw new Error(
      `These serial numbers are already registered: ${duplicates}`
    );
  }

  return true;
}

export async function getSerialsByInventoryIds(inventoryIds = []) {
  const ids = [
    ...new Set(
      inventoryIds.filter(Boolean)
    ),
  ];

  if (ids.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from("product_serial_numbers")
    .select(`
      id,
      inventory_id,
      serial_number,
      status,
      created_at,
      updated_at
    `)
    .in("inventory_id", ids)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });

  if (error) {
    throw error;
  }

  return data || [];
}

export async function saveInventorySerials(
  products = [],
  inventoryRows = []
) {
  if (!Array.isArray(products) || !Array.isArray(inventoryRows)) {
    throw new Error("Invalid product serial data.");
  }

  if (products.length !== inventoryRows.length) {
    throw new Error("Product rows could not be matched with inventory records.");
  }

  const serialsToSave = [];
  const submittedSerials = new Set();

  products.forEach((item, index) => {
    const inventoryId = inventoryRows[index]?.id;

    if (!inventoryId) {
      throw new Error("Inventory record ID is missing for serial tracking.");
    }

    const serialNumbers = Array.isArray(item.serial_numbers)
      ? item.serial_numbers
      : [];
    // Serial tracking is restricted to Panel and Inverter products.
    if (
      serialNumbers.some((value) => String(value ?? "").trim()) &&
      !["Panel", "Inverter"].includes(item.product_name)
    ) {
      throw new Error(
        `Serial numbers can only be registered for Panel and Inverter products. "${item.product_name || "Unnamed product"}" does not support serial tracking.`
      );
    }

    serialNumbers.forEach((value) => {
      const serialNumber = String(value ?? "").trim();

      if (!serialNumber) {
        return;
      }

      const normalized = normalizeSerialNumber(serialNumber);

      if (submittedSerials.has(normalized)) {
        throw new Error(
          `Duplicate serial number entered: ${serialNumber}`
        );
      }

      submittedSerials.add(normalized);

      serialsToSave.push({
        inventory_id: inventoryId,
        serial_number: serialNumber,
        serial_number_normalized: normalized,
      });
    });
  });

  if (serialsToSave.length === 0) {
    return [];
  }

  // Check whether any submitted serial already exists anywhere.
  const normalizedNumbers = serialsToSave.map(
    (item) => item.serial_number_normalized
  );

  const { data: existingSerials, error: lookupError } = await supabase
    .from("product_serial_numbers")
    .select("id, inventory_id, serial_number, serial_number_normalized")
    .in("serial_number_normalized", normalizedNumbers)
    .is("deleted_at", null);

  if (lookupError) {
    throw lookupError;
  }

  const existingByNumber = new Map(
    (existingSerials || []).map((serial) => [
      serial.serial_number_normalized,
      serial,
    ])
  );

  const recordsToInsert = [];

  for (const serial of serialsToSave) {
    const existing = existingByNumber.get(
      serial.serial_number_normalized
    );

    if (existing) {
      // Existing serial on the same product row is already saved.
      if (existing.inventory_id === serial.inventory_id) {
        continue;
      }

      throw new Error(
        `Serial number "${serial.serial_number}" is already registered to another inventory product.`
      );
    }

    recordsToInsert.push({
      inventory_id: serial.inventory_id,
      serial_number: serial.serial_number,
      });
  }

  if (recordsToInsert.length === 0) {
    return [];
  }

  const { data: insertedSerials, error: insertError } = await supabase
    .from("product_serial_numbers")
    .insert(recordsToInsert)
    .select("id, inventory_id, serial_number, status");

  if (insertError) {
    if (insertError.code === "23505") {
      throw new Error(
        "One or more serial numbers already exist. Please check the entries."
      );
    }

    throw insertError;
  }

  const historyRows = (insertedSerials || []).map((serial) => ({
    serial_id: serial.id,
    event_type: "created",
    new_status: "in_stock",
    notes: "Serial number registered during inventory purchase",
  }));

  if (historyRows.length > 0) {
    const { error: historyError } = await supabase
      .from("product_serial_history")
      .insert(historyRows);

    if (historyError) {
      throw new Error(
        `Serial numbers were saved, but their history could not be created: ${historyError.message}`
      );
    }
  }

  return insertedSerials || [];
}

  function isKg(item) {
    return normalize(item?.unit) === "kg";
  }

  function isCChannel(item) {
    const productName = normalize(item?.product_name);

    return (
      productName ===
        normalize("C Channel 140x50x2 mm 9ft") ||
      productName ===
        normalize("C Channel 140x50x2 mm 21ft") ||
      productName === normalize("Rafter 80*40*2 mm 21ft") ||
      productName === normalize("Purlin 41*41*2 mm 21ft") ||
      productName === normalize("Sloted Purlin 41*41*2 mm 21ft")
    );
  }

  


  // =====================================================
  // PRODUCT KEY
  // =====================================================

  function cleanText(value) {
    return String(value ?? "").trim();
  }

  function getProductKey(product = {}) {
    const lengthFt =
      isCChannel(product)
        ? num(product.length_ft ?? product.length)
        : 0;

    return [
      cleanText(product.company),
      cleanText(product.product_name),
      cleanText(product.specification),
      lengthFt,
    ]
      .join("|")
      .toLowerCase();
  }


  // =====================================================
  // GET MASTER INVENTORY
  // =====================================================

  export async function getMasterInventory() {
    const {
      data,
      error,
    } = await supabase
      .from("inventory")
      .select("*")
      .order("date", {
        ascending: true,
      })
      .order("id", {
        ascending: true,
      });

    if (error) {
      console.error(
        "GET MASTER INVENTORY ERROR:",
        error
      );

      throw error;
    }

    const rows = data || [];

    const masterMap = new Map();

    rows.forEach((row) => {
      if (row.active === false) {
        return;
      }

      const company =
        String(row.company || "").trim();

      const productName =
        String(row.product_name || "").trim();

      const specification =
        String(row.specification || "").trim();

      const category =
        String(row.category || "").trim();

      const unit =
        String(row.unit || "Nos").trim();

      const lengthFt =
    isCChannel(row)
      ? num(row.length_ft ?? row.length)
      : 0;

      if (
    String(row.product_name || "")
      .toLowerCase()
      .includes("c channel")
  ) {
    console.log(
      "C CHANNEL MASTER DEBUG:",
      {
        product_name: row.product_name,
        length_ft: row.length_ft,
        length: row.length,
        isCChannel: isCChannel(row),
        lengthFt: lengthFt,
        quantity: row.quantity,
        purchased_quantity:
  row.purchased_quantity,

used_quantity:
  row.used_quantity,
      }
    );
  }

  const isInverter =
    normalize(category) === "inverter" ||
    normalize(productName) === "inverter";

  const inverterModel =
    isInverter
      ? String(row.inverter_model || "").trim()
      : "";

  const key = [
    company,
    productName,
    specification,
    lengthFt,
    ...(isInverter ? [inverterModel] : []),
  ]
    .map(normalize)
    .join("|");

      if (!masterMap.has(key)) {
        masterMap.set(key, {
          id: row.id,

          product_name:
            productName,

            length_ft:
    lengthFt,

          company:
            company,

          specification:
            specification,

          inverter_model:
            inverterModel,

          category:
            category,

          hsn_sac_code:
            String(row.hsn_sac_code || "").trim(),

          purchase_type:
            row.purchase_type || "",

          unit:
            unit,

          purchased_quantity: 0,

          used_quantity: 0,

          total_weight: 0,

          used_weight: 0,

          unit_cost: 0,

          total_cost: 0,

          inventory_ids: [],
        });
      }

      const master =
        masterMap.get(key);

      if (!master.hsn_sac_code && row.hsn_sac_code) {
        master.hsn_sac_code = String(row.hsn_sac_code).trim();
      }


      // =================================================
      // PURCHASE QUANTITY
      // =================================================

      const purchasedQuantity =
        num(
          row.purchased_quantity ??
          row.quantity
        );

      master.purchased_quantity +=
        purchasedQuantity;


      // =================================================
      // PURCHASE COST
      // =================================================

      const rowQuantity =
        purchasedQuantity;

      const rowPrice =
        num(row.price);

      const rowGST =
        num(row.gst);

      const rowTransportation =
        num(row.transportation);

      let rowBaseCost = 0;

      if (isKg(row)) {

        const totalWeight =
          num(row.total_weight);

        rowBaseCost =
          totalWeight *
          rowPrice;

      } else if (isCChannel(row)) {

        // C Channel purchase price is ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹ / Kg.
        // Total purchase cost is based on total weight.

        rowBaseCost =
          num(row.total_weight) *
          rowPrice;

      } else {

        rowBaseCost =
          rowQuantity *
          rowPrice;
      }


      const rowGSTAmount =
        rowBaseCost *
        rowGST /
        100;


      // =================================================
      // FINAL LANDED PURCHASE COST
      // =================================================

      const rowTotalCost =
        rowBaseCost +
        rowGSTAmount +
        rowTransportation;


      master.total_cost +=
        rowTotalCost;


      // =================================================
      // USED QUANTITY
      // =================================================

      const usedQuantity =
        num(row.used_quantity);

      master.used_quantity +=
        usedQuantity;


      // =================================================
      // WEIGHT
      // =================================================

      if (isKg(row)) {

    master.total_weight +=
      num(row.total_weight);

    master.used_weight +=
      num(row.used_weight);

  } else if (isCChannel(row)) {

    master.total_weight +=
      num(row.total_weight);

    master.used_weight +=
      num(row.used_weight);
  }


      // =================================================
      // INVENTORY IDS
      // =================================================

      master.inventory_ids.push(
        row.id
      );
    });


    // =====================================================
    // CALCULATE REMAINING
    // =====================================================

      masterMap.forEach((master) => {

      // ===================================================
      // KG
      // ===================================================

      if (isKg(master)) {

        const remainingWeight =
          Math.max(
            num(master.total_weight) -
            num(master.used_weight),
            0
          );

        master.available_weight =
          remainingWeight;

        master.quantity =
          remainingWeight;

        master.remaining =
          remainingWeight;

      }

      // ===================================================
      // C CHANNEL
      // ===================================================
      //
      // Inventory purchase quantity = PIECES
      // Material consumption quantity = FEET
      //
      // Example:
      //
      // 14 pieces ÃƒÆ’Ã¢â‚¬â€ 9 ft = 126 ft
      // Used = 15 ft
      // Remaining = 111 ft
      //
      // ===================================================

      else if (isCChannel(master)) {

        const purchasedPieces =
          num(
            master.purchased_quantity
          );

        const lengthFt =
          num(
            master.length_ft
          );

        const purchasedFeet =
          purchasedPieces *
          lengthFt;

        const usedFeet =
          num(
            master.used_quantity
          );

        const remainingFeet =
          Math.max(
            purchasedFeet -
            usedFeet,
            0
          );

        master.quantity =
          remainingFeet;

        master.remaining =
          remainingFeet;

        master.available_quantity =
          remainingFeet;

        master.live_quantity =
          remainingFeet;

        master.live_remaining =
          remainingFeet;
      }

      // ===================================================
      // NORMAL PRODUCTS
      // ===================================================

      else {

        const remainingQuantity =
          Math.max(
            num(master.purchased_quantity) -
            num(master.used_quantity),
            0
          );

        master.quantity =
          remainingQuantity;

        master.remaining =
          remainingQuantity;
      }


      // ===================================================
// MASTER UNIT COST
// ===================================================
//
// C CHANNEL:
// unit_cost = total landed cost / total feet
//
// NORMAL PRODUCTS:
// unit_cost = total landed cost / quantity
// ===================================================

const purchasedQty =
  num(
    master.purchased_quantity
  );

if (isCChannel(master)) {
  const purchasedFeet =
    purchasedQty *
    num(master.length_ft);

  master.unit_cost =
    purchasedFeet > 0
      ? master.total_cost /
        purchasedFeet
      : 0;
} else {
  master.unit_cost =
    purchasedQty > 0
      ? master.total_cost /
        purchasedQty
      : 0;
}
    });


    return Array.from(
      masterMap.values()
    );
  }


  // =====================================================
  // GET LIVE INVENTORY STOCK
  // =====================================================
  //
  // MASTER INVENTORY IS THE SOURCE OF TRUTH.
  //
  // When editing Material Consumption, the old
  // consumption is excluded so that its quantity
  // becomes available again for validation.
  //

  export async function getLiveInventoryStock(
    excludeConsumptionId = null
  ) {

    // ===================================================
    // GET MASTER INVENTORY
    // ===================================================

    const masterInventory =
      await getMasterInventory();


    // ===================================================
    // GET ALL USED MATERIAL CONSUMPTION
    // ===================================================

    const {
      data: usedRows,
      error,
    } = await supabase
      .from("used_inventory")
      .select("*");

    if (error) {
      console.error(
        "GET LIVE INVENTORY STOCK ERROR:",
        error
      );

      throw error;
    }

    const consumptionRows =
      usedRows || [];


    // ===================================================
    // BUILD EXCLUDED CONSUMPTION
    // ===================================================

    const excludedProducts =
      new Map();


    if (excludeConsumptionId) {

      const excludedRow =
        consumptionRows.find(
          (row) =>
            String(row.id) ===
            String(excludeConsumptionId)
        );


      if (
        excludedRow &&
        Array.isArray(excludedRow.products)
      ) {

        excludedRow.products.forEach(
          (product) => {

            const key =
              getProductKey(product);

            const quantity =
              num(product.quantity);


            if (!key || quantity <= 0) {
              return;
            }


            excludedProducts.set(
              key,
              (
                excludedProducts.get(key) ||
                0
              ) + quantity
            );
          }
        );
      }
    }


    // ===================================================
    // CALCULATE LIVE STOCK
    // ===================================================

    return masterInventory.map(
      (master) => {

        const key =
          getProductKey(master);

            const masterPurchased =
          num(
            master.purchased_quantity
          );

        const masterUsed =
          num(
            master.used_quantity
          );

        const excludedQuantity =
          num(
            excludedProducts.get(key)
          );


        // =================================================
        // LIVE AVAILABLE QUANTITY
        // =================================================
        //
        // C CHANNEL
        //
        // Purchased = pieces
        // Used      = feet
        //
        // Therefore convert purchased pieces
        // into feet before subtracting used feet.
        //
        // Example:
        //
        // 14 ÃƒÆ’Ã¢â‚¬â€ 9 ft = 126 ft
        // Used = 15 ft
        // Available = 111 ft
        //
        // =================================================

        let availableQuantity;

        if (isCChannel(master)) {

          const lengthFt =
            num(
              master.length_ft
            );

          const purchasedFeet =
            masterPurchased *
            lengthFt;

          const usedFeet =
            Math.max(
              masterUsed -
              excludedQuantity,
              0
            );

          availableQuantity =
            Math.max(
              purchasedFeet -
              usedFeet,
              0
            );

        } else {

          availableQuantity =
            Math.max(
              masterPurchased -
              (
                masterUsed -
                excludedQuantity
              ),
              0
            );
        }

        // =================================================
        // KG
        // =================================================

        if (isKg(master)) {

          const totalWeight =
            num(master.total_weight);

          const usedWeight =
            num(master.used_weight);


          return {
            ...master,

            live_quantity:
              availableQuantity,

            live_remaining:
              availableQuantity,

            live_weight:
              Math.max(
                totalWeight -
                usedWeight,
                0
              ),
          };
        }


        // =================================================
        // NORMAL / PANEL / INVERTER
        // =================================================

        return {
          ...master,

          live_quantity:
            availableQuantity,

          live_remaining:
            availableQuantity,
        };
      }
    );
  }


  // =====================================================
  // VALIDATE LIVE STOCK
  // =====================================================

  export async function validateLiveStock(
    products = [],
    excludeConsumptionId = null
  ) {

    const liveStock =
      await getLiveInventoryStock(
        excludeConsumptionId
      );


    const stockMap =
      new Map();


    liveStock.forEach(
      (item) => {

        stockMap.set(
          getProductKey(item),
          item
        );
      }
    );


    for (
      const product of products
    ) {

      const requiredQuantity =
        num(product.quantity);


      if (
        requiredQuantity <= 0
      ) {
        continue;
      }


      const key =
        getProductKey(product);


      const stock =
        stockMap.get(key);


      const available =
        num(
          stock?.live_quantity
        );


      if (
        requiredQuantity >
        available
      ) {

              const displayUnit =
          isCChannel(product)
            ? "ft"
            : product.unit || "Nos";

        throw new Error(
          `${product.product_name || "Product"} has only ${available} ${displayUnit} available. You are trying to use ${requiredQuantity} ${displayUnit}.`
        );
      }
    }


    return true;
  }


  // =====================================================
  // GET INVENTORY BATCHES FOR FIFO CONSUMPTION
  // =====================================================

  export async function getInventoryBatchesForConsumption(
    productName,
    company = "",
    specification = ""
  ) {

    if (!productName) {
      return [];
    }


    const {
      data,
      error,
    } = await supabase
      .from("inventory")
      .select("*")
      .eq(
        "active",
        true
      )
      .order(
        "date",
        {
          ascending: true,
        }
      )
      .order(
        "id",
        {
          ascending: true,
        }
      );


    if (error) {

      console.error(
        "GET INVENTORY BATCHES FOR CONSUMPTION ERROR:",
        error
      );

      throw error;
    }


    const wantedProduct =
      normalize(productName);

    const wantedCompany =
      normalize(company);

    const wantedSpecification =
      normalize(specification);


    return (data || []).filter((row) => {

      if (
        normalize(row.product_name) !==
        wantedProduct
      ) {
        return false;
      }


      if (
        wantedCompany &&
        normalize(row.company) !==
        wantedCompany
      ) {
        return false;
      }


      if (
        wantedSpecification &&
        normalize(row.specification) !==
        wantedSpecification
      ) {
        return false;
      }


      return true;
    });
  }


  // =====================================================
  // CALCULATE PRODUCT BASE
  // =====================================================

 export function calculateProductBase(item = {}) {

  const quantity =
    num(item.quantity);

  const price =
    num(item.price);


  let baseAmount = 0;


  // =================================================
  // C CHANNEL
  // =================================================
  //
  // quantity    = pieces
  // length_ft   = feet per piece
  // total_weight = total kg
  // price       = ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹ / Kg
  //
  // Purchase cost is calculated from TOTAL WEIGHT.
  //
  // =================================================

  if (isCChannel(item)) {

    const totalWeight =
      num(item.total_weight);

    baseAmount =
      totalWeight *
      price;

  }

  // =================================================
  // KG PRODUCTS
  // =================================================

  else if (isKg(item)) {

    const totalWeight =
      item.weight_per_piece !== undefined &&
      item.weight_per_piece !== null

        ? quantity *
          num(item.weight_per_piece)

        : num(item.total_weight);


    baseAmount =
      totalWeight *
      price;

  }

  // =================================================
  // NORMAL PRODUCTS
  // =================================================

  else {

    baseAmount =
      quantity *
      price;
  }


  return baseAmount;
}


  // =====================================================
  // CALCULATE PRODUCT GST
  // =====================================================

  export function calculateProductGST(item = {}) {

    const baseAmount =
      calculateProductBase(item);

    const gst =
      num(item.gst);


    return (
      baseAmount *
      gst /
      100
    );
  }

function calculateItemBase(item) {
  const quantity = Number(item.quantity || 0);
  const price = Number(item.price || 0);

  // Kg products:
  // price is per Kg and total_weight is the bill weight
  if (item.unit === "Kg") {
    return Number(item.total_weight || 0) * price;
  }

  // Normal products
  return quantity * price;
}

function calculateItemGST(item) {
  const base = calculateItemBase(item);
  const gst = Number(item.gst || 0);

  return (base * gst) / 100;
}

  // =====================================================
  // GET ALL INVENTORY
  // =====================================================

  export async function getInventory() {

    const {
      data,
      error,
    } = await supabase
      .from("inventory")
      .select("*")
      .order(
        "date",
        {
          ascending: false,
        }
      )
      .order(
        "id",
        {
          ascending: false,
        }
      );


    if (error) {
      throw error;
    }


    const rows =
      data || [];


    return rows.map((item) => {

      const quantity =
        num(
          item.purchased_quantity ??
          item.quantity
        );

      const price =
        num(item.price);

      const gst =
        num(item.gst);

      const transportation =
        num(item.transportation);


      // =================================================
      // BASE AMOUNT
      // =================================================

      const baseAmount =
        calculateItemBase({
          ...item,
          quantity,
          price,
        });


      // =================================================
      // GST
      // =================================================

      const gstAmount =
        calculateItemGST({
          ...item,
          quantity,
          price,
        });


      // =================================================
      // FINAL LANDED COST
      // =================================================
      //
      // Base Price
      // + GST
      // + Allocated Transportation
      //

      const totalCost =
        baseAmount +
        gstAmount +
        transportation;


      // =================================================
  // FINAL UNIT COST
  // =================================================
  //
  // IMPORTANT:
  // Use the exact unit_cost stored in the inventory
  // table.
  //
  // Material Consumption FIFO also uses this same
  // value, so Inventory View and Material Consumption
  // will always show/use the same Unit Cost.
  //

    const storedUnitCost =
    num(item.unit_cost);

  // Keep serial tracking fields out of the inventory table.
  const {
    saved_serial_numbers,
    serial_numbers,
    serial_input,
    ...inventoryItem
  } = item;

  return {
    ...inventoryItem,

    unit_cost:
      storedUnitCost,

    total_amount:
      totalCost,
  };

    
    });
  }


  // =====================================================
  // GENERATE BATCH ID
  // =====================================================

  function createBatchId() {

    return (
      `PUR${Date.now()}` +
      `${Math.floor(
        Math.random() * 1000
      )}`
    );
  }


  // =====================================================
  // TRANSPORTATION ALLOCATION
  // =====================================================
  //
  // Transportation is divided according to the
  // purchase value of each product.
  //
  // Example:
  //
  // Product A = ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹1,00,000
  // Product B = ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹50,000
  // Transportation = ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹15,000
  //
  // A gets ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹10,000
  // B gets ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹5,000
  //
  // Last row receives the remaining amount to avoid
  // rounding differences.
  //

  function calculateTransportationAllocation(
    totalTransportation,
    itemValue,
    totalPurchaseValue,
    isLastItem,
    allocatedTransportation
  ) {

    const transport =
      Number(totalTransportation || 0);

    const value =
      Number(itemValue || 0);

    const totalValue =
      Number(totalPurchaseValue || 0);


    if (
      transport <= 0 ||
      value <= 0 ||
      totalValue <= 0
    ) {
      return 0;
    }


    // ===================================================
    // LAST ITEM
    // ===================================================

    if (isLastItem) {

      return Math.max(
        0,
        transport -
        Number(
          allocatedTransportation || 0
        )
      );
    }


    // ===================================================
    // PROPORTIONAL ALLOCATION
    // ===================================================

    return (
      value /
      totalValue
    ) *
    transport;
  }


  // Product
// Calculated from product quantity / weight

  function getPurchaseValue(item) {

    

    // ===================================================
    // NORMAL PRODUCT
    // ===================================================

    return calculateProductBase(item);
  }


  // =====================================================
  // PREPARE PURCHASE ITEM
  // =====================================================

  function preparePurchaseItem(
    item,
    transportation,
    itemValue,
    totalPurchaseValue,
    isLastItem,
    allocatedTransportation,
    batchId,
    date,
    supplier,
    existingRow = null
  ) {

    


    // ===================================================
    // ALLOCATED TRANSPORTATION
    // ===================================================

    const rowTransportation =
      calculateTransportationAllocation(
        transportation,
        itemValue,
        totalPurchaseValue,
        isLastItem,
        allocatedTransportation
      );


   


    // ===================================================
    // NORMAL PRODUCT
    // ===================================================

    const quantity =
      num(item.quantity);

    const price =
      num(item.price);


  const weightPerPiece =
    num(
      item.weight_per_piece ??
      item.total_weight
    );



  const totalWeight =
    isCChannel(item)
      ? num(item.total_weight)
      : isKg(item)
        ? quantity * weightPerPiece
        : 0;


    const gst =
      num(item.gst);


    // =================================================
    // BASE AMOUNT
    // =================================================

    const baseAmount =
      calculateProductBase({
        ...item,

        quantity,

        price,

        total_weight:
          totalWeight,

        weight_per_piece:
          undefined,
      });


    // =================================================
    // GST AMOUNT
    // =================================================

    const gstAmount =
      baseAmount *
      gst /
      100;


    // =================================================
    // FINAL LANDED TOTAL
    // =================================================

    const totalAmount =
      baseAmount +
      gstAmount +
      rowTransportation;


   

    // =================================================
// FINAL UNIT COST
// =================================================
//
// C CHANNEL:
// unit_cost = final landed cost / total feet
//
// Normal products:
// unit_cost = final landed cost / quantity
//
// =================================================

const cChannelTotalFeet =
  isCChannel(item)
    ? quantity *
      num(item.length_ft)
    : 0;


const unitCost =
  isCChannel(item)

    ? (
        cChannelTotalFeet > 0
          ? totalAmount /
            cChannelTotalFeet
          : 0
      )

    : (
        quantity > 0
          ? totalAmount /
            quantity
          : 0
      );


    return {

      ...(existingRow?.id
        ? {
            id:
              existingRow.id,
          }
        : {}),

      date,

      supplier,

      product_name:
        item.product_name,

      category:
        item.category || "",

      company:
        item.company || "",

      specification:
  item.specification || "",
      hsn_sac_code:
        String(item.hsn_sac_code || "").trim(),

      inverter_model:
        item.product_name === "Inverter"
          ? String(item.inverter_model || "").trim()
          : null,

length_ft:
  isCChannel(item)
    ? num(item.length_ft)
    : num(
        item.length_ft ??
        item.length
      ),

  quantity,

      purchased_quantity:
        quantity,

      used_quantity:
        existingRow
          ? num(
              existingRow.used_quantity
            )
          : 0,

      unit:
        item.unit || "Nos",

      // Original purchase price
      price,

      total_weight:
        totalWeight,

      gst,

      cgst:
        0,

      sgst:
        0,

      // Allocated transportation
      transportation:
        rowTransportation,

      // Final total
      total_amount:
        totalAmount,

      // Final landed unit cost
      unit_cost:
        unitCost,

      remarks:
        item.remarks || "",

      active:
        existingRow?.active ??
        true,

      is_default:
        existingRow?.is_default ??
        false,

      batch_id:
        batchId,

      purchase_type:
        "Product",

  
    };
  }


  // =====================================================
  // GET PURCHASE QUANTITY
  // =====================================================

  function getPurchaseQuantity(item) {

    return num(
      item.quantity
    );
  }


  // =====================================================
  // ADD INVENTORY
  // =====================================================

 
export async function addInventory(purchase) {
  
  const {
  date,
  supplier,
  paid_by = "Shiv Shakti Solar",
  payment_mode = "Cash",
  transportation_payment_mode = "Cash",
  transportation = 0,
  products = [],
} = purchase;

  if (!Array.isArray(products) || products.length === 0) {
    throw new Error("At least one product is required.");
  }

  // Validate serial numbers before writing inventory records.
await validateInventorySerials(products);

  const batchId = createBatchId();

  // Calculate product purchase value excluding transportation.
  const totalPurchaseValue = products.reduce(
    (sum, item) => sum + getPurchaseValue(item),
    0
  );

  // Calculate GST separately.
  const totalGST = products.reduce(
    (sum, item) => sum + calculateProductGST(item),
    0
  );

  const dealerPaymentAmount =
    totalPurchaseValue + totalGST;

  let allocatedTransportation = 0;

  // Prepare inventory rows.
  const rows = products.map((item, index) => {
    const isLastItem = index === products.length - 1;
    const itemValue = getPurchaseValue(item);

    const row = preparePurchaseItem(
      item,
      transportation,
      itemValue,
      totalPurchaseValue,
      isLastItem,
      allocatedTransportation,
      batchId,
      date,
      supplier
    );

        if (!isLastItem) {
      allocatedTransportation += num(row.transportation);
    }

    // Use the form UUID as the actual inventory row ID.
    // This lets serial records link to the exact inventory product.
    row.id = item.id;

    return row;
  });

  // Save inventory first.
  const { data, error } = await supabase
    .from("inventory")
    .insert(rows)
    .select();

    if (error) {
    throw error;
  }

  // Save serial numbers separately from inventory quantities and costing.
  await saveInventorySerials(products, rows);

  // Use the batch ID to identify these ledger entries.
  const batchReference = `[Inventory Batch: ${batchId}]`;

  const productSummary = products
    .map((item) => {
      const name = item.product_name || "Product";
      const specification = item.specification
        ? ` (${item.specification})`
        : "";

      return `${name}${specification}`;
    })
    .join(", ");

  // Create Dealer Payment only when the purchase amount is positive.
  if (dealerPaymentAmount > 0) {
   await addBilling({
  date,
  type: "Dealer Payment",
  company: supplier,
  paid_by,
  source_type: `Inventory:${batchId}`,
  payment_mode,
  amount: dealerPaymentAmount,
  remarks: `Payment to ${supplier}`,
});
  }

  // Create Transportation Expense separately, exactly once.
  const transportationAmount = num(transportation);

  if (transportationAmount > 0) {
    await addBilling({
  date,
  type: "Expense",
  company: "Transportation",
  paid_by: "Shiv Shakti Solar",
  source_type: `Inventory:${batchId}`,
  payment_mode: transportation_payment_mode,
  amount: transportationAmount,
  remarks: `Transportation Charges for ${supplier}`,
});
  }

  return data || [];
}



  // =====================================================
  // UPDATE COMPLETE INVENTORY BATCH
  // =====================================================

  export async function updateInventoryBatch(
    batchId,
    {
      date,
      supplier,
      paid_by = "Shiv Shakti Solar",
      transportation = 0,
      payment_mode = "Cash",
      transportation_payment_mode = "Cash",
      products = [],
    }
  ) {

    if (!batchId) {

      throw new Error(
        "Batch ID is required."
      );
    }


    if (
      !Array.isArray(products) ||
      products.length === 0
    ) {

      throw new Error(
  "At least one product is required."
);
    }

    // Validate new serial numbers before updating inventory records.
await validateInventorySerials(products);

    const existingRows =
      await getInventoryByBatch(
        batchId
      );


    const existingMap =
      new Map(
        existingRows.map(
          (row) => [
            row.id,
            row,
          ]
        )
      );


    const usedExistingIds =
      new Set();


    // ===================================================
    // TOTAL PURCHASE VALUE
    // ===================================================

    const totalPurchaseValue =
      products.reduce(
        (sum, item) =>
          sum +
          getPurchaseValue(item),
        0
      );


    let allocatedTransportation = 0;


    // ===================================================
    // PREPARE UPDATED ROWS
    // ===================================================

    const preparedRows =
      products.map(
        (item, index) => {

          const existingRow =
            item.id
              ? existingMap.get(
                  item.id
                )
              : null;


          if (existingRow?.id) {

            usedExistingIds.add(
              existingRow.id
            );
          }


          const isLastItem =
            index ===
            products.length - 1;


          const itemValue =
            getPurchaseValue(item);


          const row =
            preparePurchaseItem(
              item,
              transportation,
              itemValue,
              totalPurchaseValue,
              isLastItem,
              allocatedTransportation,
              batchId,
              date,
              supplier,
              existingRow
            );


          if (!isLastItem) {

            allocatedTransportation +=
              num(
                row.transportation
              );
          }


          return row;
        }
      );

          // ===================================================
    // CHECK REMOVED ROWS FOR LINKED SERIAL NUMBERS
    // ===================================================

    const rowsToDelete =
      existingRows.filter(
        (row) =>
          !usedExistingIds.has(row.id) &&
          !preparedRows.some(
            (newRow) => newRow.id === row.id
          )
      );

    if (rowsToDelete.length > 0) {
      const removedInventoryIds = rowsToDelete.map(
        (row) => row.id
      );

      const { data: linkedSerials, error: serialCheckError } =
        await supabase
          .from("product_serial_numbers")
          .select("id, inventory_id, serial_number")
          .in("inventory_id", removedInventoryIds);

      if (serialCheckError) {
        throw serialCheckError;
      }

      if (linkedSerials?.length > 0) {
        const serialList = linkedSerials
          .map((serial) => serial.serial_number)
          .join(", ");

        throw new Error(
          `Cannot remove inventory products because serial numbers are registered to them: ${serialList}. Manage those serials first.`
        );
      }
    }

    // ===================================================
    // UPDATE / INSERT
    // ===================================================

    for (
      const row of preparedRows
    ) {

      if (row.id) {

        const {
          id,
          ...payload
        } = row;


        const {
          error,
        } = await supabase
          .from("inventory")
          .update(payload)
          .eq(
            "id",
            id
          );


        if (error) {
          throw error;
        }

      } else {

        const {
          data,
          error,
        } = await supabase
          .from("inventory")
          .insert(row)
          .select()
          .single();


        if (error) {
          throw error;
        }


        row.id =
          data?.id;
      }
    }

        // Save newly entered serials against their actual inventory IDs.
    await saveInventorySerials(products, preparedRows);

      for (
      const row of rowsToDelete
    ) {

      const {
        error,
      } = await supabase
        .from("inventory")
        .delete()
        .eq(
          "id",
          row.id
        );


      if (error) {
        throw error;
      }
    }


    // ===================================================
    // SYNC LINKED FINANCE ENTRIES
    // ===================================================

    const dealerPaymentAmount =
      totalPurchaseValue +
      products.reduce(
        (sum, item) => sum + calculateProductGST(item),
        0
      );

    const transportationAmount =
      Math.max(0, num(transportation));

    const { data: linkedBillingRows, error: billingFetchError } =
      await supabase
        .from("billing")
        .select("*")
        .eq("source_type", `Inventory:${batchId}`);

    if (billingFetchError) {
      throw billingFetchError;
    }

    const syncInventoryBilling = async ({
      type,
      company,
      amount,
      paymentMode,
      paidBy = "Shiv Shakti Solar",
      remarks,
    }) => {
      const matchingRows = (linkedBillingRows || []).filter(
        (row) =>
          row.type === type &&
          (type !== "Expense" || row.company === "Transportation")
      );

      if (amount > 0) {
        const existingEntry = matchingRows[0];

        const billingPayload = {
          date,
          type,
          company,
          paid_by: paidBy,
          source_type: `Inventory:${batchId}`,
          payment_mode:
            existingEntry?.payment_mode ||
            paymentMode ||
            "Cash",
          amount,
          remarks,
        };

        if (existingEntry) {
          const { error } = await supabase
            .from("billing")
            .update(billingPayload)
            .eq("id", existingEntry.id);

          if (error) {
            throw error;
          }
        } else {
          await addBilling({
            ...billingPayload,
            payment_mode: paymentMode || "Cash",
          });
        }

        // Remove duplicate linked entries.
        for (const duplicate of matchingRows.slice(1)) {
          const { error } = await supabase
            .from("billing")
            .delete()
            .eq("id", duplicate.id);

          if (error) {
            throw error;
          }
        }
      } else {
        // Remove linked entries when the amount becomes zero.
        for (const entry of matchingRows) {
          const { error } = await supabase
            .from("billing")
            .delete()
            .eq("id", entry.id);

          if (error) {
            throw error;
          }
        }
      }
    };

    await syncInventoryBilling({
      type: "Dealer Payment",
      company: supplier,
      amount: dealerPaymentAmount,
      paymentMode: payment_mode,
      paidBy: paid_by,
      remarks: `Payment to ${supplier}`,
    });

    await syncInventoryBilling({
      type: "Expense",
      company: "Transportation",
      amount: transportationAmount,
      paymentMode: transportation_payment_mode,
      remarks: `Transportation Charges for ${supplier}`,
    });
    return true;
  }


  // =====================================================
  // UPDATE SINGLE INVENTORY ROW
  // =====================================================

  export async function updateInventory(
    id,
    item
  ) {

    if (!id) {

      throw new Error(
        "Inventory ID is required."
      );
    }


    const existingRows =
      item.batch_id
        ? await getInventoryByBatch(
            item.batch_id
          )
        : [];


    const existingRow =
      existingRows.find(
        (row) =>
          row.id === id
      );


    const batchId =
      item.batch_id ||
      existingRow?.batch_id ||
      createBatchId();


    const itemValue =
      getPurchaseValue(item);


    const row =
      preparePurchaseItem(
        item,
        item.transportation || 0,
        itemValue,
        itemValue,
        true,
        0,
        batchId,
        item.date,
        item.supplier,
        existingRow
      );


    const {
      id: rowId,
      ...payload
    } = row;


    const {
      data,
      error,
    } = await supabase
      .from("inventory")
      .update(payload)
      .eq(
        "id",
        rowId || id
      )
      .select()
      .single();


    if (error) {
      throw error;
    }


    return data;
  }


  // =====================================================
  // DELETE INVENTORY
  // =====================================================

export async function deleteInventory(id) {
  if (!id) {
    throw new Error("Purchase ID is required.");
  }

  const { data, error } = await supabase.rpc(
    "delete_inventory_purchase_batch",
    {
      p_inventory_id: id,
    }
  );

  if (error) {
    throw error;
  }

  if (!data || data.success !== true) {
    throw new Error("Purchase deletion could not be confirmed.");
  }

  return data;
}


  // =====================================================
  // CALCULATE UNIT COST
  // =====================================================
  //
  // FINAL UNIT COST:
  //
  // Purchase Price
  // + GST
  // + Allocated Transportation per unit
  //
  // This function returns the final landed unit cost.
  //

// =====================================================
// CALCULATE UNIT COST
// =====================================================

export function calculateUnitCost(
  product = {}
) {


  // ===================================================
  // NORMAL PRODUCT
  // ===================================================

  const quantity =
    num(product.quantity);

  const price =
    num(product.price);

  const gst =
    num(product.gst);

  const transportation =
    num(product.transportation);

  let baseAmount = 0;


  // ===================================================
  // C CHANNEL
  // ===================================================

  if (isCChannel(product)) {

    const totalWeight =
      num(product.total_weight);

    baseAmount =
      totalWeight *
      price;

  }


  // ===================================================
  // KG PRODUCT
  // ===================================================

  else if (isKg(product)) {

    const totalWeight =
      num(product.total_weight);

    baseAmount =
      totalWeight *
      price;

  }


  // ===================================================
  // OTHER PRODUCTS
  // ===================================================

  else {

    baseAmount =
      quantity *
      price;
  }


  // ===================================================
  // GST + TRANSPORT
  // ===================================================

  const gstAmount =
    baseAmount *
    gst /
    100;

  const totalCost =
    baseAmount +
    gstAmount +
    transportation;


// ===================================================
// C CHANNEL = ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹ / FT
// ===================================================
//
// Total cost already includes:
//   Material Cost
//   + GST
//   + Transportation
//
// Convert the total landed cost into ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹ / ft.
//

if (isCChannel(product)) {

  const totalFeet =
    quantity *
    num(product.length_ft);

  return totalFeet > 0
    ? totalCost / totalFeet
    : 0;
}


  // ===================================================
  // OTHER PRODUCTS = ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹ / UNIT
  // ===================================================

  return quantity > 0
    ? totalCost / quantity
    : 0;
}

  // =====================================================
  // GET INVENTORY BY BATCH
  // =====================================================

  export async function getInventoryByBatch(
    batchId
  ) {

    if (!batchId) {
      return [];
    }


    const {
      data,
      error,
    } = await supabase
      .from("inventory")
      .select("*")
      .eq(
        "batch_id",
        batchId
      )
      .order(
        "id",
        {
          ascending: true,
        }
      );


    if (error) {

      console.error(
        "GET INVENTORY BY BATCH ERROR:",
        error
      );

      throw error;
    }


    return data || [];
  }


  // =====================================================
  // GET LATEST INVENTORY BY PRODUCT
  // =====================================================

  export async function getLatestInventoryByProduct(
    productName
  ) {

    const {
      data,
      error,
    } = await supabase
      .from("inventory")
      .select("*")
      .eq(
        "product_name",
        productName
      )
      .eq(
        "active",
        true
      )
      .order(
        "date",
        {
          ascending: false,
        }
      )
      .order(
        "id",
        {
          ascending: false,
        }
      )
      .limit(1);


    if (error) {
      throw error;
    }


    return data?.[0] || null;
  }


  // =====================================================
  // GET INVENTORY BY PRODUCT
  // =====================================================

  export async function getInventoryByProduct(
    productName
  ) {

    const {
      data,
      error,
    } = await supabase
      .from("inventory")
      .select("*")
      .eq(
        "product_name",
        productName
      )
      .eq(
        "active",
        true
      )
      .order(
        "company",
        {
          ascending: true,
        }
      )
      .order(
        "date",
        {
          ascending: true,
        }
      )
      .order(
        "id",
        {
          ascending: true,
        }
      );


    if (error) {
      throw error;
    }


    return data || [];
  }


  // =====================================================
  // GET FIFO INVENTORY PRICE BREAKDOWN
  // =====================================================

  export async function getFIFOInventoryCost(
    productName,
    company = "",
    specification = "",
    category = "",
    requiredQuantity = 0,
    lengthFt = ""
  ) {

    const quantityRequired =
      num(requiredQuantity);


    if (
      !productName ||
      quantityRequired <= 0
    ) {

      return {
        totalCost: 0,
        averagePrice: 0,
        breakdown: [],
        insufficientStock: false,
        remainingRequired: 0,
      };
    }


    // ===================================================
    // GET ALL ACTIVE PURCHASE ROWS
    // ===================================================

    const {
      data,
      error,
    } = await supabase
      .from("inventory")
      .select("*")
      .eq(
        "active",
        true
      )
      .order(
        "date",
        {
          ascending: true,
        }
      )
      .order(
        "id",
        {
          ascending: true,
        }
      );


    if (error) {
      throw error;
    }


    // ===================================================
    // FILTER EXACT PRODUCT
    // ===================================================

    const wantedProduct =
      normalize(productName);

    const wantedCompany =
      normalize(company);

    const wantedSpecification =
      normalize(specification);

    const wantedCategory =
      normalize(category);

      const wantedLengthFt =
    num(lengthFt);


    const rows =
      (data || []).filter(
        (row) => {

          if (
            normalize(row.product_name) !==
            wantedProduct
          ) {
            return false;
          }


          if (
            wantedCompany &&
            normalize(row.company) !==
            wantedCompany
          ) {
            return false;
          }


          if (
            wantedSpecification &&
            normalize(row.specification) !==
            wantedSpecification
          ) {
            return false;
          }


          if (
            wantedCategory &&
            normalize(row.category) !==
            wantedCategory
          ) {
            return false;
          }

          if (
    isCChannel(row) &&
    wantedLengthFt > 0 &&
    num(row.length_ft ?? row.length) !==
    wantedLengthFt
  ) {
    return false;
  }


          return true;
        }
      );


    // ===================================================
    // FIFO
    // ===================================================

    let remainingRequired =
      quantityRequired;

    let totalCost =
      0;

    const breakdown = [];


    for (
      const row of rows
    ) {

      if (
        remainingRequired <= 0
      ) {
        break;
      }
      // =================================================
      // PURCHASED / USED / AVAILABLE
      // =================================================
      //
      // C CHANNEL:
      //
      // purchased_quantity = PIECES
      // length_ft           = FEET PER PIECE
      // used_quantity       = FEET
      //
      // Example:
      //
      // 14 pieces ÃƒÆ’Ã¢â‚¬â€ 9 ft = 126 ft
      // Used = 20 ft
      // Available = 106 ft
      //
      // Normal products:
      // purchased_quantity and used_quantity
      // are already in the same unit.
      // =================================================

      const purchasedQuantity =
        num(
          row.purchased_quantity ??
          row.quantity
        );

      const usedQuantity =
        num(row.used_quantity);

      let purchased =
        purchasedQuantity;

      let used =
        usedQuantity;

      if (isCChannel(row)) {

        const channelLength =
          num(
            row.length_ft ??
            row.length
          );

        purchased =
          purchasedQuantity *
          channelLength;

        // used_quantity for C Channel
        // is already stored in FEET.
        used =
          usedQuantity;
      }

      const available =
        Math.max(
          purchased -
          used,
          0
        );


      if (
        available <= 0
      ) {
        continue;
      }


      const take =
        Math.min(
          available,
          remainingRequired
        );


      // =================================================
      // ACTUAL PURCHASE PRICE
      // =================================================

      const purchasePrice =
        num(row.price);


      // =================================================
      // FINAL STORED UNIT COST
      // =================================================

      let unitCost =
        num(row.unit_cost);


      


      // =================================================
      // COST FOR THIS FIFO PORTION
      // =================================================

      const cost =
        take *
        unitCost;


      totalCost +=
        cost;


      breakdown.push({

        inventory_id:
          row.id,

        batch_id:
          row.batch_id,

        quantity:
          take,

        available_quantity:
          available,

        purchase_price:
          purchasePrice,

        price:
          unitCost,

        unit_cost:
          unitCost,

        cost,

        date:
          row.date,

        supplier:
          row.supplier,

        product_name:
          row.product_name,

        company:
          row.company,

        specification:
          row.specification,

        category:
          row.category,
      });


      remainingRequired -=
        take;
    }


    return {

      totalCost,

      averagePrice:
        quantityRequired > 0
          ? totalCost /
            quantityRequired
          : 0,

      breakdown,

      insufficientStock:
        remainingRequired > 0,

      remainingRequired,
    };
  }


  // =====================================================
  // GET INVENTORY PRODUCTS
  // =====================================================
  //
  // Master Inventory remains the source for
  // stock/availability.
  //
  // Material Consumption pricing uses
  // getFIFOInventoryCost().
  //

  // =====================================================
  // GET INVENTORY PRODUCTS
  // =====================================================
  //
  // IMPORTANT:
  // Material Consumption FIFO must use the RAW inventory
  // rows, not Master Inventory.
  //
  // Each inventory row is a separate FIFO batch.
  // Therefore:
  //   Opening Stock  -> keeps opening unit_cost
  //   Purchase 1     -> keeps Purchase 1 unit_cost
  //   Purchase 2     -> keeps Purchase 2 unit_cost
  //
  // Master Inventory is still used separately for
  // current stock / availability.
  // =====================================================

  export async function getInventoryProducts() {
    const {
      data,
      error,
    } = await supabase
      .from("inventory")
      .select("*")
      .order("date", {
        ascending: true,
      })
      .order("id", {
        ascending: true,
      });

    if (error) {
      console.error(
        "GET INVENTORY PRODUCTS ERROR:",
        error
      );

      throw error;
    }

    return data || [];
  }
  // =====================================================
  // FINANCE EXPENSE ÃƒÂ¢Ã¢â‚¬Â Ã¢â‚¬â„¢ INVENTORY
  // =====================================================

  const FINANCE_INVENTORY_PRODUCTS = [
    "Panel",
    "Inverter",
    "Rafter",
    "C Channel 140x50x2 mm 9ft",
    "C Channel 140x50x2 mm 21ft",
    "Rafter 80*40*2 mm 21ft",
    "Purlin 41*41*2 mm 21ft",
    "Sloted Purlin 41*41*2 mm 21ft",
    "Purlin 13 ft",
    "Purlin 21 ft",
    "Leg 6ft",
    "Leg 8ft",
    "Leg 10ft",
    "Base Plate",
    "Fastener",
    "Nut Bolts",
    "Spring Bolt",
    "Spring",
    "ACDB",
    "DCDB",
    "DC Wire",
    "AC Wire",
    "LA Wire",
    "Armoured Wire",
    "End Clamp",
    "Mid Clamp",
    "Universal Clamp",
    "MC4 Connector",
    "PVC Pipe",
    "L Bend",
    "U Bend",
    "T Bend",
    "Catchup 25mm",
    "Catchup 12mm",
    "Earthing Kit",
    "Tie",
    "Chemical",
    "LA Copper Wire 2.5mm",
  ];

  export function isFinanceInventoryProduct(productName) {
    const normalized = normalize(productName);

    return FINANCE_INVENTORY_PRODUCTS.some(
      (product) => normalize(product) === normalized
    );
  }

  export function getFinanceInventoryProducts() {
    return [...FINANCE_INVENTORY_PRODUCTS];
  }

  // =====================================================
  // CREATE / UPDATE INVENTORY FROM FINANCE EXPENSE
  // =====================================================

  export async function syncFinanceExpenseInventory({
    billingId,
    date,
    productName,
    quantity,
    amount,
    company = "",
    specification = "",
    remarks = "",
  }) {
    if (!billingId) {
      throw new Error(
        "Finance inventory sync failed: billing ID is missing."
      );
    }

    const normalizedProduct = String(
      productName || ""
    ).trim();

    const qty = num(quantity);
    const totalAmount = num(amount);

    // ---------------------------------------------------
    // No inventory product selected
    // ---------------------------------------------------

    if (!isFinanceInventoryProduct(normalizedProduct)) {
      return null;
    }

    if (qty <= 0) {
      throw new Error(
        "Inventory quantity must be greater than zero."
      );
    }

    if (totalAmount < 0) {
      throw new Error(
        "Inventory amount cannot be negative."
      );
    }

    const normalizedCompany = String(
      company || ""
    ).trim();

    const normalizedSpecification = String(
      specification || ""
    ).trim();

    // ---------------------------------------------------
    // Find existing inventory row linked to this billing
    // ---------------------------------------------------

    const {
      data: existingRows,
      error: existingError,
    } = await supabase
      .from("inventory")
      .select("*")
      .eq("billing_id", String(billingId))
      .limit(1);

    if (existingError) {
      throw existingError;
    }

    const existingRow =
      existingRows?.[0] || null;

    // ---------------------------------------------------
    // Determine unit
    //
    // Prefer the unit from an existing linked row.
    // Otherwise use the latest matching inventory row.
    // Otherwise default to Nos.
    // ---------------------------------------------------

    let unit =
      existingRow?.unit || "";

    if (!unit) {
      const {
        data: latestRows,
        error: latestError,
      } = await supabase
        .from("inventory")
        .select("unit")
        .eq(
          "product_name",
          normalizedProduct
        )
        .eq(
          "company",
          normalizedCompany
        )
        .eq(
          "specification",
          normalizedSpecification
        )
        .eq("active", true)
        .order("date", {
          ascending: false,
        })
        .order("id", {
          ascending: false,
        })
        .limit(1);

      if (latestError) {
        throw latestError;
      }

      unit =
        latestRows?.[0]?.unit ||
        "Nos";
    }

    // ---------------------------------------------------
    // Finance expense amount becomes landed inventory cost
    //
    // We deliberately use GST = 0 and transportation = 0
    // because Finance Expense already stores the final
    // expense amount.
    // ---------------------------------------------------

    const unitCost =
      qty > 0
        ? totalAmount / qty
        : 0;

    // ---------------------------------------------------
    // UPDATE EXISTING LINKED INVENTORY
    // ---------------------------------------------------

    if (existingRow) {
      const usedQuantity = num(
        existingRow.used_quantity
      );

      const productChanged =
        normalize(existingRow.product_name) !==
        normalize(normalizedProduct);

      const companyChanged =
        normalize(existingRow.company) !==
        normalize(normalizedCompany);

      const specificationChanged =
        normalize(existingRow.specification) !==
        normalize(normalizedSpecification);

      // Never allow an already-consumed inventory row
      // to be moved to another product/variant.
      if (
        usedQuantity > 0 &&
        (
          productChanged ||
          companyChanged ||
          specificationChanged
        )
      ) {
        throw new Error(
          "This expense's inventory stock has already been consumed. Product, company or specification cannot be changed."
        );
      }

      if (qty < usedQuantity) {
        throw new Error(
          `Quantity cannot be less than already consumed quantity (${usedQuantity}).`
        );
      }

      const { data, error } =
        await supabase
          .from("inventory")
          .update({
            date,
            supplier:
              normalizedCompany ||
              "Finance Expense",
            product_name:
              normalizedProduct,
            company:
              normalizedCompany,
            specification:
  normalizedSpecification,


quantity: qty,
            purchased_quantity: qty,
            used_quantity: usedQuantity,
            unit,
            price: unitCost,
            total_weight: 0,
            gst: 0,
            transportation: 0,
            total_amount: totalAmount,
            unit_cost: unitCost,
            remarks:
              remarks ||
              `Finance Expense ${billingId}`,
            active: true,
            billing_id:
              String(billingId),
            purchase_type: "Product",
          })
          .eq("id", existingRow.id)
          .select()
          .single();

      if (error) {
        throw error;
      }

      return data;
    }

    // ---------------------------------------------------
    // CREATE NEW INVENTORY ROW
    // ---------------------------------------------------

    const batchId =
      `FIN-${String(billingId)}-${Date.now()}`;

    const inventoryRow = {
      date,

      supplier:
        normalizedCompany ||
        "Finance Expense",

      product_name:
        normalizedProduct,

      category: "",

      company:
        normalizedCompany,

      specification:
  normalizedSpecification,

quantity: qty,

      purchased_quantity: qty,

      used_quantity: 0,

      unit,

      price: unitCost,

      total_weight: 0,

      gst: 0,

      transportation: 0,

      total_amount: totalAmount,

      unit_cost: unitCost,

      remarks:
        remarks ||
        `Finance Expense ${billingId}`,

      active: true,

      is_default: false,

      batch_id: batchId,

      purchase_type: "Product",

      billing_id:
        String(billingId),
    };

    const {
      data,
      error,
    } = await supabase
      .from("inventory")
      .insert([inventoryRow])
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data;
  }

  // =====================================================
  // DELETE INVENTORY CREATED FROM FINANCE EXPENSE
  // =====================================================

  export async function deleteFinanceExpenseInventory(
    billingId
  ) {
    if (!billingId) {
      return;
    }

    const {
      data: rows,
      error: findError,
    } = await supabase
      .from("inventory")
      .select("id, used_quantity")
      .eq(
        "billing_id",
        String(billingId)
      );

    if (findError) {
      throw findError;
    }

    if (!rows || rows.length === 0) {
      return;
    }

    const consumedRow =
      rows.find(
        (row) =>
          num(row.used_quantity) > 0
      );

    if (consumedRow) {
      throw new Error(
        "This Finance Expense cannot be deleted because its inventory stock has already been consumed."
      );
    }

    const {
      error: deleteError,
    } = await supabase
      .from("inventory")
      .delete()
      .eq(
        "billing_id",
        String(billingId)
      );

    if (deleteError) {
      throw deleteError;
    }
  }
