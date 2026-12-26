import { supabase } from "./supabase";

/* =========================================================
   GET NEXT INVOICE NUMBER
   Format: INV-001
   Sequence resets every financial year (April to March)
========================================================= */

export async function getNextNewInvoiceNumber(invoiceDate = new Date()) {
  const dateText =
    invoiceDate instanceof Date
      ? `${invoiceDate.getFullYear()}-${String(invoiceDate.getMonth() + 1).padStart(2, "0")}-${String(invoiceDate.getDate()).padStart(2, "0")}`
      : String(invoiceDate).split("T")[0];

  const [year, month] = dateText.split("-").map(Number);

  if (!year || !month || month < 1 || month > 12) {
    throw new Error("Invalid invoice date.");
  }

  const financialYearStart = month >= 4 ? year : year - 1;

  const { data, error } = await supabase
    .from("new_invoices")
    .select("invoice_number, invoice_date");

  if (error) throw error;

  let highestNumber = 0;

  (data || []).forEach((invoice) => {
    const savedDate = String(invoice.invoice_date || "").split("T")[0];
    const [savedYear, savedMonth] = savedDate.split("-").map(Number);

    if (!savedYear || !savedMonth) return;

    const savedFinancialYearStart =
      savedMonth >= 4 ? savedYear : savedYear - 1;

    if (savedFinancialYearStart !== financialYearStart) return;

    const match = String(invoice.invoice_number || "")
      .trim()
      .match(/^INV-(\d+)$/i);

    if (!match) return;

    const number = Number(match[1]);

    if (Number.isFinite(number) && number > highestNumber) {
      highestNumber = number;
    }
  });

  return `INV-${String(highestNumber + 1).padStart(3, "0")}`;
}


/* =========================================================
   GET CUSTOMERS
========================================================= */

export async function getNewInvoiceCustomers() {

  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .order("created_at", {
      ascending: true,
    });

  if (error) throw error;

  return data || [];
}


/* =========================================================
   GET NEW INVOICES
   Only reads NEW invoice table
========================================================= */

export async function getNewInvoices() {

  const { data, error } = await supabase
    .from("new_invoices")
    .select("*")
    .order("invoice_date", {
      ascending: false,
    });

  if (error) throw error;

  return data || [];
}


/* =========================================================
   SAVE NEW INVOICE
========================================================= */

export async function saveNewInvoice(invoice) {

  const payload = {
    ...invoice,
    table_total: invoice.total,
  };

  const { data, error } = await supabase
    .from("new_invoices")
    .insert([payload])
    .select()
    .single();

  if (error) throw error;

  return data;
}


/* =========================================================
   GET NEW INVOICE BY ID
========================================================= */

export async function getNewInvoiceById(id) {

  const { data, error } = await supabase
    .from("new_invoices")
    .select("*")
    .eq("id", id)
    .single();

  if (error) throw error;

  return data;
}


/* =========================================================
   UPDATE NEW INVOICE
========================================================= */

export async function updateNewInvoice(id, invoice) {

  const payload = {
    ...invoice,
    table_total: invoice.total,
  };

  const { data, error } = await supabase
    .from("new_invoices")
    .update(payload)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;

  return data;
}
/* =========================================================
   DELETE NEW INVOICE
========================================================= */

export async function deleteNewInvoice(id) {

  const { error } = await supabase
    .from("new_invoices")
    .delete()
    .eq("id", id);

  if (error) throw error;
}
