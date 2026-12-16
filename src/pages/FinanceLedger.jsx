import { useCallback } from "react";
import { supabase } from "../services/supabase";
import KpiCard from "../components/ui/KpiCard";
import { useEffect, useState } from "react";

import {
  getBilling,
  addBilling,
  deleteBilling,
  updateBilling,
} from "../services/billingService";

import {
  syncExpenseInvestment,
  deleteExpenseInvestment,
  syncInvestorPayment,
  getPartners,
} from "../services/investmentService";

import { getAllPayments } from "../services/paymentsService.js";

import {
  syncFinanceExpenseInventory,
  deleteFinanceExpenseInventory,
  getFinanceInventoryProducts,
} from "../services/inventoryService";

// ============================================================
// INVESTOR NAMES
// Dealer payments made by these people belong under Investment
// ============================================================

const INVESTOR_NAMES = [
  "prashun dixit",
  "shubhendu dixit",
  "vipin saxena",
];

const EXPENSE_INVESTOR_NAMES = [
  "prashun dixit",
  "shubhendu dixit",
  "vipin saxena",
];

const VENDOR_PAYMENT_TYPE = "Vendor Payment";
const INVESTOR_PAYMENT_TYPE = "Payment to Investor";

// ============================================================
// HELPERS
// ============================================================

function money(value) {
  const amount = Number(value || 0);

  return `₹ ${Math.round(amount).toLocaleString("en-IN")}`;
}

function normalizeName(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function isInvestor(name) {
  return INVESTOR_NAMES.includes(
    normalizeName(name)
  );
}

// ============================================================
// PLANT SIZE FORMATTER
// 3       -> 3 KW
// 3KW     -> 3 KW
// 3 kw    -> 3 KW
// 3.5     -> 3.5 KW
// ============================================================

function formatPlantSize(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "-";
  }

  const text = String(value).trim();

  if (!text) {
    return "-";
  }

  const cleaned = text
    .replace(/\s+/g, "")
    .replace(/kw$/i, "");

  return `${cleaned} KW`;
}

// ============================================================
// COMPONENT
// ============================================================

export default function FinanceLedger() {
  // ==========================================================
  // STATE
  // ==========================================================

  const [billing, setBilling] = useState([]);

  const [investors, setInvestors] = useState([]);

  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");

  const [showForm, setShowForm] = useState(false);

  const [editId, setEditId] = useState(null);

const [selectedBlock, setSelectedBlock] = useState(null);

const [plantExpenses, setPlantExpenses] = useState([]);

// ==========================================================
// VIEW DETAILS
// ==========================================================

const [viewTransaction, setViewTransaction] = useState(null);

const [viewPlantExpense, setViewPlantExpense] = useState(null);

const [selectedTransactionIds, setSelectedTransactionIds] = useState([]);

const FINANCE_INVENTORY_PRODUCTS =
  getFinanceInventoryProducts();

  const [form, setForm] = useState({
  date: "",
  type: "Expense",
  company: "",
  paid_by: "Shiv Shakti Solar",
  investor_name: "",
  payment_mode: "Cash",
  amount: "",
  remarks: "",
  product_name: "",
  quantity: "",
  inventory_company: "",
  inventory_specification: "",
});

  // ==========================================================
  // LOAD PLANT EXPENSES
  //
  // Customer/project information:
  // projects + customers
  //
  // Expense:
  // used_inventory.total_plant_cost
  // ==========================================================

  async function loadPlantExpenses() {
    try {
      // ======================================================
      // PROJECTS + CUSTOMER DETAILS
      // ======================================================

      const {
        data: projects,
        error: projectError,
      } = await supabase
        .from("projects")
        .select(`
          id,
          project_no,
          customer_id,
          total_amount,
          project_size,
          project_date,
          customers (
            id,
            customer_name,
            location,
            plant_size,
            payment_type
          )
        `);

      if (projectError) {
        throw projectError;
      }

      // ======================================================
      // MATERIAL CONSUMPTION
      // ======================================================

      const {
        data: consumption,
        error: consumptionError,
      } = await supabase
        .from("used_inventory")
        .select(`
          id,
          customer_id,
          project_no,
          plant_size,
          location,
          total_plant_cost
        `);

      if (consumptionError) {
        throw consumptionError;
      }

      // ======================================================
      // PROJECT LOOKUPS
      // ======================================================

      const projectMap = new Map();

      (projects || []).forEach((project) => {
        const projectNo = String(
          project.project_no || ""
        )
          .trim()
          .toLowerCase();

        if (projectNo) {
          projectMap.set(projectNo, project);
        }

        if (project.id) {
          projectMap.set(
            `id-${project.id}`,
            project
          );
        }
      });

      // ======================================================
      // BUILD PROJECT-WISE EXPENSE
      // ======================================================

      const expenseMap = new Map();

      (consumption || []).forEach((item) => {
        const projectNo = String(
          item.project_no || ""
        ).trim();

        const project =
          projectMap.get(
            projectNo.toLowerCase()
          ) ||
          (item.customer_id
            ? projectMap.get(
                `id-${item.customer_id}`
              )
            : null);

        const customer =
          project?.customers || null;

        const key =
          project?.id ||
          `${item.customer_id || ""}-${projectNo}`;

        if (!expenseMap.has(key)) {
          expenseMap.set(key, {
            project_id:
              project?.id || null,

            project_no:
              project?.project_no ||
              item.project_no ||
              "-",

            customer_name:
              customer?.customer_name ||
              "-",

            plant_size:
              customer?.plant_size ||
              project?.project_size ||
              item.plant_size ||
              "-",

            location:
              customer?.location ||
              item.location ||
              "-",

            payment_type:
              customer?.payment_type ||
              "-",

            total_cost:
              Number(
                project?.total_amount || 0
              ),

            total_expense: 0,
          });
        }

        const row =
          expenseMap.get(key);

        row.total_expense += Number(
          item.total_plant_cost || 0
        );
      });

      // ======================================================
      // SORT STRICTLY BY PROJECT NUMBER
      //
      // PRJ-2026-0001
      // PRJ-2026-0002
      // PRJ-2026-0003
      // ...
      //
      // DO NOT SORT BY PROJECT DATE.
      // ======================================================

      const rows =
        Array.from(
          expenseMap.values()
        ).sort((a, b) => {
          const projectA =
            String(
              a.project_no || ""
            ).trim();

          const projectB =
            String(
              b.project_no || ""
            ).trim();

          // Extract final numeric part.

          const matchA =
            projectA.match(/(\d+)$/);

          const matchB =
            projectB.match(/(\d+)$/);

          const numberA = matchA
            ? Number(matchA[1])
            : Number.MAX_SAFE_INTEGER;

          const numberB = matchB
            ? Number(matchB[1])
            : Number.MAX_SAFE_INTEGER;

          // Primary sort:
          // project sequence number

          if (numberA !== numberB) {
            return numberA - numberB;
          }

          // Secondary sort:
          // complete project number

          return projectA.localeCompare(
            projectB,
            undefined,
            {
              numeric: true,
              sensitivity: "base",
            }
          );
        });

      setPlantExpenses(rows);
    } catch (error) {
      console.error(
        "PLANT EXPENSE LOAD ERROR:",
        error
      );

      setPlantExpenses([]);
    }
  }

  // ==========================================================
  // LOAD BILLING + CUSTOMER PAYMENTS
  // ==========================================================

  useEffect(() => {
  loadBilling();
  loadPlantExpenses();

  getPartners()
    .then((data) => {
      setInvestors(
        (data || []).filter(
          (partner) =>
            partner.partner_name?.trim().toLowerCase() !==
            "saurabh nigam"
        )
      );
    })
    .catch((error) => {
      console.error("INVESTOR LOAD ERROR:", error);
    });
}, []);

  async function loadBilling() {
    try {
      setLoading(true);

      // ------------------------------------------------------
      // FINANCE LEDGER ENTRIES
      // ------------------------------------------------------

      const billingData =
        await getBilling();

      // ------------------------------------------------------
      // CUSTOMER PAYMENTS
      // ------------------------------------------------------

      const customerPayments =
        await getAllPayments();

      // ------------------------------------------------------
      // CONVERT CUSTOMER PAYMENTS
      // ------------------------------------------------------

      const customerPaymentRows =
        (customerPayments || [])
          .filter(
            (payment) =>
              payment?.source_type !==
              "Investment"
          )
          .map((payment) => {
            const customerName =
              payment?.projects
                ?.customers
                ?.customer_name ||
              "Customer";

            const projectNo =
              payment?.projects
                ?.project_no ||
              "";

            return {
              id:
                `customer-payment-${payment.id}`,

              source_id:
                payment.id,

              source_type:
                "Customer Payment",

              date:
                payment.payment_date ||
                payment.projects?.project_date ||
                "",

              type:
                "Income",

              // Customer payment always shows
              // Solar Payment.
              company:
                "Solar Payment",

              paid_by:
                customerName,

              payment_mode:
                payment.payment_mode ||
                payment.payment_type ||
                "Cash",

              amount:
                Number(
                  payment.amount || 0
                ),

              payment_type:
                "Credit",

              // Only project number.
              remarks:
                projectNo,

              project_id:
                payment.project_id ||
                payment.projects?.id ||
                null,

              customer_name:
                customerName,

              project_no:
                projectNo,
            };
          });

      // ------------------------------------------------------
      // MERGE
      // ------------------------------------------------------

      const mergedData = [
        ...(billingData || []),
        ...customerPaymentRows,
      ];

      // ------------------------------------------------------
      // SORT OLDEST -> NEWEST
      // ------------------------------------------------------

      mergedData.sort((a, b) => {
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

        return (
          Number(a.id || 0) -
          Number(b.id || 0)
        );
      });

      // ------------------------------------------------------
      // RUNNING BALANCE
      // ------------------------------------------------------

      let balance = 0;

      const transactionsWithBalance =
        mergedData.map((item) => {
          const amount =
            Number(
              item.amount || 0
            );

          if (item.type === "Income") {
            balance += amount;
          } else {
            balance -= amount;
          }

          return {
            ...item,
            runningBalance: balance,
          };
        });

      // Newest first.
      transactionsWithBalance.reverse();

      setBilling(
        transactionsWithBalance
      );
    } catch (error) {
      console.error(
        "FINANCE LEDGER LOAD ERROR:",
        error
      );
    } finally {
      setLoading(false);
    }
  }

  // ==========================================================
  // CLASSIFICATION
  // ==========================================================

  // ----------------------------------------------------------
  // CUSTOMER PAYMENTS
  // ----------------------------------------------------------

  const customerPaymentTransactions = billing.filter(
  (item) =>
    normalizeName(item.source_type) === "customer payment"
);

  // ----------------------------------------------------------
  // EXPENSE
  //
  // Normal expenses only.
  //
  // Expense paid by:
  // Shiv Shakti Solar -> Expense
  //
  // Expense paid by:
  // Prashun Dixit
  // Shaubhendu Dixit
  // Vipin Saxena
  //
  // -> Investment
  //
  // Therefore investor-paid Expense transactions are
  // intentionally excluded from this section.
  // ----------------------------------------------------------


const expenseTransactions = billing.filter((item) => {
  const type = normalizeName(item.type);
  const sourceType = normalizeName(item.source_type);
  const paidBy = normalizeName(item.paid_by);
  const remarks = normalizeName(item.remarks);
  const company = normalizeName(item.company);

  // Customer payments must not appear as expenses.
  if (sourceType === "customer payment") {
    return false;
  }

  // Exclude Dealer Payments from Expense, regardless of
  // which field identifies the transaction.
  const isDealerPayment =
    type === "dealer payment" ||
    sourceType === "dealer payment" ||
    company === "dealer payment" ||
    remarks.includes("dealer payment");

  // Exclude Vendor Payments from Expense.
  const isVendorPayment =
    type === "vendor payment" ||
    sourceType === "vendor payment" ||
    company === "vendor payment" ||
    remarks.includes("vendor payment");

  if (isDealerPayment || isVendorPayment) {
    return false;
  }

  const investorPaid = isInvestor(paidBy);

  // Investor-paid Miscellaneous transactions remain in Expense.
  const isInvestorMiscellaneous =
    investorPaid &&
    (
      type === "miscellaneous" ||
      sourceType === "miscellaneous" ||
      company === "miscellaneous" ||
      remarks.includes("miscellaneous")
    );

  // Investment-linked Expense / Expense Investment transactions.
  const isExpenseInvestment =
    sourceType === "investment" &&
    (
      type === "expense" ||
      type === "expense investment"
    );

  // Investor-paid normal expenses.
  const isInvestorExpense =
    investorPaid &&
    type === "expense";

  if (
    isInvestorMiscellaneous ||
    isExpenseInvestment ||
    isInvestorExpense
  ) {
    return true;
  }

  // Normal business expenses.
 return (
  type === "expense" ||
  type === "miscellaneous" ||
  type === "installation charges" ||
  type === "je charge" ||
  type === "agreement charges"
);
});


  const totalNormalExpense =
    expenseTransactions.reduce(
      (sum, item) =>
        sum +
        Number(item.amount || 0),
      0
    );

  

    // ==========================================================
// DEALER PAYMENTS
// Investor-paid dealer payments also appear here.
// They can also appear under Investments.
// ==========================================================


const dealerPaymentTransactions = billing.filter((item) => {
  const sourceType = normalizeName(item.source_type);

  if (sourceType === "customer payment") {
    return false;
  }

  const type = normalizeName(item.type);
  const remarks = normalizeName(item.remarks);
  const company = normalizeName(item.company);

  const isDealerPayment =
    type === "dealer payment" ||
    sourceType === "dealer payment" ||
    company === "dealer payment" ||
    remarks.includes("dealer payment");

  return isDealerPayment;
});



// ==========================================================
// VENDOR PAYMENTS
// All vendor payments belong to this category only.
// ==========================================================

const vendorPaymentTransactions = billing.filter((item) => {
  if (normalizeName(item.source_type) === "customer payment") {
    return false;
  }

  const type = normalizeName(item.type);
  const sourceType = normalizeName(item.source_type);
  const remarks = normalizeName(item.remarks);

  return (
    type === "vendor payment" ||
    sourceType === "vendor payment" ||
    remarks.includes("vendor payment")
  );
});


// ==========================================================
// INVESTMENTS
// Exclude Vendor Payments so they are not double-counted
// in the Investments category.
// ==========================================================


const investmentTransactions = billing.filter((item) => {
  if (
    normalizeName(item.source_type) === "customer payment"
  ) {
    return false;
  }

  const sourceType = normalizeName(item.source_type);
  const type = normalizeName(item.type);
  const remarks = normalizeName(item.remarks);
  const paidBy = normalizeName(item.paid_by);
  const company = normalizeName(item.company);

  const isDealerPayment =
    type === "dealer payment" ||
    sourceType === "dealer payment" ||
    remarks.includes("dealer payment");

  const isVendorPayment =
    type === "vendor payment" ||
    sourceType === "vendor payment" ||
    remarks.includes("vendor payment");

  // Dealer Payments and Vendor Payments paid by an investor.
  if (isDealerPayment || isVendorPayment) {
    return isInvestor(paidBy);
  }

  // Direct investment-linked transactions, including Payment to Investor.
  if (sourceType === "investment") {
    return true;
  }

  // Investor-paid Miscellaneous transactions.
  const isMiscellaneous =
    type === "miscellaneous" ||
    sourceType === "miscellaneous" ||
    company === "miscellaneous" ||
    remarks.includes("miscellaneous");

  if (isMiscellaneous && isInvestor(paidBy)) {
    return true;
  }

  // Investor-paid expenses, including Expense Investment.
  if (
    type === "expense" &&
    EXPENSE_INVESTOR_NAMES.includes(paidBy)
  ) {
    return true;
  }

  return false;
});

 
  // ==========================================================
  // KPI TOTALS
  // ==========================================================

  const totalCustomerPayment =
    customerPaymentTransactions.reduce(
      (sum, item) =>
        sum +
        Number(
          item.amount || 0
        ),
      0
    );

  const totalDealerPayment =
    dealerPaymentTransactions.reduce(
      (sum, item) =>
        sum +
        Number(
          item.amount || 0
        ),
      0
    );

    const totalVendorPayment =
  vendorPaymentTransactions.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  );

  const totalInvestment =
  investmentTransactions.reduce((sum, item) => {
    const amount = Number(item.amount || 0);

    const isPaymentToInvestor =
      normalizeName(item.remarks).startsWith("payment to investor") ||
      normalizeName(item.company) === "payment to investor";

    return sum + (isPaymentToInvestor ? -amount : amount);
  }, 0);

  // ==========================================================
  // TOTAL PLANT EXPENSE
  //
  // IMPORTANT:
  // This comes from Material Consumption:
  // used_inventory.total_plant_cost
  //
  // NOT from billing.
  // ==========================================================

  const totalPlantExpense =
    plantExpenses.reduce(
      (sum, item) =>
        sum +
        Number(
          item.total_expense || 0
        ),
      0
    );

  // ==========================================================
  // TOTAL INCOME / EXPENSE
  //
  // These are Finance Ledger transactions only.
  // ==========================================================

  const totalIncome =
  totalCustomerPayment + totalInvestment;

const totalExpense =
  totalNormalExpense +
  totalDealerPayment +
  totalVendorPayment;

const netBalance =
  totalIncome - totalExpense;

  // ==========================================================
  // CASH BALANCE
  // ==========================================================

  const cashBalance =
    billing.reduce(
      (sum, item) => {
        const amount =
          Number(
            item.amount || 0
          );

        const mode =
          normalizeName(
            item.payment_mode
          );

        if (mode !== "cash") {
          return sum;
        }

        if (item.type === "Income") {
          return sum + amount;
        }

        return sum - amount;
      },
      0
    );

  // ==========================================================
  // BANK / UPI / CHEQUE
  // ==========================================================

  const bankBalance =
    billing.reduce(
      (sum, item) => {
        const amount =
          Number(
            item.amount || 0
          );

        const mode =
          normalizeName(
            item.payment_mode
          );

        const isBank =
          mode === "bank" ||
          mode === "upi" ||
          mode === "cheque";

        if (!isBank) {
          return sum;
        }

        if (item.type === "Income") {
          return sum + amount;
        }

        return sum - amount;
      },
      0
    );

  // ==========================================================
  // CASH IN HAND
  //
  // User requested:
  //
  // Physical Cash + Bank/UPI Balance
  // ==========================================================

  const cashInHand =
    cashBalance + bankBalance;

  // ==========================================================
  // SEARCH
  // ==========================================================

  const searchText =
    search
      .toLowerCase()
      .trim();

  function filterTransactions(data) {
    if (!searchText) {
      return data;
    }

    return data.filter((item) => {
      return (
        item.company
          ?.toLowerCase()
          .includes(searchText) ||

        item.paid_by
          ?.toLowerCase()
          .includes(searchText) ||

        item.customer_name
          ?.toLowerCase()
          .includes(searchText) ||

        item.remarks
          ?.toLowerCase()
          .includes(searchText) ||

        item.project_no
          ?.toLowerCase()
          .includes(searchText)
      );
    });
  }

  // ==========================================================
  // SELECTED BLOCK TRANSACTIONS
  // ==========================================================

  let selectedTransactions = [];

  if (
    selectedBlock ===
    "customer"
  ) {
    selectedTransactions =
      filterTransactions(
        customerPaymentTransactions
      );
  }

  if (
    selectedBlock ===
    "dealer"
  ) {
    selectedTransactions =
      filterTransactions(
        dealerPaymentTransactions
      );
  }

    if (
    selectedBlock ===
    "vendor"
  ) {
    selectedTransactions =
      filterTransactions(
        vendorPaymentTransactions
      );
  }

  if (
    selectedBlock ===
    "investment"
  ) {
    selectedTransactions =
      filterTransactions(
        investmentTransactions
      );
  }

  if (
    selectedBlock ===
    "expense"
  ) {
    selectedTransactions =
      filterTransactions(
        expenseTransactions
      );
  }

  // ==========================================================
  // FORM RESET
  // ==========================================================

  function resetForm() {
  setForm({
    date: "",
    type: "Expense",
    company: "",
    paid_by: "Shiv Shakti Solar",
    investor_name: "",
    payment_mode: "Cash",
    amount: "",
    remarks: "",
    product_name: "",
    quantity: "",
    inventory_company: "",
    inventory_specification: "",
  });

  setEditId(null);
}
    

  // ==========================================================
  // EDIT TRANSACTION
  // ==========================================================

  function startEdit(item) {
  const isInvestorPayment =
    normalizeName(item.type) === "expense" &&
    normalizeName(item.source_type) === "investment" &&
    (
      normalizeName(item.remarks).startsWith("payment to investor") ||
      normalizeName(item.company) === "payment to investor"
    );
  setForm({
    date: item.date
      ? String(item.date).substring(
          0,
          10
        )
      : "",

    type: isInvestorPayment ? "Payment to Investor" : (item.type || "Expense"),

    company:
      item.company || "",

    paid_by:
      item.paid_by ||
      "Shiv Shakti Solar",

    investor_name: isInvestorPayment ? (item.paid_by || "") : "",

    payment_mode:
      item.payment_mode ||
      "Cash",

    amount:
      item.amount || "",

    remarks:
      item.remarks || "",

    product_name:
      item.product_name || "",

    quantity:
      item.quantity || "",

    inventory_company:
      item.inventory_company || "",

    inventory_specification:
      item.inventory_specification || "",
  });

  setEditId(item.id);

  setShowForm(true);
}

  // ==========================================================
// VIEW TRANSACTION
// ==========================================================

function openTransactionView(item) {
  setViewTransaction(item);
}

  // ==========================================================
  // SAVE TRANSACTION
  // ==========================================================

  async function saveTransaction() {
  if (!form.date) {
    alert(
      "Please select a transaction date."
    );
    return;
  }

  if (!form.amount) {
    alert(
      "Please enter amount."
    );
    return;
  }

 const normalizedType =
  String(form.type || "")
    .trim()
    .toLowerCase();

const isExpense =
  normalizedType === "expense";

  const isInvestorPayment =
  normalizedType === "payment to investor";

if (isInvestorPayment && !form.investor_name) {
  alert("Please select an investor.");
  return;
}

const isInventoryTransaction =
  normalizedType ===
  "inventory transaction";

const hasInventoryProduct =
  isInventoryTransaction &&
  String(form.product_name || "").trim();

  if (
    hasInventoryProduct &&
    Number(form.quantity || 0) <= 0
  ) {
    alert(
      "Please enter inventory quantity."
    );
    return;
  }

  try {
    const billingData = {
      date: form.date,

      type: isInvestorPayment ? "Expense" : form.type,

company: isInvestorPayment ? "Investment" : form.company,

paid_by: isInvestorPayment
  ? form.investor_name
  : form.paid_by,

source_type: isInvestorPayment ? "Investment" : null,

      payment_mode:
        form.payment_mode,

      amount:
        Number(form.amount),

      remarks: isInvestorPayment
  ? `Payment to Investor${
      form.remarks.trim()
        ? ` - ${form.remarks.trim()}`
        : ""
    }`
  : form.remarks,

     product_name:
  isInventoryTransaction
    ? form.product_name || null
    : null,

quantity:
  isInventoryTransaction &&
  form.quantity !== ""
    ? Number(form.quantity)
    : null,

inventory_company:
  isInventoryTransaction
    ? form.inventory_company || null
    : null,

inventory_specification:
  isInventoryTransaction
    ? form.inventory_specification || null
    : null,
    };

    let savedBilling;

    if (editId) {
      savedBilling =
        await updateBilling(
          editId,
          billingData
        );
    } else {
      savedBilling =
        await addBilling(
          billingData
        );
    }

    // ======================================================
// INVESTOR PAYMENT / EXPENSE → INVESTMENT SYNC
// ======================================================

if (isInvestorPayment) {
  await syncInvestorPayment({
    ...billingData,
    id: savedBilling.id,
  });
} else if (isExpense) {
  await syncExpenseInvestment({
    ...billingData,
    id: savedBilling.id,
  });
}

    // ======================================================
    // EXPENSE → INVENTORY SYNC
    // ======================================================

    if (
  isInventoryTransaction &&
  isFinanceInventoryProduct(
    form.product_name
  )
) {
      await syncFinanceExpenseInventory({
        billingId:
          savedBilling.id,

        date:
          form.date,

        productName:
          form.product_name,

        quantity:
          Number(form.quantity),

        amount:
          Number(form.amount),

        company:
          form.inventory_company,

        specification:
          form.inventory_specification,

        remarks:
          form.remarks,
      });
    } else if (
  editId &&
  !isInventoryTransaction
) {
      // If an existing Expense is changed
      // to another transaction type, remove
      // its previously-created inventory row.
      await deleteFinanceExpenseInventory(
        savedBilling.id
      );
    }

    setShowForm(false);

    resetForm();

    await loadBilling();
  } catch (error) {
    console.error(
      "SAVE TRANSACTION ERROR:",
      error
    );

    alert(
      error?.message ||
      "Unable to save transaction."
    );
  }
}

  // ==========================================================
  // DELETE
  // ==========================================================

  async function handleDelete(item) {
  if (
    !window.confirm(
      "Are you sure you want to delete this expense?"
    )
  ) {
    return;
  }

  try {
    // ======================================================
    // REMOVE FINANCE-LINKED INVENTORY
    // ======================================================

    await deleteFinanceExpenseInventory(
      item.id
    );

    // ======================================================
    // REMOVE LINKED INVESTMENT
    //
    // Important for expenses paid by:
    // Prashun Dixit
    // Shaubhendu Dixit
    // Vipin Saxena
    // ======================================================

    if (
      normalizeName(item.type) ===
        "expense" &&
      EXPENSE_INVESTOR_NAMES.includes(
        normalizeName(item.paid_by)
      )
    ) {
      await deleteExpenseInvestment(
        item.id
      );
    }

    if (
  normalizeName(item.source_type) === "investment" && (normalizeName(item.remarks).startsWith("payment to investor") || normalizeName(item.company) === "payment to investor")
) {
  await deleteExpenseInvestment(item.id);
}

    // ======================================================
    // DELETE BILLING ENTRY
    // ======================================================

    await deleteBilling(
      item.id
    );

    // ======================================================
    // RELOAD LEDGER
    // ======================================================

    await loadBilling();

  } catch (error) {
    console.error(
      "DELETE EXPENSE ERROR:",
      error
    );

    alert(
      error?.message ||
      "Unable to delete expense."
    );
  }
}

function toggleTransactionSelection(id) {
  setSelectedTransactionIds((current) => {
    if (current.includes(id)) {
      return current.filter((itemId) => itemId !== id);
    }

    return [...current, id];
  });
}

function toggleSelectAllTransactions() {
  const selectableIds = selectedTransactions.map((item) => item.id);

  if (selectableIds.length === 0) return;

  const allSelected = selectableIds.every((id) =>
    selectedTransactionIds.includes(id)
  );

  if (allSelected) {
    setSelectedTransactionIds([]);
  } else {
    setSelectedTransactionIds(selectableIds);
  }
}

async function handleBulkDelete() {
  if (selectedTransactionIds.length === 0) return;

  const confirmed = window.confirm(
    `Are you sure you want to delete ${selectedTransactionIds.length} selected transaction(s)?`
  );

  if (!confirmed) return;

  try {
    for (const id of selectedTransactionIds) {
      const item = selectedTransactions.find(
        (transaction) => transaction.id === id
      );

      if (!item) continue;

      await deleteFinanceExpenseInventory(item.id);

      if (
        normalizeName(item.type) === "expense" &&
        EXPENSE_INVESTOR_NAMES.includes(
          normalizeName(item.paid_by)
        )
      ) {
        await deleteExpenseInvestment(item.id);
      }

            if (
        normalizeName(item.source_type) === "investment" &&
        (
          normalizeName(item.remarks).startsWith("payment to investor") ||
          normalizeName(item.company) === "payment to investor"
        )
      ) {
        await deleteExpenseInvestment(item.id);
      }

      await deleteBilling(item.id);
    }

    setSelectedTransactionIds([]);

    await loadBilling();
  } catch (error) {
    console.error("BULK DELETE ERROR:", error);
    alert(error?.message || "Unable to delete selected transactions.");
  }
}

  // ==========================================================
  // TRANSACTION TABLE
  // ==========================================================

  function renderTransactionTable() {
  return (
      <div
        className="
          bg-white
          rounded-xl
          shadow
          border-2
          border-black
          overflow-hidden
        "
      >
        {/* HEADER */}

        <div
          className="
            bg-gradient-to-r
            from-slate-800
            to-emerald-600
            text-white
            px-4
            py-3
            flex
            items-center
            justify-between
          "
        >
          <div>
            <h2 className="text-lg font-bold">
              {selectedBlock ===
                "customer" &&
                "Customer Payments"}

              {selectedBlock ===
                "dealer" &&
                "Dealer Payments"}

              {selectedBlock ===
                "expense" &&
                "Expenses"}

              {selectedBlock ===
                "investment" &&
                "Investments"}
            </h2>

            <p className="text-xs text-white/80">
              {
                selectedTransactions.length
              }{" "}
              transaction
              {selectedTransactions.length !==
              1
                ? "s"
                : ""}
            </p>
          </div>

          <button
            onClick={() => {
  setSelectedBlock(null);
  setSelectedTransactionIds([]);
  setSearch("");
}}
            className="
              bg-white
              text-slate-800
              px-4
              py-2
              rounded-lg
              font-semibold
              hover:bg-gray-100
            "
          >
            ← Back
          </button>
        </div>

        {/* SEARCH */}

        <div className="p-4">
          <div className="mb-4">
          
<input
  type="search"
  placeholder="🔍 Search transaction"
  value={search}
  autoComplete="off"
  onChange={(e) => {
    setSearch(e.target.value);
  }}
  className="
    border-2
    border-black
    rounded-lg
    px-3
    py-2
    w-full
    sm:w-72
    outline-none
  "
/>

          </div>

          {/* MOBILE TRANSACTION CARDS */}
          <div className="sm:hidden space-y-3 p-3">
            {loading ? (
              <div className="text-center py-6 font-semibold text-gray-500">
                Loading transactions...
              </div>
            ) : selectedTransactions.length === 0 ? (
              <div className="text-center py-6 font-semibold text-gray-500">
                No transactions found
              </div>
            ) : (
              selectedTransactions.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm space-y-2">
                  {selectedBlock === "customer" ? (
                    <>
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-xs text-gray-500">Project No.</span>
                        <button type="button" onClick={() => openTransactionView(item)} className="font-bold text-blue-700">
                          {item.project_no || "-"}
                        </button>
                      </div>
                      <div className="flex justify-between gap-2 text-sm">
                        <span className="text-gray-500">Date</span>
                        <span>{item.date ? new Date(item.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }).replaceAll(" ", "-") : "-"}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-xs text-gray-500">Date</span>
                      <button type="button" onClick={() => openTransactionView(item)} className="font-bold text-blue-700">
                        {item.date ? new Date(item.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }).replaceAll(" ", "-") : "-"}
                      </button>
                    </div>
                  )}

                  <div className="flex justify-between gap-2 text-sm">
                    <span className="text-gray-500">Paid By</span>
                    <span className="font-medium text-right">{item.paid_by || "-"}</span>
                  </div>

                  {selectedBlock !== "customer" && (
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="text-gray-500">{selectedBlock === "vendor" ? "Company Name" : "Transaction Type"}</span>
                      <span className="font-medium text-right">
                        {selectedBlock === "dealer" || selectedBlock === "vendor" ? item.company || "-" : item.type || "-"}
                      </span>
                    </div>
                  )}

                  {selectedBlock !== "dealer" && selectedBlock !== "expense" && (
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="text-gray-500">Mode</span>
                      <span>{item.payment_mode || "-"}</span>
                    </div>
                  )}

                  {selectedBlock !== "customer" && (
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="text-gray-500">Payment Type</span>
                      <span className={`font-semibold ${item.type === "Income" ? "text-green-600" : "text-red-600"}`}>
                        {item.type === "Income" ? "Credit" : "Debit"}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between items-center gap-2 border-t pt-2">
                    <span className="text-sm text-gray-500">Amount</span>
                    <span className={`font-bold ${item.type === "Income" ? "text-green-700" : "text-red-600"}`}>
                      {money(item.amount)}
                    </span>
                  </div>

                  {selectedBlock !== "customer" && (
                    <div className="text-sm break-words">
                      <span className="text-gray-500">Description: </span>
                      {item.remarks || "-"}
                    </div>
                  )}

                  {(selectedBlock === "expense" || selectedBlock === "dealer" || selectedBlock === "vendor") && (
                    <div className="flex gap-2 border-t pt-2">
                      <button type="button" onClick={() => startEdit(item)} className="flex-1 bg-blue-600 text-white px-3 py-2 rounded-lg text-sm font-bold">
                        Edit
                      </button>
                      <button type="button" onClick={() => handleDelete(item)} className="flex-1 bg-red-600 text-white px-3 py-2 rounded-lg text-sm font-bold">
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="hidden sm:block overflow-x-auto">
            <table
              className="
                w-full
                border-2
                border-black
                border-collapse
                whitespace-nowrap
              "
            >
              <thead
                className="
                  bg-gradient-to-r
                  from-indigo-600
                  to-emerald-500
                  text-white
                "
              >
                {selectedBlock === "customer" && (
  <tr>
    <th className="px-3 py-2 text-center text-sm border border-black">Project No.</th>
    <th className="px-3 py-2 text-center text-sm border border-black">Date</th>
    <th className="px-3 py-2 text-center text-sm border border-black">Paid By</th>
    <th className="px-3 py-2 text-center text-sm border border-black">Mode</th>
    <th className="px-3 py-2 text-center text-sm border border-black">Amount</th>
  </tr>
)}
{selectedBlock !== "customer" && (<tr>
                  <th className="px-3 py-2 text-center text-sm border border-black">
                    Date
                  </th>

                  <th className="px-3 py-2 text-center text-sm border border-black">
                    Paid By
                  </th>

                  <th className="px-3 py-2 text-center text-sm border border-black">
  {selectedBlock === "vendor"
    ? "Company Name"
    : "Transaction Type"}
</th>

                  {selectedBlock !== "dealer" && selectedBlock !== "expense" && (
  <th className="px-3 py-2 text-center text-sm border border-black">
    Mode
  </th>
)}

                  <th className="px-3 py-2 text-center text-sm border border-black">
                    Payment Type
                  </th>

                  <th className="px-3 py-2 text-center text-sm border border-black">
                    Amount
                  </th>

                  <th className="px-3 py-2 text-center text-sm border border-black">
  Description
</th>

{(
  selectedBlock === "expense" ||
  selectedBlock === "dealer" ||
  selectedBlock === "vendor"
) && (
  <th className="px-3 py-2 text-center text-sm border border-black">
    Action
  </th>
)}

                  
                </tr>)}
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
  colSpan={selectedBlock === "expense" ? 7 : 7 }
  className="
    text-center
    py-6
    font-semibold
    border
    border-black
  "
>
                      Loading transactions...
                    </td>
                  </tr>
                ) : selectedTransactions.length ===
                  0 ? (
                  <tr>
                    <td
                      colSpan={selectedBlock === "expense" ? 7 : 7}
                      className="
                        text-center
                        py-6
                        text-gray-500
                        font-semibold
                        border
                        border-black
                      "
                    >
                      No transactions found
                    </td>
                  </tr>
                ) : (
                  selectedTransactions.map(
                    (item) => (
                      <tr
                        key={item.id}
                        className="
                          hover:bg-green-50
                          whitespace-nowrap
                        "
                      >
                        {selectedBlock === "customer" ? (
  <>
    <td className="px-3 py-2 text-sm text-center border border-black whitespace-nowrap">
      <button
        type="button"
        onClick={() => openTransactionView(item)}
        className="font-semibold text-blue-700 hover:text-blue-900 hover:bg-blue-50 px-2 py-1 rounded cursor-pointer"
      >
        {item.project_no || "-"}
      </button>
    </td>
    <td className="px-3 py-2 text-sm text-center border border-black whitespace-nowrap">
      {item.date
        ? new Date(item.date)
            .toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })
            .replaceAll(" ", "-")
        : "-"}
    </td>
  </>
) : (<td
  className="
    px-3
    py-2
    text-sm
    text-center
    border
    border-black
    whitespace-nowrap
  "
>
  <button
    type="button"
    onClick={() =>
      openTransactionView(item)
    }
    className="
      font-semibold
      text-blue-700
      hover:text-blue-900
      hover:bg-blue-50
      px-2
      py-1
      rounded
      cursor-pointer
    "
  >
    {item.date
      ? new Date(
          item.date
        )
          .toLocaleDateString(
            "en-GB",
            {
              day: "numeric",
              month: "short",
              year: "numeric",
            }
          )
          .replaceAll(
            " ",
            "-"
          )
      : "-"}
  </button>
</td>)}

                        {/* PAID BY */}

                        <td
                          className="
                            px-3
                            py-2
                            text-sm
                            text-center
                            border
                            border-black
                            whitespace-nowrap
                          "
                        >
                          {item.paid_by ||
                            "-"}
                        </td>

                       {selectedBlock !== "customer" && (
<td
  className="
    px-3
    py-2
    text-sm
    text-center
    border
    border-black
    whitespace-nowrap
  "
>
  {selectedBlock === "dealer" ||
 selectedBlock === "vendor"
  ? item.company || "-"
  : item.type || "-"}
</td>
)}

                        {selectedBlock !== "dealer" && selectedBlock !== "expense" && (
  <>
    {/* MODE */}
    <td
      className="
        px-3
        py-2
        text-sm
        text-center
        border
        border-black
        whitespace-nowrap
      "
    >
      {item.payment_mode || "-"}
    </td>
  </>
)}

                        {selectedBlock !== "customer" && (
<td
                          className={`
                            px-3
                            py-2
                            text-sm
                            font-semibold
                            text-center
                            border
                            border-black
                            whitespace-nowrap
                            ${
                              item.type ===
                              "Income"
                                ? "text-green-600"
                                : "text-red-600"
                            }
                          `}
                        >
                          {item.type ===
                          "Income"
                            ? "Credit"
                            : "Debit"}
                        </td>
)}

                        {/* AMOUNT */}

                        <td
                          className={`
                            px-3
                            py-2
                            text-sm
                            font-semibold
                            text-center
                            border
                            border-black
                            whitespace-nowrap
                            ${
                              item.type ===
                              "Income"
                                ? "text-green-700"
                                : "text-red-600"
                            }
                          `}
                        >
                          {money(
                            item.amount
                          )}
                        </td>

                      {selectedBlock !== "customer" && (
<td
  className="
    px-3
    py-2
    text-sm
    text-center
    border
    border-black
    whitespace-nowrap
  "
>
  {item.remarks || "-"}
</td>
)}

{/* ACTION */}

{(
  selectedBlock === "expense" ||
  selectedBlock === "dealer" ||
  selectedBlock === "vendor"
) && (
  <td className="px-3 py-2 text-center border border-black whitespace-nowrap">
    <div className="flex items-center justify-center gap-2">
      <button
        type="button"
        onClick={() => startEdit(item)}
        className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-blue-700 transition"
      >
        Edit
      </button>

      <button
        type="button"
        onClick={() => handleDelete(item)}
        className="bg-red-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-red-700 transition"
      >
        Delete
      </button>
    </div>
  </td>
)}

 
                      </tr>
                    )
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================
  // PLANT EXPENSE TABLE
  // ==========================================================

  function PlantExpenseTable() {
    return (
      <div
        className="
          bg-white
          rounded-2xl
          shadow-xl
          border-2
          border-black
          overflow-hidden
        "
      >
        {/* HEADER */}

        <div
          className="
            px-5
            py-4
            bg-gradient-to-r
            from-orange-500
            to-amber-600
            text-white
            flex
            items-center
            justify-between
          "
        >
          <div>
            <h2 className="text-xl font-bold">
              Plant cost
            </h2>

            <p className="text-sm text-white/80">
              Project-wise plant cost and actual material
              consumption expense
            </p>
          </div>

          <div className="text-center">
            <p className="text-xs text-white/80">
              Total Expense
            </p>

            <p className="text-2xl font-bold">
              {money(totalPlantExpense)}
            </p>
          </div>
        </div>

        {/* BACK BUTTON */}

        <div className="p-3 border-b-2 border-black">
          <button
            onClick={() => {
  setSelectedBlock(null);
  setSelectedTransactionIds([]);
  setSearch("");
}}
            className="
              bg-gray-800
              text-white
              px-4
              py-2
              rounded-lg
              font-semibold
              hover:bg-black
            "
          >
            ← Back
          </button>
        </div>

        {/* TABLE */}

{(selectedBlock === "expense" || selectedBlock === "dealer") &&
  selectedTransactions.length > 0 && (
    <div className="flex items-center justify-between mb-3">
      <div className="text-sm font-bold text-gray-700">
        {selectedTransactionIds.length > 0
          ? `${selectedTransactionIds.length} transaction(s) selected`
          : "Select transactions to delete"}
      </div>

      {selectedTransactionIds.length > 0 && (
        <button
          type="button"
          onClick={handleBulkDelete}
          className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-red-700 transition"
        >
          Delete Selected ({selectedTransactionIds.length})
        </button>
      )}
    </div>
  )}

<div className="sm:hidden space-y-3 mb-4">
  {plantExpenses.length === 0 ? (
    <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-gray-500 font-semibold">
      No plant expense records found
    </div>
  ) : (
    <>
      {plantExpenses.map((item, index) => (
        <div
          key={`${item.project_id || item.project_no}-${index}`}
          className="rounded-xl border border-orange-200 bg-white p-4 shadow-sm space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-gray-500">PROJECT NO</div>
              <button
                type="button"
                onClick={() => setViewPlantExpense(item)}
                className="font-bold text-blue-700 hover:text-blue-900 break-all text-left"
              >
                {item.project_no}
              </button>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs font-semibold text-gray-500">PLANT SIZE</div>
              <div className="font-semibold">{formatPlantSize(item.plant_size)}</div>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-gray-500">CUSTOMER NAME</div>
            <div className="font-semibold text-gray-900 break-words">{item.customer_name}</div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-gray-500">LOCATION</div>
              <div className="text-sm break-words">{item.location}</div>
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-gray-500">PAYMENT TYPE</div>
              <div className="text-sm break-words">{item.payment_type}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
            <div>
              <div className="text-xs font-semibold text-gray-500">TOTAL COST</div>
              <div className="font-semibold text-blue-800">{money(item.total_cost)}</div>
            </div>
            <div>
              <div className="text-xs font-semibold text-gray-500">TOTAL EXPENSE</div>
              <div className="font-bold text-orange-700">{money(item.total_expense)}</div>
            </div>
          </div>
        </div>
      ))}

      <div className="rounded-xl border border-orange-200 bg-orange-100 p-4 space-y-2">
        <div className="font-bold text-center">TOTAL</div>
        <div className="flex justify-between gap-3">
          <span className="text-sm font-semibold">Total Cost</span>
          <span className="font-bold text-blue-800">
            {money(
              plantExpenses.reduce(
                (sum, item) => sum + Number(item.total_cost || 0),
                0
              )
            )}
          </span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-sm font-semibold">Total Expense</span>
          <span className="font-bold text-orange-700">{money(totalPlantExpense)}</span>
        </div>
      </div>
    </>
  )}
</div>

<div className="hidden sm:block overflow-x-auto">
  <table
            className="
              min-w-full
              border-collapse
              border-2
              border-black
              whitespace-nowrap
            "
          >
            {/* HEADER */}

            <thead className="bg-orange-600 text-white">
              <tr>
                <th
                  className="
                    px-4
                    py-3
                    border
                    border-black
                    text-center
                  "
                >
                  Project No
                </th>

                <th
                  className="
                    px-4
                    py-3
                    border
                    border-black
                    text-center
                  "
                >
                  Customer Name
                </th>

                <th
                  className="
                    px-4
                    py-3
                    border
                    border-black
                    text-center
                  "
                >
                  Plant Size
                </th>

                <th
                  className="
                    px-4
                    py-3
                    border
                    border-black
                    text-center
                  "
                >
                  Location
                </th>

                <th
                  className="
                    px-4
                    py-3
                    border
                    border-black
                    text-center
                  "
                >
                  Payment Type
                </th>

                <th
                  className="
                    px-4
                    py-3
                    border
                    border-black
                    text-center
                  "
                >
                  Total Cost
                </th>

                <th
                  className="
                    px-4
                    py-3
                    border
                    border-black
                    text-center
                  "
                >
                  Total Expense
                </th>
              </tr>
            </thead>

            {/* BODY */}

            <tbody>
              {plantExpenses.length === 0 ? (
                <tr>
                  <td
                    colSpan="7"
                    className="
                      px-4
                      py-8
                      text-center
                      border
                      border-black
                      text-gray-500
                      font-semibold
                    "
                  >
                    No plant expense records found
                  </td>
                </tr>
              ) : (
                plantExpenses.map(
                  (item, index) => (
                    <tr
                      key={`${
                        item.project_id ||
                        item.project_no
                      }-${index}`}
                      className="
                        hover:bg-orange-50
                        whitespace-nowrap
                      "
                    >
                      {/* PROJECT NO */}

                      <td
  className="
    px-4
    py-3
    border
    border-black
    text-center
    font-semibold
  "
>
  <button
    type="button"
    onClick={() =>
      setViewPlantExpense(item)
    }
    className="
      text-blue-700
      hover:text-blue-900
      hover:bg-orange-50
      px-2
      py-1
      rounded
      cursor-pointer
    "
  >
    {item.project_no}
  </button>
</td>

                      {/* CUSTOMER */}

                      <td
                        className="
                          px-4
                          py-3
                          border
                          border-black
                          text-center
                          font-semibold
                        "
                      >
                        {item.customer_name}
                      </td>

                      {/* PLANT SIZE */}

                      <td
                        className="
                          px-4
                          py-3
                          border
                          border-black
                          text-center
                          font-semibold
                        "
                      >
                        {formatPlantSize(
                          item.plant_size
                        )}
                      </td>

                      {/* LOCATION */}

                      <td
                        className="
                          px-4
                          py-3
                          border
                          border-black
                          text-center
                        "
                      >
                        {item.location}
                      </td>

                      {/* PAYMENT TYPE */}

                      <td
                        className="
                          px-4
                          py-3
                          border
                          border-black
                          text-center
                        "
                      >
                        {item.payment_type}
                      </td>

                      {/* TOTAL COST */}

                      <td
                        className="
                          px-4
                          py-3
                          border
                          border-black
                          text-center
                          font-semibold
                        "
                      >
                        {money(
                          item.total_cost
                        )}
                      </td>

                      {/* TOTAL EXPENSE */}

                      <td
                        className="
                          px-4
                          py-3
                          border
                          border-black
                          text-center
                          font-bold
                          text-orange-700
                        "
                      >
                        {money(
                          item.total_expense
                        )}
                      </td>
                    </tr>
                  )
                )
              )}
            </tbody>

            {/* TOTALS */}

            {plantExpenses.length > 0 && (
              <tfoot>
                <tr
                  className="
                    bg-orange-100
                    font-bold
                  "
                >
                  {/* TOTAL LABEL */}

                  <td
                    colSpan="5"
                    className="
                      px-4
                      py-3
                      border
                      border-black
                      text-center
                    "
                  >
                    TOTAL
                  </td>

                  {/* TOTAL COST */}

                  <td
                    className="
                      px-4
                      py-3
                      border
                      border-black
                      text-center
                      text-blue-800
                    "
                  >
                    {money(
                      plantExpenses.reduce(
                        (sum, item) =>
                          sum +
                          Number(
                            item.total_cost || 0
                          ),
                        0
                      )
                    )}
                  </td>

                  {/* TOTAL EXPENSE */}

                  <td
                    className="
                      px-4
                      py-3
                      border
                      border-black
                      text-center
                      text-orange-700
                    "
                  >
                    {money(
                      totalPlantExpense
                    )}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    );
  }

  // ==========================================================
  // ATTRACTIVE FINANCE BLOCK
  // ==========================================================

  function LedgerBlock({
    title,
    description,
    amount,
    count,
    color,
    onClick,
  }) {
    const colorClasses = {
      green: {
        border: "border-emerald-300",
        bg: "from-emerald-50 via-white to-cyan-100",
        icon: "from-emerald-500 to-cyan-500",
        title: "text-emerald-800",
        amount: "text-emerald-700",
        badge:
          "bg-emerald-100 text-emerald-700",
        hover:
          "hover:from-emerald-100 hover:to-cyan-200",
      },

      red: {
        border: "border-rose-300",
        bg: "from-rose-50 via-white to-orange-100",
        icon: "from-rose-500 to-orange-500",
        title: "text-rose-800",
        amount: "text-rose-700",
        badge:
          "bg-rose-100 text-rose-700",
        hover:
          "hover:from-rose-100 hover:to-orange-200",
      },

      purple: {
        border: "border-violet-300",
        bg: "from-violet-50 via-white to-indigo-100",
        icon: "from-violet-500 to-indigo-500",
        title: "text-violet-800",
        amount: "text-violet-700",
        badge:
          "bg-violet-100 text-violet-700",
        hover:
          "hover:from-violet-100 hover:to-indigo-200",
      },

      orange: {
        border: "border-orange-300",
        bg: "from-orange-50 via-white to-amber-100",
        icon: "from-orange-500 to-amber-500",
        title: "text-orange-800",
        amount: "text-orange-700",
        badge:
          "bg-orange-100 text-orange-700",
        hover:
          "hover:from-orange-100 hover:to-amber-200",
      },
    };

    const theme =
      colorClasses[color] ||
      colorClasses.green;

    return (
      <button
        onClick={onClick}
        className={`
          group
          relative
          w-full
          text-left
          overflow-hidden
          rounded-2xl
          border
          ${theme.border}
          bg-gradient-to-br
          ${theme.bg}
          p-5
          shadow-md
          hover:shadow-2xl
          hover:-translate-y-1
          transition-all
          duration-300
          ${theme.hover}
        `}
      >
        {/* TOP DECORATIVE STRIP */}

        <div
          className={`
            absolute
            top-0
            left-0
            right-0
            h-1
            bg-gradient-to-r
            ${theme.icon}
          `}
        />

        {/* MAIN CONTENT */}

        <div className="flex items-center justify-between gap-4">
          {/* LEFT */}

          <div className="flex items-center gap-4 min-w-0">
            {/* ICON */}

            <div
              className={`
                w-14
                h-14
                rounded-2xl
                bg-gradient-to-br
                ${theme.icon}
                flex
                items-center
                justify-center
                text-white
                shadow-lg
                flex-shrink-0
                group-hover:scale-105
                transition-transform
                duration-300
              `}
            >
              <span className="text-2xl font-black">
                ₹
              </span>
            </div>

            {/* TEXT */}

            <div className="min-w-0">
              <h2
                className={`
                  text-lg
                  md:text-xl
                  font-extrabold
                  ${theme.title}
                  truncate
                `}
              >
                {title}
              </h2>

              <p className="text-xs md:text-sm text-gray-600 mt-1 line-clamp-2">
                {description}
              </p>
            </div>
          </div>

          {/* AMOUNT */}

          <div className="text-right flex-shrink-0">
            <p className="text-[10px] uppercase tracking-wider text-gray-500 font-bold">
              Amount
            </p>

            <p
              className={`
                text-xl
                md:text-2xl
                font-black
                ${theme.amount}
                whitespace-nowrap
                mt-1
              `}
            >
              {money(amount)}
            </p>
          </div>
        </div>

        {/* FOOTER */}

        <div className="mt-5 flex items-center justify-between">
          <span
            className={`
              px-3
              py-1
              rounded-full
              text-xs
              font-bold
              ${theme.badge}
            `}
          >
            {count} transaction
            {count !== 1 ? "s" : ""}
          </span>

          <span
            className={`
              text-sm
              font-bold
              ${theme.title}
              group-hover:translate-x-1
              transition-transform
            `}
          >
            View →
          </span>
        </div>
      </button>
    );
  }

  // ==========================================================
  // MAIN UI
  // ==========================================================

  return (
    <div
      className="
        p-4
        bg-gray-100
        min-h-screen
      "
    >
      
{/* ======================================================
    HEADER
====================================================== */}

<div className="relative mb-5 overflow-hidden rounded-2xl bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 p-4 sm:p-6 shadow-xl">

  {/* Background highlights */}
  <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-pink-400/30 blur-2xl" />
  <div className="pointer-events-none absolute -bottom-12 left-1/3 h-32 w-32 rounded-full bg-cyan-300/30 blur-2xl" />

  <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

    {/* TITLE */}
    <div className="min-w-0">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/15 text-2xl shadow-lg backdrop-blur-md">
          💹
        </div>

        <div>
          <h1 className="text-2xl font-extrabold tracking-wide text-white sm:text-3xl">
            Finance Ledger
          </h1>

          <p className="mt-1 text-sm text-white/90">
            Complete financial transaction overview
          </p>
        </div>
      </div>

      <div className="mt-4 h-1 w-20 rounded-full bg-gradient-to-r from-yellow-300 to-pink-300" />
    </div>

    {/* ADD TRANSACTION BUTTON */}
    <button
      type="button"
      onClick={() => {
        resetForm();
        setShowForm(true);
      }}
      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/95 px-5 py-3 font-bold text-indigo-700 shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:shadow-xl sm:w-auto"
    >
      <span className="text-xl leading-none">+</span>
      Add Transaction
    </button>

  </div>
</div>


      {/* ======================================================
    KPI CARDS
====================================================== */}

<div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">

  {/* TOTAL INCOME */}

  <KpiCard
    title="Total Income"
    value={money(totalIncome)}
    color="green"
  />

  {/* TOTAL EXPENSE */}

  <KpiCard
    title="Total Expense"
    value={money(totalExpense)}
    color="red"
  />

  {/* NET BALANCE */}

  <KpiCard
    title="Net Balance"
    value={money(netBalance)}
    color="purple"
  />

</div>

{/* ======================================================
    VIEW TRANSACTION MODAL
====================================================== */}

{viewTransaction && (
  <div
    className="
      fixed
      inset-0
      z-50
      bg-black/50
      flex
      items-center
      justify-center
      p-4
    "
  >
    <div
      className="
        bg-white
        rounded-2xl
        shadow-2xl
        border-2
        border-black
        p-5
        w-full
        max-w-xl
      "
    >
      {/* HEADER */}

      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl font-bold text-slate-800">
          Transaction Details
        </h2>

        <button
          type="button"
          onClick={() =>
            setViewTransaction(null)
          }
          className="
            text-gray-600
            hover:text-black
            text-xl
            font-bold
          "
        >
          ✕
        </button>
      </div>

      {/* DETAILS */}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Date
          </p>

          <p className="font-semibold mt-1">
            {viewTransaction.date
              ? new Date(
                  viewTransaction.date
                )
                  .toLocaleDateString(
                    "en-GB",
                    {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    }
                  )
                  .replaceAll(
                    " ",
                    "-"
                  )
              : "-"}
          </p>
        </div>

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Transaction Type
          </p>

          <p className="font-semibold mt-1">
            {viewTransaction.type || "-"}
          </p>
        </div>

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Paid By
          </p>

          <p className="font-semibold mt-1">
            {viewTransaction.paid_by || "-"}
          </p>
        </div>

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Description
          </p>

          <p className="font-semibold mt-1">
            {viewTransaction.company || "-"}
          </p>
        </div>

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Payment Mode
          </p>

          <p className="font-semibold mt-1">
            {viewTransaction.payment_mode || "-"}
          </p>
        </div>

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Payment Type
          </p>

          <p
            className={`font-bold mt-1 ${
              viewTransaction.type === "Income"
                ? "text-green-600"
                : "text-red-600"
            }`}
          >
            {viewTransaction.type === "Income"
              ? "Credit"
              : "Debit"}
          </p>
        </div>

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Amount
          </p>

          <p
            className={`font-bold text-lg mt-1 ${
              viewTransaction.type === "Income"
                ? "text-green-700"
                : "text-red-600"
            }`}
          >
            {money(viewTransaction.amount)}
          </p>
        </div>

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Remarks
          </p>

          <p className="font-semibold mt-1">
            {viewTransaction.remarks || "-"}
          </p>
        </div>

      </div>

      {/* CLOSE */}

      <div className="flex justify-end mt-5">
        <button
          type="button"
          onClick={() =>
            setViewTransaction(null)
          }
          className="
            bg-gray-800
            text-white
            px-6
            py-2
            rounded-lg
            font-semibold
            hover:bg-black
          "
        >
          Close
        </button>
      </div>
    </div>
  </div>
)}

{/* ======================================================
    VIEW PLANT EXPENSE MODAL
====================================================== */}

{viewPlantExpense && (
  <div
    className="
      fixed
      inset-0
      z-50
      bg-black/50
      flex
      items-center
      justify-center
      p-4
    "
  >
    <div
      className="
        bg-white
        rounded-2xl
        shadow-2xl
        border-2
        border-black
        p-5
        w-full
        max-w-xl
      "
    >
      {/* HEADER */}

      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl font-bold text-orange-700">
          Plant Cost Details
        </h2>

        <button
          type="button"
          onClick={() =>
            setViewPlantExpense(null)
          }
          className="
            text-gray-600
            hover:text-black
            text-xl
            font-bold
          "
        >
          ✕
        </button>
      </div>

      {/* DETAILS */}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Project No
          </p>

          <p className="font-bold text-orange-700 mt-1">
            {viewPlantExpense.project_no || "-"}
          </p>
        </div>

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Customer Name
          </p>

          <p className="font-semibold mt-1">
            {viewPlantExpense.customer_name || "-"}
          </p>
        </div>

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Plant Size
          </p>

          <p className="font-semibold mt-1">
            {formatPlantSize(
              viewPlantExpense.plant_size
            )}
          </p>
        </div>

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Location
          </p>

          <p className="font-semibold mt-1">
            {viewPlantExpense.location || "-"}
          </p>
        </div>

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Payment Type
          </p>

          <p className="font-semibold mt-1">
            {viewPlantExpense.payment_type || "-"}
          </p>
        </div>

        <div className="border-2 border-black rounded-lg p-3">
          <p className="text-xs font-bold text-gray-500">
            Total Cost
          </p>

          <p className="font-bold text-blue-700 mt-1">
            {money(
              viewPlantExpense.total_cost
            )}
          </p>
        </div>

        <div className="border-2 border-black rounded-lg p-3 md:col-span-2">
          <p className="text-xs font-bold text-gray-500">
            Total Expense
          </p>

          <p className="font-bold text-xl text-orange-700 mt-1">
            {money(
              viewPlantExpense.total_expense
            )}
          </p>
        </div>

      </div>

      {/* CLOSE */}

      <div className="flex justify-end mt-5">
        <button
          type="button"
          onClick={() =>
            setViewPlantExpense(null)
          }
          className="
            bg-gray-800
            text-white
            px-6
            py-2
            rounded-lg
            font-semibold
            hover:bg-black
          "
        >
          Close
        </button>
      </div>
    </div>
  </div>
)}

      {/* ======================================================
          ADD / EDIT FORM
      ====================================================== */}

      {showForm && (
        <div
          className="
            fixed
            inset-0
            z-50
            bg-black/50
            flex
            items-center
            justify-center
            p-4
          "
        >
          <div
            className="
              bg-white
              rounded-2xl
              shadow-2xl
              border-2
              border-black
              p-5
              w-full
              max-w-2xl
              max-h-[90vh]
              overflow-y-auto
            "
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold">
                {editId
                  ? "Edit Transaction"
                  : "Add Transaction"}
              </h2>

              <button
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                }}
                className="
                  text-gray-600
                  hover:text-black
                  text-xl
                  font-bold
                "
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* TYPE */}

              <select
                className="
                  border-2
                  border-black
                  p-3
                  rounded
                "
                value={form.type}
                onChange={(e) => {
                  const type =
                    e.target.value;

                  let company =
                    form.company;

                  if (type === "Installation Charges") {
  company = "Shailendra";
}

if (type === "JE Charge") {
  company = "MPEB";
}

if (type === "Agreement Charges") {
  company = "Tehshil";
}

                  if (
                    type ===
                      "Expense" ||
                    type ===
                      "Dealer Payment" ||
                    type ===
                      "Vendor Payment"
                  ) {
                    company = "";
                  }

                  if (type === "Payment to Investor") {
  company = "Investment";
}

                  setForm({
                    ...form,
                    type,
                    company,
                  });
                }}
              >

<option value="Dealer Payment">
  Dealer Payment
</option>

<option value="Expense">
  Expense
</option>

<option value="Agreement Charges">
  Agreement Charges
</option>

<option value="Installation Charges">
  Installation Charges
</option>

<option value="Inventory Transaction">
  Inventory Transaction
</option>

<option value="JE Charge">
  JE Charge
</option>

<option value="Payment to Investor">
  Payment to Investor
</option>

<option value="Vendor Payment">
  Vendor Payment
</option>

              </select>

              {/* DATE */}

              <input
                type="date"
                className="
                  border-2
                  border-black
                  p-3
                  rounded
                "
                value={form.date}
                onChange={(e) =>
                  setForm({
                    ...form,
                    date:
                      e.target.value,
                  })
                }
              />

              {/* COMPANY / DESCRIPTION */}

{form.type === "Vendor Payment" ? (
  <select
    className="
      border-2
      border-black
      p-3
      rounded
      bg-gray-50
    "
    value={form.company}
    onChange={(e) =>
      setForm({
        ...form,
        company: e.target.value,
      })
    }
  >
    <option value="">
      Select Company
    </option>

    <option value="Gupta Brothers">
      Gupta Brothers
    </option>

    <option value="Shiv Shakti Solar">
      Shiv Shakti Solar
    </option>

    <option value="Solar Array (Harsh Dubey)">
      Solar Array (Harsh Dubey)
    </option>
  </select>
) : (
  <input
    className="
      border-2
      border-black
      p-3
      rounded
      bg-gray-50
    "
    placeholder="Company / Description"
    value={form.company}
    readOnly={
      form.type === "Installation Charges" ||
      form.type === "JE Charge" ||
      form.type === "Agreement Charges"
    }
    onChange={(e) =>
      setForm({
        ...form,
        company: e.target.value,
      })
    }
  />
)}

              {/* INVENTORY PRODUCT */}

{form.type === "Inventory Transaction" && (
  <>
    <select
      className="
        border-2
        border-black
        p-3
        rounded
      "
      value={form.product_name}
      onChange={(e) =>
        setForm({
          ...form,
          product_name:
            e.target.value,
        })
      }
    >
      <option value="">
        Select Product
      </option>

      {FINANCE_INVENTORY_PRODUCTS.map(
        (product) => (
          <option
            key={product}
            value={product}
          >
            {product}
          </option>
        )
      )}
    </select>

    <input
      type="number"
      min="0"
      step="any"
      className="
        border-2
        border-black
        p-3
        rounded
      "
      placeholder="Quantity"
      value={form.quantity}
      onChange={(e) =>
        setForm({
          ...form,
          quantity:
            e.target.value,
        })
      }
    />

    <input
      type="text"
      className="
        border-2
        border-black
        p-3
        rounded
      "
      placeholder="Inventory Company"
      value={form.inventory_company}
      onChange={(e) =>
        setForm({
          ...form,
          inventory_company:
            e.target.value,
        })
      }
    />

    <input
      type="text"
      className="
        border-2
        border-black
        p-3
        rounded
      "
      placeholder="Specification"
      value={
        form.inventory_specification
      }
      onChange={(e) =>
        setForm({
          ...form,
          inventory_specification:
            e.target.value,
        })
      }
    />
  </>
)}

              
{/* PAID BY / INVESTOR */}

{form.type === "Payment to Investor" ? (
  <select
    className="border-2 border-black p-3 rounded"
    value={form.investor_name}
    onChange={(e) =>
      setForm({
        ...form,
        investor_name: e.target.value,
        paid_by: e.target.value,
        company: "Investment",
      })
    }
    required
  >
    <option value="">Select Investor</option>

    {investors.map((partner) => (
      <option key={partner.id} value={partner.partner_name}>
        {partner.partner_name}
      </option>
    ))}
  </select>
) : (
  (form.type === "Expense" ||
    form.type === "Inventory Transaction") ? (
    <select
      className="border-2 border-black p-3 rounded"
      value={form.paid_by}
      onChange={(e) =>
        setForm({
          ...form,
          paid_by: e.target.value,
        })
      }
    >
      <option value="Shiv Shakti Solar">Shiv Shakti Solar</option>
      <option value="Prashun Dixit">Prashun Dixit</option>
      <option value="Shubhendu Dixit">Shubhendu Dixit</option>
      <option value="Vipin Saxena">Vipin Saxena</option>
    </select>
  ) : (
    <div className="border-2 border-emerald-300 bg-emerald-50 p-3 rounded font-semibold text-emerald-800">
      Shiv Shakti Solar
    </div>
  )
)}


              {/* MODE */}

              <select
                className="
                  border-2
                  border-black
                  p-3
                  rounded
                "
                value={
                  form.payment_mode
                }
                onChange={(e) =>
                  setForm({
                    ...form,
                    payment_mode:
                      e.target.value,
                  })
                }
              >
                <option value="Cash">
                  Cash
                </option>

                <option value="UPI">
                  UPI
                </option>

                <option value="Bank">
                  Bank
                </option>

                <option value="Cheque">
                  Cheque
                </option>
              </select>

              {/* AMOUNT */}

              <input
                type="number"
                className="
                  border-2
                  border-black
                  p-3
                  rounded
                "
                placeholder="Amount"
                value={form.amount}
                onChange={(e) =>
                  setForm({
                    ...form,
                    amount:
                      e.target.value,
                  })
                }
              />

              {/* REMARKS */}

              <input
                className="
                  border-2
                  border-black
                  p-3
                  rounded
                  md:col-span-2
                "
                placeholder="Remarks"
                value={form.remarks}
                onChange={(e) =>
                  setForm({
                    ...form,
                    remarks:
                      e.target.value,
                  })
                }
              />
            </div>

            <div className="flex gap-3 mt-5">
              <button
                onClick={
                  saveTransaction
                }
                className="
                  bg-green-600
                  text-white
                  px-6
                  py-3
                  rounded-lg
                  font-semibold
                  hover:bg-green-700
                "
              >
                {editId
                  ? "Update Transaction"
                  : "Save Transaction"}
              </button>

              <button
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                }}
                className="
                  bg-gray-500
                  text-white
                  px-6
                  py-3
                  rounded-lg
                  font-semibold
                  hover:bg-gray-600
                "
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================
          BLOCKS
      ====================================================== */}

      {!selectedBlock && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* CUSTOMER PAYMENT */}

          <LedgerBlock
            title="Customer Payment"
            description="All customer payments"
            amount={
              totalCustomerPayment
            }
            count={
              customerPaymentTransactions.length
            }
            color="green"
            onClick={() =>
              setSelectedBlock(
                "customer"
              )
            }
          />

          {/* DEALER PAYMENT */}

          <LedgerBlock
            title="Dealer Payment"
            description="Payments made by Shiv Shakti Solar"
            amount={
              totalDealerPayment
            }
            count={
              dealerPaymentTransactions.length
            }
            color="red"
            onClick={() => {
  setSelectedBlock("dealer");
  setSelectedTransactionIds([]);
}}
          />

                    {/* VENDOR PAYMENTS */}

          <LedgerBlock
            title="Vendor Payments"
            description="Payments made to vendors"
            amount={totalVendorPayment}
            count={vendorPaymentTransactions.length}
            color="orange"
            onClick={() => {
              setSelectedBlock("vendor");
              setSelectedTransactionIds([]);
            }}
          />

          {/* EXPENSE */}

          <LedgerBlock
            title="Expense"
            description="Normal expenses and vendor payments"
            amount={
              totalNormalExpense
            }
            count={
              expenseTransactions.length
            }
            color="red"
            onClick={() => {
  setSelectedBlock("expense");
  setSelectedTransactionIds([]);
}}
          />

          {/* INVESTMENT */}

          <LedgerBlock
            title="Investment"
            description="Investments, investor-paid expenses and investor-paid dealer payments"
            amount={
              totalInvestment
            }
            count={
              investmentTransactions.length
            }
            color="purple"
            onClick={() =>
              setSelectedBlock(
                "investment"
              )
            }
          />

          {/* TOTAL PLANT EXPENSE */}

          <button
            onClick={() =>
              setSelectedBlock(
                "plantExpense"
              )
            }
            className="
              w-full
              text-left
              bg-white
              rounded-xl
              border-2
              border-black
              shadow
              p-5
              hover:bg-orange-50
              hover:shadow-xl
              hover:-translate-y-1
              transition-all
            "
          >
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-orange-700">
                  Plant cost
                </h2>

                <p className="text-sm text-gray-500 mt-1">
                  Project-wise plant cost and actual expense
                </p>
              </div>

              <div
                className="
                  text-2xl
                  font-bold
                  text-orange-700
                  whitespace-nowrap
                "
              >
                {money(
                  totalPlantExpense
                )}
              </div>
            </div>

            <div className="mt-4 text-sm font-semibold text-gray-500">
              {plantExpenses.length} project
              {plantExpenses.length !==
              1
                ? "s"
                : ""}

              <span className="float-right">
                View →
              </span>
            </div>
          </button>
        </div>
      )}

      {/* ======================================================
          SELECTED CUSTOMER / DEALER / INVESTMENT
      ====================================================== */}

      {selectedBlock &&
  selectedBlock !== "plantExpense" &&
  renderTransactionTable()}

      {/* ======================================================
          SELECTED PLANT EXPENSE
      ====================================================== */}

      {selectedBlock ===
        "plantExpense" && (
        <PlantExpenseTable />
      )}
    </div>
  );
}
