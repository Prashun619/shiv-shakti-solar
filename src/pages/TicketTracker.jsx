import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";

const initialForm = {
  customer_name: "",
  consumer_no: "",
  ticket_no: "",
  creation_date: new Date().toLocaleDateString("en-CA"),
  description: "Account verification pending",
  status: "Pending",
  closing_date: "",
};

export default function TicketTracker() {
  const [tickets, setTickets] = useState([]);
  const [pendingCustomers, setPendingCustomers] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadTickets = async () => {
    setLoading(true);
    setError("");

    const { data, error: fetchError } = await supabase
      .from("ticket_tracker")
      .select("*")
      .order("created_at", { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      setTickets([]);
    } else {
      setTickets(data || []);
    }

    setLoading(false);
  };

  const loadPendingCustomers = async () => {
    const { data, error: customerError } = await supabase
      .from("used_inventory")
      .select(`
        customer_id,
        customers!customer_id (
          id,
          customer_name
        )
      `)
      .eq("subsidy_status", "Pending");

    if (customerError) {
      setError(customerError.message);
      setPendingCustomers([]);
      return;
    }

    const uniqueCustomers = [];
    const seenNames = new Set();

    (data || []).forEach((record) => {
      const customer = record.customers;
      const name = customer?.customer_name?.trim();

      if (name && !seenNames.has(name.toLowerCase())) {
        seenNames.add(name.toLowerCase());
        uniqueCustomers.push({
          id: customer.id,
          customer_name: name,
        });
      }
    });

    uniqueCustomers.sort((a, b) =>
      a.customer_name.localeCompare(b.customer_name)
    );

    setPendingCustomers(uniqueCustomers);
  };

  useEffect(() => {
    loadTickets();
    loadPendingCustomers();
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
      ...(name === "status" && value !== "Closed"
        ? { closing_date: "" }
        : {}),
    }));
  };

  const resetForm = () => {
    setForm(initialForm);
    setEditingId(null);
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (
      !form.customer_name.trim() ||
      !form.consumer_no.trim() ||
      !form.ticket_no.trim() ||
      !form.creation_date
    ) {
      setError("Please fill in all required fields.");
      return;
    }

    if (form.status === "Closed" && !form.closing_date) {
      setError("Please select the Ticket Closing Date.");
      return;
    }

    setSaving(true);

    const payload = {
      customer_name: form.customer_name.trim(),
      consumer_no: form.consumer_no.trim(),
      ticket_no: form.ticket_no.trim(),
      creation_date: form.creation_date,
      description: form.description,
      status: form.status,
      closing_date: form.status === "Closed" ? form.closing_date : null,
      updated_at: new Date().toISOString(),
    };

    const result = editingId
      ? await supabase
          .from("ticket_tracker")
          .update(payload)
          .eq("id", editingId)
      : await supabase
          .from("ticket_tracker")
          .insert([payload]);

    if (result.error) {
      setError(result.error.message);
      setSaving(false);
      return;
    }

    resetForm();
    await loadTickets();
    setSaving(false);
  };

  const handleEdit = (ticket) => {
    setEditingId(ticket.id);

    setForm({
      customer_name: ticket.customer_name || "",
      consumer_no: ticket.consumer_no || "",
      ticket_no: ticket.ticket_no || "",
      creation_date: ticket.creation_date || "",
      description: ticket.description || "Account verification pending",
      status: ticket.status || "Pending",
      closing_date: ticket.closing_date || "",
    });

    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (ticket) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete ticket ${ticket.ticket_no}?`
    );

    if (!confirmed) return;

    setError("");

    const { error: deleteError } = await supabase
      .from("ticket_tracker")
      .delete()
      .eq("id", ticket.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    if (editingId === ticket.id) {
      resetForm();
    }

    await loadTickets();
  };

  return (
    <div className="space-y-6 min-w-0">
      <div className="rounded-2xl bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 p-6 shadow-lg sm:p-8">
        <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
          Ticket Tracker
        </h1>
        <p className="mt-2 text-sm text-white/90">
          Create and manage customer tickets.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="mb-5 text-xl font-bold text-slate-800">
          {editingId ? "Edit Ticket" : "Create New Ticket"}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Customer Name *
              </label>
              <select
                name="customer_name"
                value={form.customer_name}
                onChange={handleChange}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                <option value="">Select Customer</option>

                {editingId &&
                  form.customer_name &&
                  !pendingCustomers.some(
                    (customer) => customer.customer_name === form.customer_name
                  ) && (
                    <option value={form.customer_name}>
                      {form.customer_name} (Existing Ticket)
                    </option>
                  )}

                {pendingCustomers.map((customer) => (
                  <option
                    key={customer.id}
                    value={customer.customer_name}
                  >
                    {customer.customer_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Consumer No. *
              </label>
              <input
                type="text"
                name="consumer_no"
                value={form.consumer_no}
                onChange={handleChange}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                placeholder="Enter consumer number"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Ticket No. *
              </label>
              <input
                type="text"
                name="ticket_no"
                value={form.ticket_no}
                onChange={handleChange}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                placeholder="Enter ticket number manually"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Creation Date *
              </label>
              <input
                type="date"
                name="creation_date"
                value={form.creation_date}
                onChange={handleChange}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Description
              </label>
              <select
                name="description"
                value={form.description}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                <option value="Account verification pending">
                  Account verification pending
                </option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Status
              </label>
              <select
                name="status"
                value={form.status}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                <option value="Pending">Pending</option>
                <option value="Closed">Closed</option>
              </select>
            </div>

            {form.status === "Closed" && (
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Ticket Closing Date *
                </label>
                <input
                  type="date"
                  name="closing_date"
                  value={form.closing_date}
                  onChange={handleChange}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-6 py-2.5 font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : editingId
                  ? "Update Ticket"
                  : "Save Ticket"}
            </button>

            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-300 bg-white px-6 py-2.5 font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-blue-700 via-indigo-600 to-purple-600 px-4 py-4 sm:px-6">
          <h2 className="text-lg font-bold text-white sm:text-xl">
            Ticket Records
          </h2>
          <span className="rounded-full bg-white px-3 py-1 text-sm font-bold text-blue-800">
            Total: {tickets.length}
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-slate-500">
            Loading tickets...
          </div>
        ) : tickets.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            No tickets found. Create your first ticket above.
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-center text-sm">
                <thead>
                  <tr className="bg-sky-100 text-slate-800">
                    <th className="border border-black px-3 py-3 font-bold">Ticket No.</th>
                    <th className="border border-black px-3 py-3 font-bold">Customer Name</th>
                    <th className="border border-black px-3 py-3 font-bold">Consumer No.</th>
                    <th className="border border-black px-3 py-3 font-bold">Creation Date</th>
                    <th className="border border-black px-3 py-3 font-bold">Status</th>
                    <th className="border border-black px-3 py-3 font-bold">Closing Date</th>
                    <th className="border border-black px-3 py-3 font-bold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.map((ticket) => (
                    <tr key={ticket.id} className="hover:bg-slate-50">
                      <td className="border border-black px-3 py-3 font-semibold">{ticket.ticket_no}</td>
                      <td className="border border-black px-3 py-3">{ticket.customer_name}</td>
                      <td className="border border-black px-3 py-3">{ticket.consumer_no}</td>
                      <td className="border border-black px-3 py-3">{ticket.creation_date}</td>
                      <td className="border border-black px-3 py-3">
                        <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                          ticket.status === "Closed"
                            ? "bg-green-100 text-green-800"
                            : "bg-amber-100 text-amber-800"
                        }`}>
                          {ticket.status}
                        </span>
                      </td>
                      <td className="border border-black px-3 py-3">
                        {ticket.closing_date || "-"}
                      </td>
                      <td className="border border-black px-3 py-3">
                        <div className="flex justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleEdit(ticket)}
                            className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(ticket)}
                            className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 p-3 md:hidden">
              {tickets.map((ticket) => (
                <div key={ticket.id} className="overflow-hidden rounded-lg border border-black">
                  <div className="grid grid-cols-2 text-center text-sm">
                    <div className="border-b border-r border-black bg-sky-100 p-2 font-bold">Ticket No.</div>
                    <div className="border-b border-black p-2 font-semibold">{ticket.ticket_no}</div>
                    <div className="border-b border-r border-black bg-sky-100 p-2 font-bold">Customer Name</div>
                    <div className="break-words border-b border-black p-2">{ticket.customer_name}</div>
                    <div className="border-b border-r border-black bg-sky-100 p-2 font-bold">Consumer No.</div>
                    <div className="border-b border-black p-2">{ticket.consumer_no}</div>
                    <div className="border-b border-r border-black bg-sky-100 p-2 font-bold">Creation Date</div>
                    <div className="border-b border-black p-2">{ticket.creation_date}</div>
                    <div className="border-r border-black bg-sky-100 p-2 font-bold">Status</div>
                    <div className="p-2">
                      <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                        ticket.status === "Closed"
                          ? "bg-green-100 text-green-800"
                          : "bg-amber-100 text-amber-800"
                      }`}>
                        {ticket.status}
                      </span>
                    </div>
                    <div className="border-t border-r border-black bg-sky-100 p-2 font-bold">Closing Date</div>
                    <div className="border-t border-black p-2">{ticket.closing_date || "-"}</div>
                  </div>
                  <div className="flex justify-center gap-3 border-t border-black bg-slate-50 p-3">
                    <button
                      type="button"
                      onClick={() => handleEdit(ticket)}
                      className="rounded-md bg-blue-600 px-5 py-2 text-sm font-semibold text-white"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ticket)}
                      className="rounded-md bg-red-600 px-5 py-2 text-sm font-semibold text-white"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}



