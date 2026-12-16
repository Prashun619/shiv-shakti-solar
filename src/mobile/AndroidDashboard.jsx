import {
  Users,
  FolderKanban,
  IndianRupee,
  Wallet,
  Clock3,
  CircleCheckBig,
  AlertTriangle,
  TrendingUp,
  Sun,
  MapPin,
  CalendarDays,
  ArrowUpRight,
  Activity,
  Receipt,
  Building2,
} from "lucide-react";

import { Bar, Doughnut, Line } from "react-chartjs-2";

const money = (value, formatIndianAmount) =>
  `₹ ${formatIndianAmount(value)}`;

const shortDate = (value) => {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const chartCard =
  "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";

export default function AndroidDashboard({
  stats,
  recentCustomers,
  recentProjects,
  dashboardCharts,
  currentDate,
  currentTime,
  formatIndianAmount,
}) {
  const kpis = [
    {
      title: "Customers",
      value: stats.customers,
      icon: Users,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      title: "Projects",
      value: stats.projects,
      icon: FolderKanban,
      color: "text-violet-600",
      bg: "bg-violet-50",
    },
    {
      title: "Completed",
      value: stats.completed,
      icon: CircleCheckBig,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      title: "Pending",
      value: stats.pendingProjects,
      icon: AlertTriangle,
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
    {
      title: "Project Value",
      value: money(stats.projectValue, formatIndianAmount),
      icon: IndianRupee,
      color: "text-indigo-600",
      bg: "bg-indigo-50",
    },
    {
      title: "Received",
      value: money(stats.received, formatIndianAmount),
      icon: Wallet,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      title: "Pending Amount",
      value: money(stats.pending, formatIndianAmount),
      icon: Clock3,
      color: "text-rose-600",
      bg: "bg-rose-50",
    },
    {
      title: "Profit",
      value: money(stats.profit, formatIndianAmount),
      icon: TrendingUp,
      color: "text-green-600",
      bg: "bg-green-50",
    },
  ];

  const financeItems = [
    {
      title: "Customer Payment",
      value: stats.customerPayment,
      icon: IndianRupee,
      color: "text-emerald-700",
      bg: "bg-emerald-50",
    },
    {
      title: "Plant Cost",
      value: stats.plantCost,
      icon: Sun,
      color: "text-cyan-700",
      bg: "bg-cyan-50",
    },
    {
      title: "Dealer Payment",
      value: stats.dealerPayment,
      icon: Wallet,
      color: "text-rose-700",
      bg: "bg-rose-50",
    },
    {
      title: "Expense",
      value: stats.expense,
      icon: Receipt,
      color: "text-orange-700",
      bg: "bg-orange-50",
    },
    {
      title: "Investment",
      value: stats.investment,
      icon: Building2,
      color: "text-purple-700",
      bg: "bg-purple-50",
    },
  ];

  const chartLabels = dashboardCharts.labels || [];
  const projectStatus = dashboardCharts.status || [0, 0];

  const chartTooltip = {
    callbacks: {
      label: (context) =>
        `${context.dataset.label || context.label}: ₹ ${Number(
          context.raw || 0
        ).toLocaleString("en-IN")}`,
    },
  };

  const revenueOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: chartTooltip,
    },
    scales: {
      x: {
        grid: { display: false },
      },
      y: {
        beginAtZero: true,
        ticks: {
          callback: (value) =>
            Number(value).toLocaleString("en-IN"),
        },
      },
    },
  };

  const growthOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
    },
    scales: {
      x: {
        grid: { display: false },
      },
      y: {
        beginAtZero: true,
        ticks: { precision: 0 },
      },
    },
  };

  const statusOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "72%",
    plugins: {
      legend: { display: false },
    },
  };

  const financialOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "65%",
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          boxWidth: 10,
          padding: 12,
          font: { size: 10 },
        },
      },
      tooltip: chartTooltip,
    },
  };

  return (
    <div className="space-y-4 pb-5 text-slate-800">

      {/* WELCOME HEADER */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-4 text-white shadow-lg">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-300">
              Renewable Energy Management
            </p>
            <h1 className="mt-1 text-xl font-black tracking-tight">
              Dashboard
            </h1>
            <p className="mt-1 text-xs text-slate-300">
              Your business at a glance
            </p>
          </div>

          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white p-2">
            <img
              src="/logo.png"
              alt="Shiv Shakti Solar"
              className="h-full w-full object-contain"
            />
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/10 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-green-400" />
            <span className="text-xs font-semibold text-green-300">
              System Online
            </span>
          </div>

          <div className="text-right">
            <p className="text-[10px] text-slate-300">
              {currentDate}
            </p>
            <p className="text-sm font-bold tabular-nums">
              {currentTime}
            </p>
          </div>
        </div>
      </section>

      {/* PROJECT VALUE OVERVIEW */}
      <section className="rounded-2xl bg-gradient-to-r from-blue-700 to-indigo-800 p-4 text-white shadow-md">
        <p className="text-xs font-semibold text-blue-100">
          TOTAL PROJECT VALUE
        </p>

        <h2 className="mt-1 text-2xl font-black tracking-tight">
          {money(stats.projectValue, formatIndianAmount)}
        </h2>

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/20 pt-3">
          <div>
            <p className="text-[10px] text-blue-100">Received</p>
            <p className="mt-1 text-sm font-bold">
              {money(stats.received, formatIndianAmount)}
            </p>
          </div>

          <div className="border-l border-white/20 pl-3">
            <p className="text-[10px] text-blue-100">Outstanding</p>
            <p className="mt-1 text-sm font-bold">
              {money(stats.pending, formatIndianAmount)}
            </p>
          </div>
        </div>
      </section>

      {/* KPI CARDS */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-slate-900">
            Business Overview
          </h2>
          <Activity size={18} className="text-emerald-600" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          {kpis.map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.title}
                className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"
              >
                <div className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl ${item.bg} ${item.color}`}>
                  <Icon size={19} strokeWidth={2.2} />
                </div>

                <p className="text-[11px] font-semibold text-slate-500">
                  {item.title}
                </p>

                <p className="mt-1 break-words text-lg font-black leading-tight text-slate-900">
                  {item.value}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* FINANCE SUMMARY */}
      <section>
        <div className="mb-3">
          <h2 className="text-base font-extrabold text-slate-900">
            Finance Summary
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Overall financial overview
          </p>
        </div>

        <div className="space-y-2">
          {financeItems.map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.title}
                className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
              >
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.bg} ${item.color}`}>
                  <Icon size={19} />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-600">
                    {item.title}
                  </p>
                  <p className={`mt-1 break-words text-base font-black ${item.color}`}>
                    {money(item.value, formatIndianAmount)}
                  </p>
                </div>

                <ArrowUpRight size={17} className="shrink-0 text-slate-300" />
              </div>
            );
          })}
        </div>
      </section>

      {/* MONTHLY REVENUE */}
      <section className={chartCard}>
        <h2 className="text-sm font-extrabold text-slate-900">
          Monthly Revenue
        </h2>
        <p className="mb-4 mt-1 text-[11px] text-slate-500">
          Customer payment collections
        </p>

        <div className="h-56">
          <Bar
            data={{
              labels: chartLabels,
              datasets: [{
                label: "Revenue",
                data: dashboardCharts.revenue || [],
                backgroundColor: "#2563eb",
                borderRadius: 6,
              }],
            }}
            options={revenueOptions}
          />
        </div>
      </section>

      {/* PROJECT STATUS */}
      <section className={chartCard}>
        <h2 className="text-sm font-extrabold text-slate-900">
          Project Status
        </h2>
        <p className="mb-2 mt-1 text-[11px] text-slate-500">
          Completed and pending projects
        </p>

        <div className="relative mx-auto h-52 max-w-[240px]">
          <Doughnut
            data={{
              labels: ["Completed", "Pending"],
              datasets: [{
                data: projectStatus,
                backgroundColor: ["#16a34a", "#f59e0b"],
                borderWidth: 3,
                borderColor: "#ffffff",
              }],
            }}
            options={statusOptions}
          />

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[11px] text-slate-500">
              Total Projects
            </span>
            <span className="text-3xl font-black text-slate-900">
              {stats.projects}
            </span>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
          <div>
            <p className="text-[11px] text-emerald-700">Completed</p>
            <p className="text-lg font-black text-emerald-700">
              {projectStatus[0] || 0}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-amber-700">Pending</p>
            <p className="text-lg font-black text-amber-700">
              {projectStatus[1] || 0}
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
          <span className="text-xs font-semibold text-slate-600">
            Installed Capacity
          </span>
          <span className="text-sm font-black text-slate-900">
            {Number(dashboardCharts.capacity || 0).toFixed(1)} kW
          </span>
        </div>
      </section>

      {/* MONTHLY PROJECT GROWTH */}
      <section className={chartCard}>
        <h2 className="text-sm font-extrabold text-slate-900">
          Monthly Project Growth
        </h2>
        <p className="mb-4 mt-1 text-[11px] text-slate-500">
          Projects created each month
        </p>

        <div className="h-56">
          <Line
            data={{
              labels: chartLabels,
              datasets: [{
                label: "New Projects",
                data: dashboardCharts.projects || [],
                borderColor: "#7c3aed",
                backgroundColor: "rgba(124,58,237,0.12)",
                fill: true,
                tension: 0.35,
                pointRadius: 3,
              }],
            }}
            options={growthOptions}
          />
        </div>
      </section>

      {/* FINANCIAL BREAKDOWN */}
      <section className={chartCard}>
        <h2 className="text-sm font-extrabold text-slate-900">
          Financial Breakdown
        </h2>
        <p className="mb-3 mt-1 text-[11px] text-slate-500">
          Payments, expenses and investments
        </p>

        <div className="h-64">
          <Doughnut
            data={{
              labels: [
                "Customer Payments",
                "Dealer Payments",
                "Expenses",
                "Investments",
                "Plant Cost",
              ],
              datasets: [{
                data: [
                  Math.max(0, Number(stats.customerPayment) || 0),
                  Math.max(0, Number(stats.dealerPayment) || 0),
                  Math.max(0, Number(stats.expense) || 0),
                  Math.max(0, Number(stats.investment) || 0),
                  Math.max(0, Number(stats.plantCost) || 0),
                ],
                backgroundColor: [
                  "#2563eb",
                  "#0d9488",
                  "#ef4444",
                  "#9333ea",
                  "#f59e0b",
                ],
                borderWidth: 2,
                borderColor: "#ffffff",
              }],
            }}
            options={financialOptions}
          />
        </div>
      </section>

      {/* RECENT CUSTOMERS */}
      <section className={chartCard}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900">
            Recent Customers
          </h2>
          <Users size={18} className="text-blue-600" />
        </div>

        {recentCustomers.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400">
            No recent customers
          </p>
        ) : (
          <div className="space-y-3">
            {recentCustomers.map((customer, index) => (
              <div
                key={customer.id || `${customer.customer_name}-${index}`}
                className="flex min-w-0 items-center gap-3"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-blue-700">
                  {(customer.customer_name || "C").trim().charAt(0).toUpperCase()}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-slate-800">
                    {customer.customer_name || "Customer"}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-slate-500">
                    <MapPin size={11} />
                    {customer.location || "Location not available"}
                  </p>
                </div>

                <span className="shrink-0 text-[10px] font-semibold text-slate-500">
                  {customer.plant_size || "-"}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* RECENT PROJECTS */}
      <section className={chartCard}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900">
            Recent Projects
          </h2>
          <FolderKanban size={18} className="text-violet-600" />
        </div>

        {recentProjects.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400">
            No recent projects
          </p>
        ) : (
          <div className="space-y-3">
            {recentProjects.map((project, index) => (
              <div
                key={project.id || `${project.project_no || "project"}-${index}`}
                className="rounded-xl border border-slate-100 bg-slate-50 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900">
                      {project.project_no ||
                        project.project_number ||
                        project.project_name ||
                        `Project ${index + 1}`}
                    </p>
                    <p className="mt-1 truncate text-[11px] text-slate-600">
                      {project.customer_name || "Customer not available"}
                    </p>
                  </div>

                  <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ${
                    project.status === "Completed"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-700"
                  }`}>
                    {project.status || "Status unavailable"}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
                  <span className="flex items-center gap-1 text-[10px] text-slate-500">
                    <CalendarDays size={11} />
                    {shortDate(project.project_date)}
                  </span>

                  <span className="text-[10px] font-semibold text-slate-700">
                    {project.project_size
                      ? `${project.project_size} kW`
                      : ""}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

    </div>
  );
}