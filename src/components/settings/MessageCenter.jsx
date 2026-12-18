
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../services/supabase";

const hiddenFields = [
  "password",
  "email",
  "mobile",
  "phone",
  "address",
  "serial_numbers",
  "fifo_allocations",
  "token",
];

function formatLabel(value) {
  return String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatValue(value) {
  if (value === null || value === undefined || value === "") {
    return "ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (typeof value === "object") {
    return "Details updated";
  }

  return String(value);
}

export default function MessageCenter({ currentUser }) {
  const [messages, setMessages] = useState([]);
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingRead, setSavingRead] = useState(false);
  const [error, setError] = useState("");

  const loadMessages = useCallback(async () => {
    if (currentUser?.role !== "Admin" || !currentUser?.id) {
      setMessages([]);
      setLoading(false);
      return;
    }

    try {
      setError("");

      const [logsResult, readsResult] = await Promise.all([
        supabase
          .from("audit_logs")
          .select(
            "id, actor_name, actor_username, actor_role, action, table_name, record_id, changed_fields, old_data, new_data, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(500),

        supabase
          .from("audit_message_reads")
          .select("audit_log_id")
          .eq("admin_user_id", currentUser.id),
      ]);

      if (logsResult.error) throw logsResult.error;
      if (readsResult.error) throw readsResult.error;

      const readIds = new Set(
        (readsResult.data || []).map((item) =>
          String(item.audit_log_id)
        )
      );

      const eligibleLogs = (logsResult.data || []).filter((item) => {
        const role = String(item.actor_role || "").toLowerCase();
        return role !== "admin" && role !== "system";
      });
      const projectCustomerIds = Array.from(
        new Set(
          eligibleLogs
            .filter((item) => String(item.table_name || "").toLowerCase().split(".").pop() === "projects")
            .flatMap((item) => [item.old_data?.customer_id, item.new_data?.customer_id])
            .filter(Boolean)
            .map((id) => String(id))
        )
      );

      let customerNames = {};

      if (projectCustomerIds.length > 0) {
        const { data: customerRows, error: customerLookupError } = await supabase
          .from("customers")
          .select("id, customer_name")
          .in("id", projectCustomerIds);

        if (customerLookupError) {
          console.error("Customer name lookup failed:", customerLookupError);
        } else {
          customerNames = Object.fromEntries(
            (customerRows || []).map((customer) => [
              String(customer.id),
              customer.customer_name
            ])
          );
        }
      }

      const combined = eligibleLogs.map((item) => {
        const customerId = item.new_data?.customer_id || item.old_data?.customer_id;
        return {
          ...item,
          customerName: customerId ? customerNames[String(customerId)] || "" : "",
          isRead: readIds.has(String(item.id)),
        };
      });

      setMessages(combined);

      setSelectedMessage((previous) => {
        if (!previous) return null;

        return combined.find(
          (item) => item.id === previous.id
        ) || null;
      });
    } catch (err) {
      console.error("Message Center loading error:", err);
      setError("Unable to load messages. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id, currentUser?.role]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  async function openMessage(message) {
    setSelectedMessage(message);

    if (message.isRead || savingRead) return;

    setSavingRead(true);

    try {
      const { error: readError } = await supabase
        .from("audit_message_reads")
        .upsert(
          {
            audit_log_id: message.id,
            admin_user_id: currentUser.id,
          },
          {
            onConflict: "audit_log_id,admin_user_id",
          }
        );

      if (readError) throw readError;

      setMessages((previous) =>
        previous.map((item) =>
          item.id === message.id
            ? { ...item, isRead: true }
            : item
        )
      );

      setSelectedMessage((previous) =>
        previous?.id === message.id
          ? { ...previous, isRead: true }
          : previous
      );
    } catch (err) {
      console.error("Message read update error:", err);
      setError("Could not mark this message as read.");
    } finally {
      setSavingRead(false);
    }
  }

  if (currentUser?.role !== "Admin") {
    return null;
  }

  const unreadCount = messages.filter(
    (message) => !message.isRead
  ).length;

  const visibleFields = (message) => {
    const fields = Array.isArray(message.changed_fields)
      ? message.changed_fields
      : [];

    const oldData = message.old_data || {};
    const newData = message.new_data || {};

    return fields
      .filter((field) =>
        !hiddenFields.some((hidden) =>
          String(field).toLowerCase().includes(hidden)
        )
      )
      .map((field) => ({
        name: field,
        before: oldData[field],
        after: newData[field],
      }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">
            Message Center
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            User activity and system change notifications
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="rounded-full bg-red-100 px-3 py-1 text-sm font-semibold text-red-700">
            {unreadCount} Unread
          </span>

          <button
            type="button"
            onClick={loadMessages}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border bg-white p-8 text-center text-slate-500">
          Loading messages...
        </div>
      ) : messages.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center text-slate-500">
          No activity messages available.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            {messages.map((message) => (
              <button
                type="button"
                key={message.id}
                onClick={() => openMessage(message)}
                className={`w-full rounded-xl border p-4 text-left transition hover:border-indigo-300 hover:shadow-sm ${
                  selectedMessage?.id === message.id
                    ? "border-indigo-400 bg-indigo-50"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800">
                      {message.actor_name || "Unknown User"}
                    </div>

                    <div className="mt-1 text-sm text-slate-600">
                      {formatLabel(message.action)} ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â{" "}
                      {formatLabel(message.table_name)}
                    </div>

                    <div className="mt-2 text-xs text-slate-500">
                      {new Date(message.created_at).toLocaleString("en-IN")}
                    </div>
                  </div>

                  {message.isRead ? (
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600">
                      Read
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-red-100 px-2 py-1 text-xs font-semibold text-red-700">
                      Unread
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>

          <div className="min-w-0">
            {selectedMessage ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-bold text-slate-800">
                    Activity Details
                  </h3>

                  <span className="text-xs text-slate-500">
                    {selectedMessage.isRead ? "Read" : "Unread"}
                  </span>
                </div>

                {String(selectedMessage.table_name || "").toLowerCase().endsWith("projects") && (
                  <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
                    <h4 className="font-bold text-indigo-900">
                      Project {selectedMessage.new_data?.project_no || selectedMessage.old_data?.project_no || ""}
                    </h4>
                    <div className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                      <p><strong>Customer:</strong> {selectedMessage.customerName || "Name unavailable"}</p>
                      <p><strong>Project No.:</strong> {selectedMessage.new_data?.project_no || selectedMessage.old_data?.project_no || "-"}</p>
                      <p><strong>Project Size:</strong> {selectedMessage.new_data?.project_size || selectedMessage.old_data?.project_size || "-"} kW</p>
                      <p><strong>Project Date:</strong> {(() => { const date = selectedMessage.new_data?.project_date || selectedMessage.old_data?.project_date; return date ? new Date(`${date}T00:00:00`).toLocaleDateString("en-IN") : "-"; })()}</p>
                      <p><strong>Project Value:</strong> {Number(selectedMessage.new_data?.total_amount ?? selectedMessage.old_data?.total_amount ?? 0).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p>
                      <p><strong>Current Status:</strong> {selectedMessage.new_data?.status || selectedMessage.old_data?.status || "-"}</p>
                    </div>
                  </div>
                )}
                <div className="mt-4 space-y-2 text-sm">
                  <p>
                    <strong>User:</strong>{" "}
                    {selectedMessage.actor_name || "Unknown"}
                  </p>
                  <p>
                    <strong>Username:</strong>{" "}
                    {selectedMessage.actor_username || "ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â"}
                  </p>
                  <p>
                    <strong>Action:</strong>{" "}
                    {selectedMessage.action}
                  </p>
                  <p>
                    <strong>Module:</strong>{" "}
                    {formatLabel(selectedMessage.table_name)}
                  </p>
                  <p className="break-all">
                    <strong>Record ID:</strong>{" "}
                    {selectedMessage.record_id || "ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â"}
                  </p>
                  <p>
                    <strong>Date:</strong>{" "}
                    {new Date(
                      selectedMessage.created_at
                    ).toLocaleString("en-IN")}
                  </p>
                </div>

                <div className="mt-5">
                  <h4 className="mb-3 font-bold text-slate-800">
                    Changed Fields
                  </h4>

                  {selectedMessage.action === "UPDATE" ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-100">
                          <tr>
                            <th className="p-2">Field</th>
                            <th className="p-2">Before</th>
                            <th className="p-2">After</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleFields(selectedMessage).map((field) => (
                            <tr
                              key={field.name}
                              className="border-b"
                            >
                              <td className="p-2 font-medium">
                                {formatLabel(field.name)}
                              </td>
                              <td className="p-2 break-all">
                                {formatValue(field.before)}
                              </td>
                              <td className="p-2 break-all">
                                {formatValue(field.after)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                      {selectedMessage.action === "INSERT"
                        ? "A new record was created."
                        : "A record was deleted."}
                    </p>
                  )}
                </div>

                {savingRead && (
                  <p className="mt-3 text-xs text-slate-500">
                    Updating read status...
                  </p>
                )}
              </div>
            ) : (
              <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                Select a message to view its details.
              </div>
            )}
          </div>
        </div>
      )}

      {messages.length === 500 && (
        <p className="text-xs text-slate-500">
          Showing the latest 500 activity records.
        </p>
      )}
    </div>
  );
}
