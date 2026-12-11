import { supabase } from "./supabase";

// =====================================================
// GET ALL ACTIVE REGISTERED PRODUCT SERIAL NUMBERS
// =====================================================


export async function getAllProductSerials() {
  const { data: inventoryRows, error: inventoryError } = await supabase
    .from("inventory")
    .select("*")
    .in("product_name", ["Panel", "Inverter"]);

  if (inventoryError) throw inventoryError;
  if (!inventoryRows?.length) return [];

  const inventoryMap = new Map(
    inventoryRows.map((row) => [row.id, row])
  );

  const inventoryIds = inventoryRows.map((row) => row.id);

  const { data: serials, error: serialError } = await supabase
    .from("product_serial_numbers")
    .select(`
      id,
      inventory_id,
      serial_number,
      serial_number_normalized,
      status,
      created_at,
      updated_at,
      deleted_at
    `)
    .in("inventory_id", inventoryIds)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (serialError) throw serialError;

  const serialIds = (serials || []).map((serial) => serial.id);

  let assignmentMap = new Map();

  if (serialIds.length > 0) {
    const { data: assignments, error: assignmentError } =
      await supabase
        .from("product_serial_assignments")
        .select("serial_id, customer_id")
        .in("serial_id", serialIds);

    if (assignmentError) throw assignmentError;

    const customerIds = [
      ...new Set(
        (assignments || []).map((item) => item.customer_id)
      ),
    ];

    let customerMap = new Map();

    if (customerIds.length > 0) {
      const { data: customers, error: customerError } =
        await supabase
          .from("customers")
          .select("id, customer_name")
          .in("id", customerIds);

      if (customerError) throw customerError;

      customerMap = new Map(
        (customers || []).map((customer) => [
          customer.id,
          customer.customer_name,
        ])
      );
    }

    assignmentMap = new Map(
      (assignments || []).map((assignment) => [
        assignment.serial_id,
        {
          customerId: assignment.customer_id,
          assignedCustomer:
            customerMap.get(assignment.customer_id) || "",
        },
      ])
    );
  }

  return (serials || []).map((serial) => ({
    ...serial,
    inventory: inventoryMap.get(serial.inventory_id) || null,
    ...(assignmentMap.get(serial.id) || {
      customerId: null,
      assignedCustomer: "",
    }),
  }));
}


export async function getAvailableProductSerials(
  inventoryId,
  usedInventoryId = null
) {
  if (!inventoryId) {
    throw new Error("Product inventory selection is required.");
  }

  const { data, error } = await supabase.rpc(
    "get_available_product_serials",
    {
      p_inventory_id: inventoryId,
      p_used_inventory_id: usedInventoryId || null,
    }
  );

  if (error) throw error;

  return data || [];
}


// =====================================================
// EDIT A REGISTERED SERIAL NUMBER
// =====================================================

export async function updateProductSerial(serialId, newSerialNumber) {
  if (!serialId) {
    throw new Error("Serial record ID is required.");
  }

  const serialNumber = String(newSerialNumber ?? "").trim();
  const normalized = serialNumber.toUpperCase();

  if (!normalized) {
    throw new Error("Serial number cannot be empty.");
  }

  // Load the current record.
  const { data: current, error: currentError } = await supabase
    .from("product_serial_numbers")
    .select("id, serial_number, status, deleted_at")
    .eq("id", serialId)
    .is("deleted_at", null)
    .single();

  if (currentError) throw currentError;
  if (!current) throw new Error("Serial number was not found or is deleted.");

  // Check all active serials to support older records whose normalized
  // value may not have been populated.
  const { data: activeSerials, error: lookupError } = await supabase
    .from("product_serial_numbers")
    .select("id, serial_number, serial_number_normalized")
    .is("deleted_at", null)
    .neq("id", serialId);

  if (lookupError) throw lookupError;

  const duplicate = (activeSerials || []).find((item) => {
    const existingNormalized = String(
      item.serial_number_normalized || item.serial_number || ""
    ).trim().toUpperCase();

    return existingNormalized === normalized;
  });

  if (duplicate) {
    throw new Error(
      `Serial number "${serialNumber}" is already registered.`
    );
  }

  const oldSerialNumber = current.serial_number;

  if (oldSerialNumber === serialNumber) {
    return current;
  }

  const { data: updated, error: updateError } = await supabase
    .from("product_serial_numbers")
    .update({
      serial_number: serialNumber,
      updated_at: new Date().toISOString(),
    })
    .eq("id", serialId)
    .select()
    .single();

  if (updateError) throw updateError;

  const { error: historyError } = await supabase
    .from("product_serial_history")
    .insert({
      serial_id: serialId,
      event_type: "updated",
      old_status: current.status,
      new_status: current.status,
      notes: `Serial number changed from "${oldSerialNumber}" to "${serialNumber}".`,
    });

  if (historyError) {
    throw new Error(
      `Serial number was updated, but its history could not be saved: ${historyError.message}`
    );
  }

  return updated;
}

// =====================================================
// SOFT DELETE A REGISTERED SERIAL NUMBER
// =====================================================

export async function softDeleteProductSerial(serialId) {
  if (!serialId) {
    throw new Error("Serial record ID is required.");
  }

  const { data: current, error: currentError } = await supabase
    .from("product_serial_numbers")
    .select("id, serial_number, status, deleted_at")
    .eq("id", serialId)
    .is("deleted_at", null)
    .single();

  if (currentError) throw currentError;
  if (!current) throw new Error("Serial number was not found or is already deleted.");

  if (current.status === "assigned") {
    throw new Error(
      "This serial number is assigned to a customer. Release it from Material Consumption before deleting it."
    );
  }

  const deletedAt = new Date().toISOString();

  const { error: deleteError } = await supabase
    .from("product_serial_numbers")
    .update({
      deleted_at: deletedAt,
      updated_at: deletedAt,
    })
    .eq("id", serialId);

  if (deleteError) throw deleteError;

  const { error: historyError } = await supabase
    .from("product_serial_history")
    .insert({
      serial_id: serialId,
      event_type: "deleted",
      old_status: current.status,
      new_status: "deleted",
      notes: `Serial number "${current.serial_number}" was deleted from active serial management.`,
    });

  if (historyError) {
    throw new Error(
      `Serial was marked deleted, but its history could not be saved: ${historyError.message}`
    );
  }

  return true;
}

// =====================================================
// GET HISTORY FOR ONE SERIAL NUMBER
// =====================================================

export async function getProductSerialHistory(serialId) {
  if (!serialId) {
    throw new Error("Serial record ID is required.");
  }

  const { data, error } = await supabase
    .from("product_serial_history")
    .select(`
      id,
      serial_id,
      event_type,
      old_status,
      new_status,
      notes,
      created_at
    `)
    .eq("serial_id", serialId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  return data || [];
}
