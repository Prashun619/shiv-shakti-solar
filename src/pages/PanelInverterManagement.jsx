import { useEffect, useMemo, useState } from "react";
import KpiCard from "../components/ui/KpiCard";
import {
  Search,
  History,
  X,
  Package,
  Cpu,
  CalendarDays,
  Hash,
  AlertCircle,
  LoaderCircle,
} from "lucide-react";

import {
  getAllProductSerials,
  getProductSerialHistory,
} from "../services/serialManagementService";

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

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

function statusClass(value) {
  if (value === "in_stock") {
    return "bg-green-100 text-green-700";
  }

  if (value === "assigned") {
    return "bg-blue-100 text-blue-700";
  }

  if (value === "installed") {
    return "bg-purple-100 text-purple-700";
  }

  return "bg-gray-100 text-gray-700";
}

export default function PanelInverterManagement() {
  const [serials, setSerials] = useState([]);
  const [search, setSearch] = useState("");
  const [productFilter, setProductFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSerial, setSelectedSerial] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  async function loadSerials() {
    try {
      setLoading(true);
      setError("");

      const data = await getAllProductSerials();
      setSerials(data || []);
    } catch (err) {
      console.error("Serial management load error:", err);
      setError(err.message || "Unable to load serial numbers.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSerials();
  }, []);

  const filteredSerials = useMemo(() => {
    const key = search.trim().toLowerCase();

    return serials.filter((item) => {
      const productName = item.inventory?.product_name || "";

      if (
        productFilter !== "All" &&
        productName !== productFilter
      ) {
        return false;
      }

      if (!key) return true;

      const searchable = [
        item.serial_number,
        productName,
        item.inventory?.company,
        item.inventory?.specification,
        item.inventory?.supplier,
        item.inventory?.batch_id,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchable.includes(key);
    });
  }, [serials, search, productFilter]);

  const panelCount = serials.filter(
    (item) => item.inventory?.product_name === "Panel"
  ).length;

  const inverterCount = serials.filter(
    (item) => item.inventory?.product_name === "Inverter"
  ).length;

  const inStockCount = serials.filter(
    (item) => item.status === "in_stock"
  ).length;

  async function openHistory(item) {
    setSelectedSerial(item);
    setHistory([]);
    setHistoryError("");

    try {
      setHistoryLoading(true);

      const data = await getProductSerialHistory(item.id);
      setHistory(data || []);
    } catch (err) {
      console.error("Serial history error:", err);
      setHistoryError(err.message || "Unable to load serial history.");
    } finally {
      setHistoryLoading(false);
    }
  }

  return (
    <div className="w-full min-w-0 space-y-5 p-3 sm:p-5">

      {/* HEADER */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-700 p-5 shadow-lg sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl" />

        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-100">
              <Package size={17} />
              Inventory Management
            </div>

            <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
              Panel & Inverter Stock
            </h1>

            <p className="mt-2 text-sm text-blue-100">
              Search registered product serial numbers and view their history.
            </p>
          </div>

      </div>
      </div>

      {/* SUMMARY */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Registered Serials"
          value={serials.length}
          icon={<Hash size={26} strokeWidth={2.2} />}
          color="blue"
        />
        <KpiCard
          title="In Stock"
          value={inStockCount}
          icon={<Package size={26} strokeWidth={2.2} />}
          color="orange"
        />

        <KpiCard
          title="Panel Serials"
          value={panelCount}
          icon={<Package size={26} strokeWidth={2.2} />}
          color="green"
        />

        <KpiCard
          title="Inverter Serials"
          value={inverterCount}
          icon={<Cpu size={26} strokeWidth={2.2} />}
          color="purple"
        />

        
      </div>

      {/* SEARCH AND FILTER */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search serial, company, specification or supplier..."
              className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <select
            value={productFilter}
            onChange={(event) => setProductFilter(event.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-blue-500"
          >
            <option value="All">All Products</option>
            <option value="Panel">Panel</option>
            <option value="Inverter">Inverter</option>
          </select>
        </div>

        <div className="mt-3 text-xs text-gray-500">
          Showing {filteredSerials.length} of {serials.length} registered serials
        </div>
      </div>

      {/* ERROR */}
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <div>{error}</div>
        </div>
      )}

      {/* SERIAL TABLE */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-3 p-12 text-sm text-gray-500">
            <LoaderCircle size={20} className="animate-spin" />
            Loading serial numbers...
          </div>
        ) : filteredSerials.length === 0 ? (
          <div className="p-12 text-center">
            <Package size={35} className="mx-auto text-gray-300" />
            <p className="mt-3 font-semibold text-gray-600">
              No serial numbers found
            </p>
            <p className="mt-1 text-sm text-gray-400">
              Registered Panel and Inverter serial numbers will appear here.
            </p>
          </div>
        ) : (
          <>
          {/* MOBILE SERIAL CARDS */}
          <div className="space-y-3 p-3 sm:hidden">
            {filteredSerials.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className={`inline-flex rounded-md px-2.5 py-1 text-xs font-semibold ${
                      item.inventory?.product_name === "Panel"
                        ? "bg-cyan-100 text-cyan-800"
                        : "bg-indigo-100 text-indigo-800"
                    }`}>
                      {item.inventory?.product_name || "Not available"}
                    </span>
                    <p className="mt-2 break-all text-sm font-bold text-gray-900">
                      {item.serial_number}
                    </p>
                  </div>

                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(item.status)}`}>
                    {formatStatus(item.status)}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-gray-100 pt-3">
                  <div className="min-w-0">
                    <p className="text-xs text-gray-500">Specification</p>
                    <p className="mt-1 break-words text-sm font-medium text-gray-800">
                      {item.inventory?.specification || "Not available"}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-xs text-gray-500">Company</p>
                    <p className="mt-1 break-words text-sm font-medium text-gray-800">
                      {item.inventory?.company || "Not available"}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-xs text-gray-500">Supplier</p>
                    <p className="mt-1 break-words text-sm text-gray-700">
                      {item.inventory?.supplier || "Not available"}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-xs text-gray-500">Registered</p>
                    <p className="mt-1 text-sm text-gray-700">
                      {formatDate(item.inventory?.date)}
                    </p>
                  </div>

                  <div className="col-span-2 min-w-0">
                    <p className="text-xs text-gray-500">Assign To</p>
                    <p className="mt-1 break-words text-sm text-gray-700">
                      {item.assignedCustomer || "Not assigned"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openHistory(item)}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
                >
                  <History size={16} />
                  View History
                </button>
              </div>
            ))}
          </div>

          {/* DESKTOP SERIAL TABLE */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full min-w-[850px] border-collapse text-center text-sm">
              <thead className="bg-gradient-to-r from-blue-700 via-indigo-700 to-purple-700 text-xs font-bold uppercase tracking-wide text-white">
                <tr>
                  <th className="border border-black px-2 py-3 text-center align-middle whitespace-nowrap">Product</th>
                  <th className="border border-black px-2 py-3 text-center align-middle whitespace-nowrap">Specification</th>
                  <th className="border border-black px-2 py-3 text-center align-middle whitespace-nowrap">Company</th>
                  <th className="border border-black px-2 py-3 text-center align-middle whitespace-nowrap">Serial Number</th>
                  <th className="border border-black px-2 py-3 text-center align-middle whitespace-nowrap">Supplier</th>
                  <th className="border border-black px-2 py-3 text-center align-middle whitespace-nowrap">Registered</th>
                  <th className="border border-black px-2 py-3 text-center align-middle whitespace-nowrap">Status</th>
                  <th className="border border-black px-2 py-3 text-center align-middle whitespace-nowrap">Assign To</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {filteredSerials.map((item) => (
                  <tr key={item.id} className="transition hover:bg-blue-50/40">
                    <td className="border border-black px-2 py-3 text-center align-middle whitespace-nowrap">
                      <span className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                        item.inventory?.product_name === "Panel"
                          ? "bg-cyan-100 text-cyan-800"
                          : "bg-indigo-100 text-indigo-800"
                      }`}>
                        {item.inventory?.product_name || "—"}
                      </span>
                    </td>
                    <td className="border border-black px-2 py-3 text-center align-middle text-gray-700 whitespace-nowrap">
                      {item.inventory?.specification || "—"}
                    </td>
                    <td className="border border-black px-2 py-3 text-center align-middle text-gray-700 whitespace-nowrap">
                      {item.inventory?.company || "—"}
                    </td>
                    <td className="border border-black px-2 py-3 text-center align-middle font-semibold text-gray-900 whitespace-nowrap">
                      {item.serial_number}
                    </td>
                    <td className="border border-black px-2 py-3 text-center align-middle text-gray-700 whitespace-nowrap">
                      {item.inventory?.supplier || "—"}
                    </td>
                    <td className="border border-black px-2 py-3 text-center align-middle text-gray-600 whitespace-nowrap">
                      {formatDate(item.inventory?.date)}
                    </td>
                    <td className="border border-black px-2 py-3 text-center align-middle whitespace-nowrap">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(item.status)}`}>
                        {formatStatus(item.status)}
                      </span>
                    </td>
                    <td className="border border-black px-2 py-3 text-center align-middle text-gray-700 whitespace-nowrap">
                      {item.assignedCustomer || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* HISTORY MODAL */}
      {selectedSerial && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-2 sm:p-5"
          onClick={() => setSelectedSerial(null)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-h-[85vh]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-gray-200 p-4 sm:p-5">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-gray-900">
                  Serial Number History
                </h2>
                <p className="mt-1 break-all text-sm font-semibold text-blue-700">
                  {selectedSerial.serial_number}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedSerial(null)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                aria-label="Close history"
              >
                <X size={20} />
              </button>
            </div>

            <div className="max-h-[calc(90dvh-150px)] overflow-y-auto p-4 sm:max-h-[65vh] sm:p-5">
              <div className="mb-5 grid grid-cols-2 gap-3 rounded-xl bg-gray-50 p-4">
                <div>
                  <p className="text-xs text-gray-500">Product</p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {selectedSerial.inventory?.product_name || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Current Status</p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {formatStatus(selectedSerial.status)}
                  </p>
                </div>
              </div>

              {historyLoading ? (
                <div className="flex items-center justify-center gap-2 p-8 text-sm text-gray-500">
                  <LoaderCircle size={18} className="animate-spin" />
                  Loading history...
                </div>
              ) : historyError ? (
                <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
                  {historyError}
                </div>
              ) : history.length === 0 ? (
                <div className="py-8 text-center text-sm text-gray-500">
                  No history records are available for this serial number yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {history.map((event) => (
                    <div key={event.id} className="relative border-l-2 border-blue-200 pb-2 pl-5">
                      <div className="absolute -left-[7px] top-1 h-3 w-3 rounded-full border-2 border-blue-500 bg-white" />

                      <p className="font-semibold text-gray-800">
                        {formatStatus(event.event_type)}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        {formatDate(event.created_at)}
                      </p>

                      {(event.old_status || event.new_status) && (
                        <p className="mt-2 text-sm text-gray-600">
                          {event.old_status
                            ? formatStatus(event.old_status)
                            : "—"}
                          {" → "}
                          {event.new_status
                            ? formatStatus(event.new_status)
                            : "—"}
                        </p>
                      )}

                      {event.notes && (
                        <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">
                          {event.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-gray-200 p-3 sm:p-4">
              <button
                type="button"
                onClick={() => setSelectedSerial(null)}
                className="rounded-lg bg-gray-100 px-5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
