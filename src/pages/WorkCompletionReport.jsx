
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Home, Pencil, Trash2, RefreshCw } from "lucide-react";
import {
  getWorkCompletionReports,
  deleteWorkCompletionReport,
} from "../services/workCompletionReportService";

export default function WorkCompletionReport() {
  const navigate = useNavigate();

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReports = async () => {
    try {
      setLoading(true);
      setError("");

      const data = await getWorkCompletionReports();
      setReports(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Error loading work completion reports:", err);
      setError(err.message || "Unable to load reports.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this report?")) {
      return;
    }

    try {
      await deleteWorkCompletionReport(id);
      await loadReports();
    } catch (err) {
      console.error("Error deleting report:", err);
      alert(err.message || "Unable to delete report.");
    }
  };

    const formatReportDate = (value) => {
    if (!value) return "—";

    const text = String(value).trim();
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);

    if (match) {
      return `${match[3]}-${match[2]}-${match[1]}`;
    }

    const date = new Date(text);
    if (Number.isNaN(date.getTime())) return value;

    return `${String(date.getDate()).padStart(2, "0")}-${String(
      date.getMonth() + 1
    ).padStart(2, "0")}-${date.getFullYear()}`;
  };

  const formatPlantCapacity = (value) => {
    if (value === null || value === undefined || value === "") return "—";

    const number = Number.parseFloat(String(value).replace(/,/g, ""));
    if (Number.isNaN(number)) return value;

    return `${number.toFixed(2).replace(/\.?0+$/, "")} KW`;
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6">
      {/* PAGE HEADER */}
      <div className="relative mb-6 overflow-hidden rounded-2xl bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 p-6 text-white shadow-lg sm:p-8">
        <div className="absolute -right-8 -top-12 h-40 w-40 rounded-full bg-pink-400/30 blur-2xl" />
        <div className="absolute -bottom-12 left-1/3 h-32 w-32 rounded-full bg-cyan-300/30 blur-2xl" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">
              Work Completion Report
            </h1>

            <p className="mt-2 text-sm text-white/90">
              Manage and view all your work completion reports
            </p>

            <div className="mt-4 h-1 w-20 rounded-full bg-gradient-to-r from-yellow-300 to-pink-300" />
          </div>

          <button
            type="button"
            onClick={() => navigate("/customer-service")}
            title="Back to Customer Service"
            aria-label="Back to Customer Service"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/40 bg-white/20 text-white transition hover:bg-white/30"
          >
            <Home size={24} strokeWidth={2.5} />
          </button>
        </div>
      </div>

      {/* ACTION BUTTONS */}
      <div className="mb-5 flex justify-end gap-3">
        <button
          type="button"
          onClick={loadReports}
          className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-3 font-semibold text-gray-700 hover:bg-gray-100"
        >
          <RefreshCw size={18} />
          Refresh
        </button>

        <button
          type="button"
          onClick={() => navigate("/work-completion-report/new")}
          className="rounded-lg bg-blue-600 px-6 py-3 font-bold text-white hover:bg-blue-700"
        >
          + Create Report
        </button>
      </div>

      {/* REPORTS TABLE */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black bg-gradient-to-r from-cyan-100 via-blue-100 to-purple-100 px-5 py-2">
  <h2 className="text-lg font-extrabold text-gray-900">
    Saved Reports
  </h2>

  <p className="text-sm font-bold text-gray-800">
    Total Reports: {reports.length}
  </p>
</div>

        {loading ? (
          <div className="p-8 text-center text-gray-500">
            Loading reports...
          </div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="font-medium text-red-600">{error}</p>
            <button
              type="button"
              onClick={loadReports}
              className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-white"
            >
              Try Again
            </button>
          </div>
        ) : reports.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            No work completion reports found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse border border-black text-center text-xs">
              <thead className="bg-gradient-to-r from-blue-600 via-purple-600 to-pink-500 text-xs font-bold uppercase text-white">
                <tr>
                  <th className="border border-black px-5 py-2 text-center">S.No.</th>
                  <th className="border border-black px-5 py-2 text-center">Report No.</th>
                  <th className="border border-black px-5 py-2 text-center">Customer Name</th>
                  <th className="border border-black px-5 py-2 text-center">Report Date</th>
                  <th className="border border-black px-5 py-2 text-center">Plant Capacity</th>
                  <th className="border border-black px-5 py-2 text-center">Actions</th>
                </tr>
              </thead>

              <tbody>
                {reports.map((report, index) => {
                  const details = report.report_data || {};

                  return (
                    <tr key={report.id} className="border border-black hover:bg-blue-50/50">
                      <td className="border border-black px-5 py-2 text-center">{index + 1}</td>
                      <td className="border border-black px-5 py-2 text-center">
  <button
    type="button"
    onClick={() =>
      navigate(`/work-completion-report/new?id=${report.id}&view=1`)
    }
    className="font-semibold text-blue-600 hover:text-blue-800 hover:underline"
  >
    {report.report_no || `WCR-${report.id}`}
  </button>
</td>
                      <td className="border border-black px-5 py-2 text-center">
                        {details.customer_name || "—"}
                      </td>
                      <td className="border border-black px-5 py-2 text-center">
  {formatReportDate(details.report_date)}
</td>
                      <td className="border border-black px-5 py-2 text-center">
  {formatPlantCapacity(
    details.module_total_capacity ||
      details.inspection_dc_capacity ||
      details.plant_capacity ||
      details.plant_size
  )}
</td>
                      <td className="border border-black px-5 py-2 text-center">
                        <div className="flex justify-center gap-2">

                          <button
                            type="button"
                            title="Edit Report"
                            onClick={() =>
                              navigate(`/work-completion-report/new?id=${report.id}`)
                            }
                            className="rounded-lg bg-amber-50 p-2 text-amber-600 hover:bg-amber-100"
                          >
                            <Pencil size={18} />
                          </button>

                          <button
                            type="button"
                            title="Delete Report"
                            onClick={() => handleDelete(report.id)}
                            className="rounded-lg bg-red-50 p-2 text-red-600 hover:bg-red-100"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

