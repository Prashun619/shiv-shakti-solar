import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import { Capacitor } from "@capacitor/core";
import AndroidDashboard from "../mobile/AndroidDashboard";

import {
  Users,
  FolderKanban,
  IndianRupee,
  Wallet,
  Clock3,
  CircleCheckBig,
  AlertTriangle,
  TrendingUp,
  UserRound,
} from "lucide-react";

import {
  KpiCard,
} from "../components/ui";

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";

import { Bar, Doughnut, Line } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler
);

export default function Dashboard({ currentUser }) {
  const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

  const [stats, setStats] = useState({
    customers: 0,
    projects: 0,
    projectValue: 0,
    received: 0,
    pending: 0,
    completed: 0,
    pendingProjects: 0,

    /* OLD FINANCE VALUES */
    income: 0,
    expenses: 0,
    balance: 0,
    profit: 0,

    /* NEW FINANCE SUMMARY */
    customerPayment: 0,
    dealerPayment: 0,
    expense: 0,
    investment: 0,
    plantCost: 0,
  });

  const [recentCustomers, setRecentCustomers] = useState([]);
  const [recentProjects, setRecentProjects] = useState([]);
  const [currentTime, setCurrentTime] = useState("");

  const [dashboardCharts, setDashboardCharts] = useState({
    labels: [],
    revenue: [],
    projects: [],
    status: [0, 0],
    capacity: 0,
  });

  /* =====================================================
     AUTH TEST
  ====================================================== */

  useEffect(() => {

    async function testAuth() {

      const { data, error } =
        await supabase.rpc("who_am_i");

      console.log("WHO AM I:", data);
      console.log("ERROR:", error);

      const {
        data: {
          user: authUser,
        },
      } = await supabase.auth.getUser();

      console.log(
        "AUTH USER ID:",
        authUser?.id
      );

      console.log(
        "AUTH USER EMAIL:",
        authUser?.email
      );

    }

    testAuth();

  }, []);

  /* =====================================================
     CLOCK
  ====================================================== */

  useEffect(() => {

    const updateClock = () => {

      const now = new Date();

      setCurrentTime(
        now.toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
      );

    };

    updateClock();

    const timer = setInterval(
      updateClock,
      1000
    );

    return () =>
      clearInterval(timer);

  }, []);

  const currentDate =
    new Date().toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });

  /* =====================================================
     LOAD DASHBOARD
  ====================================================== */

  useEffect(() => {
    loadDashboard();
  }, []);

  async function loadDashboard() {

    try {

      const [
        customerResult,
        projectResult,
        recentCustomerResult,
        financeResult,
        usedInventoryResult,
        paymentResult,
      ] = await Promise.all([

        /* CUSTOMERS */

        supabase
          .from("customers")
          .select("id", {
            count: "exact",
          }),

        /* PROJECTS */

        supabase
          .from("projects")
          .select("*"),

        /* RECENT CUSTOMERS */

        supabase
          .from("customers")
          .select(
            "customer_name, location, plant_size"
          )
          .order("id", {
            ascending: false,
          })
          .limit(5),

        /* BILLING / FINANCE */

        supabase
          .from("billing")
          .select("*"),

        /* PLANT COST */

        supabase
          .from("used_inventory")
          .select(
            "project_no,total_plant_cost,plant_installation"
          ),

        /* CUSTOMER PAYMENTS */

        supabase
          .from("payments")
          .select("*"),

      ]);

      /* =================================================
         PROJECT CALCULATIONS
      ================================================== */

      const projectList =
        projectResult.data || [];

      const totalProjects =
        projectList.length;

      const totalValue =
        projectList.reduce(
          (sum, p) =>
            sum +
            Number(
              p.total_amount || 0
            ),
          0
        );

      const totalReceived =
        projectList.reduce(
          (sum, p) =>
            sum +
            Number(
              p.received || 0
            ),
          0
        );

      const totalPending =
        projectList.reduce(
          (sum, p) =>
            sum +
            Number(
              p.remaining || 0
            ),
          0
        );

      const completedProjects =
        projectList.filter(
          (p) =>
            p.status === "Completed"
        ).length;

      const pendingProjects =
        projectList.filter(
          (p) =>
            p.status === "Pending"
        ).length;

      /* =================================================
         FINANCE DATA
      ================================================== */

      const billingList =
        financeResult.data || [];

      const paymentList =
        paymentResult.data || [];

      // MONTHLY DASHBOARD CHART DATA
      const monthKeys = [];
      const monthLabels = [];
      const today = new Date();

      for (let i = 5; i >= 0; i--) {
        const date = new Date(
          today.getFullYear(),
          today.getMonth() - i,
          1
        );

        monthKeys.push(
          date.getFullYear() + "-" +
          String(date.getMonth() + 1).padStart(2, "0")
        );

        monthLabels.push(
          date.toLocaleString("en-IN", {
            month: "short",
            year: "2-digit",
          })
        );
      }

      const revenueByMonth = Object.fromEntries(
        monthKeys.map((key) => [key, 0])
      );

      const projectsByMonth = Object.fromEntries(
        monthKeys.map((key) => [key, 0])
      );

      // Match the existing Finance Summary investment exclusions
      paymentList.forEach((item) => {
        const sourceType = String(item?.source_type || "")
          .trim()
          .toLowerCase();

        const transactionType = String(
          item?.transaction_type ||
          item?.type ||
          item?.payment_type ||
          item?.category ||
          item?.source_type ||
          ""
        ).trim().toLowerCase();

        if (
          sourceType === "investment" ||
          transactionType === "investment"
        ) return;

        if (!item.payment_date) return;

        const date = new Date(item.payment_date);
        if (Number.isNaN(date.getTime())) return;

        const key =
          date.getFullYear() + "-" +
          String(date.getMonth() + 1).padStart(2, "0");

        if (Object.prototype.hasOwnProperty.call(revenueByMonth, key)) {
          revenueByMonth[key] += Number(
            item?.amount ??
            item?.payment_amount ??
            item?.total_amount ??
            0
          );
        }
      });

      projectList.forEach((project) => {
        if (!project.project_date) return;

        const date = new Date(project.project_date);
        if (Number.isNaN(date.getTime())) return;

        const key =
          date.getFullYear() + "-" +
          String(date.getMonth() + 1).padStart(2, "0");

        if (Object.prototype.hasOwnProperty.call(projectsByMonth, key)) {
          projectsByMonth[key] += 1;
        }
      });

      const installedCapacity =
        projectList
          .filter(
            (p) => p.status === "Completed"
          )
          .reduce(
            (sum, p) =>
              sum + Number(p.project_size || 0),
            0
          );

      const projectStatusCounts = [
        completedProjects,
        pendingProjects,
      ];

      setDashboardCharts({
        labels: monthLabels,
        revenue: monthKeys.map((key) => revenueByMonth[key]),
        projects: monthKeys.map((key) => projectsByMonth[key]),
        status: projectStatusCounts,
        capacity: installedCapacity,
      });

      /* =================================================
         HELPERS
      ================================================== */

      const amountOf = (item) =>
        Number(
          item?.amount ??
          item?.payment_amount ??
          item?.total_amount ??
          0
        );

      const normalize = (value) =>
        String(value || "")
          .trim()
          .toLowerCase();

      /* =================================================
         INVESTOR CHECK
      ================================================== */

      const investorNames = [
        "shubhendu",
        "vipin",
        "prashun",
        "saurabh",
      ];

      const isInvestor = (value) => {

        const name =
          normalize(value);

        return investorNames.some(
          (investor) =>
            name.includes(investor)
        );

      };

      /* =================================================
         TRANSACTION TYPE
      ================================================== */

      const getTransactionType = (
        item
      ) => {

        return normalize(
          item?.transaction_type ||
          item?.type ||
          item?.payment_type ||
          item?.category ||
          item?.source_type ||
          ""
        );

      };

      /* =================================================
         CUSTOMER PAYMENT
      ================================================== */

      let totalCustomerPayment = 0;

      paymentList.forEach(
        (item) => {

          const sourceType =
            normalize(
              item?.source_type
            );

          const transactionType =
            getTransactionType(item);

          /*
           * Investment-paid transactions
           * must NOT become customer payment.
           */

          if (
            sourceType ===
            "investment"
          ) {
            return;
          }

          if (
            transactionType ===
            "investment"
          ) {
            return;
          }

          totalCustomerPayment +=
            amountOf(item);

        }
      );

      /* =================================================
         FINANCE CLASSIFICATION
      ================================================== */

      let totalDealerPayment = 0;
      let totalNormalExpense = 0;
      let totalInvestment = 0;

      billingList.forEach((item) => {
        const type = normalize(item?.type);
        const sourceType = normalize(item?.source_type);
        const paidBy = normalize(item?.paid_by);
        const remarks = normalize(item?.remarks);
        const company = normalize(item?.company);
        const amount = Number(item?.amount || 0);

        const financeInvestorNames = [
          "prashun dixit",
          "shubhendu dixit",
          "vipin saxena",
        ];

        const isFinanceInvestor = (value) =>
          financeInvestorNames.includes(normalize(value));

        // Customer payments are counted separately.
        if (
          sourceType === "customer payment" ||
          sourceType === "customer_payment"
        ) {
          return;
        }

        // Dealer Payment: include all dealer payments,
        // including payments made by investors.
        const isDealerPayment =
          type === "dealer payment" ||
          sourceType === "dealer payment" ||
          company === "dealer payment" ||
          remarks.includes("dealer payment");

        if (isDealerPayment) {
          totalDealerPayment += amount;
        }

        // Expense: mirror Finance Ledger classification.
        const isVendorPayment =
          type === "vendor payment" ||
          sourceType === "vendor payment" ||
          remarks.includes("vendor payment");

        if (!isDealerPayment && !isVendorPayment) {
          const investorPaid = isFinanceInvestor(paidBy);

          const isMiscellaneous =
            type === "miscellaneous" ||
            sourceType === "miscellaneous" ||
            company === "miscellaneous" ||
            remarks.includes("miscellaneous");

          const isInvestorMiscellaneous =
            investorPaid && isMiscellaneous;

          const isExpenseInvestment =
            sourceType === "investment" &&
            (type === "expense" || type === "expense investment");

          const isInvestorExpense =
            investorPaid && type === "expense";

          const isNormalExpense =
            type === "expense" ||
            type === "miscellaneous" ||
            type === "installation charges" ||
            type === "je charge" ||
            type === "agreement charges";

          if (
            isInvestorMiscellaneous ||
            isExpenseInvestment ||
            isInvestorExpense ||
            isNormalExpense
          ) {
            totalNormalExpense += amount;
          }
        }

        // Investment: mirror Finance Ledger classification.
        const isInvestmentDealerOrVendor =
          isDealerPayment || isVendorPayment;

        let isInvestment = false;

        if (isInvestmentDealerOrVendor) {
          isInvestment = isFinanceInvestor(paidBy);
        } else if (sourceType === "investment") {
          isInvestment = true;
        } else {
          const isMiscellaneous =
            type === "miscellaneous" ||
            sourceType === "miscellaneous" ||
            company === "miscellaneous" ||
            remarks.includes("miscellaneous");

          if (isMiscellaneous && isFinanceInvestor(paidBy)) {
            isInvestment = true;
          }

          if (
            type === "expense" &&
            financeInvestorNames.includes(paidBy)
          ) {
            isInvestment = true;
          }
        }

        if (isInvestment) {
          const isPaymentToInvestor =
            remarks.startsWith("payment to investor") ||
            company === "payment to investor";

          totalInvestment += isPaymentToInvestor
            ? -amount
            : amount;
        }
      });
      /* =================================================
         PLANT COST
      ================================================== */

      const usedInventoryList =
        usedInventoryResult.data || [];

      const totalPlantCost =
        usedInventoryList.reduce(
          (sum, item) =>
            sum +
            Number(
              item?.total_plant_cost ||
              0
            ),
          0
        );

      /* =================================================
         FINANCE TOTALS
      ================================================== */

      const totalIncome =
        totalCustomerPayment +
        totalInvestment;

      const totalExpenses =
        totalNormalExpense +
        totalDealerPayment;

      const netBalance =
        totalIncome -
        totalExpenses;

      /* =================================================
         TOTAL PROJECT PROFIT
      ================================================== */

            console.log("DASHBOARD PROFIT DIAGNOSTIC RUNNING", {
        projects: projectList.length,
        inventoryRows: usedInventoryList.length,
        paymentRows: paymentList.length,
      });

      console.table(
        projectList.map((project) => {
          const completedPlantRows = usedInventoryList.filter(
            (item) =>
              item.project_no === project.project_no &&
              String(item.plant_installation || "")
                .trim()
                .toLowerCase() === "completed"
          );

          const hasPaymentHistory = paymentList.some(
            (payment) => payment.project_id === project.id
          );

          const plantCost = completedPlantRows.reduce(
            (sum, item) => sum + Number(item.total_plant_cost || 0),
            0
          );

          return {
            project_no: project.project_no,
            project_value: project.total_amount,
            completed_rows: completedPlantRows.length,
            plant_cost: plantCost,
            has_payment_history: hasPaymentHistory,
            included_in_profit:
              hasPaymentHistory && completedPlantRows.length > 0,
          };
        })
      );

      const profit = projectList.reduce((sum, project) => {
        const completedPlantRows = usedInventoryList.filter(
          (item) =>
            item.project_no === project.project_no &&
            String(item.plant_installation || "")
              .trim()
              .toLowerCase() === "completed"
        );

        const hasPaymentHistory = paymentList.some(
          (payment) => payment.project_id === project.id
        );

        if (!hasPaymentHistory || completedPlantRows.length === 0) {
          return sum;
        }

        const plantCost = completedPlantRows.reduce(
          (cost, item) => cost + Number(item.total_plant_cost || 0),
          0
        );

        return sum + Number(project.total_amount || 0) - plantCost;
      }, 0);
      /* =================================================
         UPDATE STATS
      ================================================== */

      setStats({

        customers:
          customerResult.count || 0,

        projects:
          totalProjects,

        projectValue:
          totalValue,

        received:
          totalReceived,

        pending:
          totalPending,

        completed:
          completedProjects,

        pendingProjects,

        /* OLD */

        income:
          totalIncome,

        expenses:
          totalExpenses,

        balance:
          netBalance,

        profit,

        /* NEW FINANCE SUMMARY */

        customerPayment:
          totalCustomerPayment,

        dealerPayment:
          totalDealerPayment,

        expense:
          totalNormalExpense,

        investment:
          totalInvestment,

        plantCost:
          totalPlantCost,

      });

      /* =================================================
         RECENT CUSTOMERS
      ================================================== */

      setRecentCustomers(
        recentCustomerResult.data || []
      );

      /* =================================================
         RECENT PROJECTS
      ================================================== */

      await loadRecentProjects(
        projectList
      );

    } catch (err) {

      console.error(
        "Dashboard load error:",
        err
      );

    }

  }

  /* =====================================================
     RECENT PROJECTS
  ====================================================== */

  async function loadRecentProjects(
    projectList = null
  ) {

    try {

      let projects =
        projectList;

      if (!projects) {

        const { data } =
          await supabase
            .from("projects")
            .select("*")
            .order(
              "project_date",
              {
                ascending: false,
              }
            )
            .limit(5);

        projects =
          data || [];

      }

      const { data: customers } =
        await supabase
          .from("customers")
          .select(
            "id, customer_name"
          );

      const customerMap = {};

      (customers || []).forEach(
        (c) => {

          customerMap[c.id] =
            c.customer_name;

        }
      );

      const formatted =
        projects
          .sort(
            (a, b) =>
              new Date(
                b.project_date
              ) -
              new Date(
                a.project_date
              )
          )
          .slice(0, 5)
          .map(
            (p) => ({

              ...p,

              customer_name:
                customerMap[
                  p.customer_id
                ] || "-",

            })
          );

      setRecentProjects(
        formatted
      );

    } catch (err) {

      console.error(err);

    }

  }

  /* =====================================================
     FORMAT MONEY
  ====================================================== */

  const formatIndianAmount =
    (value) =>
      Number(
        value || 0
      ).toLocaleString(
        "en-IN"
      );

  /* =====================================================
     RETURN
  ====================================================== */

  if (isAndroid) {
    return (
      <AndroidDashboard
        stats={stats}
        recentCustomers={recentCustomers}
        recentProjects={recentProjects}
        dashboardCharts={dashboardCharts}
        currentDate={currentDate}
        currentTime={currentTime}
        formatIndianAmount={formatIndianAmount}
      />
    );
  }
  return (

    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-purple-50 p-6 text-slate-800">

      {/* =================================================
          CONTENT
      ================================================== */}

      <div
        className="
          relative
        "
      >

       

{/* =================================================
    PREMIUM SOLAR DASHBOARD HEADER
================================================== */}

<div
  className="relative mb-6 overflow-hidden rounded-2xl border border-slate-700/40 p-4 shadow-xl sm:p-6"
  style={{
  backgroundImage: `
    linear-gradient(
      90deg,
      rgba(3, 18, 38, 0.35) 0%,
      rgba(3, 30, 58, 0.22) 52%,
      rgba(3, 20, 40, 0.15) 100%
    ),
    url('/dashboard-solar-bg.png')
  `,
  backgroundSize: "cover",
  backgroundPosition: "center 58%",
}}
>

 

  <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">

    {/* COMPANY BRANDING */}
    <div className="min-w-0">

      <div className="flex items-center gap-3 sm:gap-5">

        {/* LOGO */}
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-xl sm:h-20 sm:w-20">
          <img
            src="/logo.png"
            alt="Shiv Shakti Solar"
            className="h-full w-full object-contain"
          />
        </div>

        {/* COMPANY NAME */}
        <div className="min-w-0 border-l border-white/30 pl-3 sm:pl-5">

          <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300 sm:text-xs">
            Renewable Energy Management
          </p>

          <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl lg:text-4xl">
            Shiv Shakti Solar
          </h1>

          <p className="mt-1 text-xs font-medium text-blue-100 sm:text-sm">
            Smart Solar Business Management System
          </p>

        </div>
      </div>

      {/* SYSTEM STATUS */}
      <div className="mt-5 inline-flex flex-wrap items-center gap-3 rounded-full border border-white/20 bg-slate-950/30 px-4 py-2.5 shadow-lg backdrop-blur-md">

        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-green-400 shadow-[0_0_10px_rgba(74,222,128,0.8)]" />

        <span className="text-xs font-bold text-green-300 sm:text-sm">
          System Online
        </span>

        <span className="text-white/40">|</span>

        <span className="text-xs font-medium text-white/90 sm:text-sm">
          Dashboard Overview
        </span>

      </div>

    </div>

    {/* DATE / TIME PANEL */}
   <div className="w-full rounded-xl border border-white/20 bg-slate-950/40 p-3 shadow-xl backdrop-blur-xl sm:p-4 lg:w-[380px] lg:min-w-[250px]">

      <div className="grid grid-cols-2 gap-2">

        {/* DATE */}
        <div className="min-w-0 border-r border-white/20 pr-3">

          <div className="flex items-center gap-2">
            <span className="text-xl text-cyan-300">📅</span>
            <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-200 sm:text-xs">
              Today
            </p>
          </div>

          <p className="mt-2 text-sm font-bold text-white sm:text-base">
            {currentDate}
          </p>

        </div>

        {/* TIME */}
        <div className="text-right">

          <div className="flex items-center justify-end gap-2">
            <span className="text-xl text-cyan-300">🕒</span>
            <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-200 sm:text-xs">
              Current Time
            </p>
          </div>

          <h2 className="mt-1 whitespace-nowrap text-2xl font-black tabular-nums text-white sm:text-3xl">
            {currentTime}
          </h2>

        </div>

      </div>

      {/* WELCOME */}
      <div className="mt-4 flex items-center gap-3 border-t border-white/20 pt-3">

        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-cyan-400/20 text-lg text-cyan-200">
          <UserRound size={20} strokeWidth={2} />
        </div>

        <div>
          <p className="text-[10px] text-blue-200">
            Welcome back
          </p>

          <p className="text-sm font-bold text-white">
            {currentUser?.full_name || "User"}{currentUser?.role === "Admin" ? " (Admin)" : ""}
          </p>
        </div>

      </div>

    </div>

  </div>
</div>



        {/* =================================================
            MAIN KPI CARDS
        ================================================== */}

        <div
          className="
            grid
            grid-cols-1
            md:grid-cols-2
            xl:grid-cols-4
            gap-5
          "
        >

          <div>
            <KpiCard
              title="Total Customers"
              value={stats.customers}
              icon={
                <Users
                  size={30}
                  strokeWidth={2.2}
                />
              }
              subtitle="Registered Customers"
              color="purple"
            />
          </div>

          <div>
            <KpiCard
              title="Total Projects"
              value={stats.projects}
              icon={
                <FolderKanban
                  size={30}
                  strokeWidth={2.2}
                />
              }
              subtitle="Solar Installations"
              color="blue"
            />
          </div>

          <div>
            <KpiCard
              title="Completed"
              value={stats.completed}
              icon={
                <CircleCheckBig
                  size={30}
                  strokeWidth={2.2}
                />
              }
              subtitle="Completed Projects"
              color="green"
            />
          </div>

          <div>
            <KpiCard
              title="Pending"
              value={stats.pendingProjects}
              icon={
                <AlertTriangle
                  size={30}
                  strokeWidth={2.2}
                />
              }
              subtitle="Pending Projects"
              color="orange"
            />
          </div>

          <div>
            <KpiCard
              title="Project Value"
              value={
                `\u20B9 ${formatIndianAmount(
                  stats.projectValue
                )}`
              }
              icon={
                <IndianRupee
                  size={30}
                  strokeWidth={2.2}
                />
              }
              subtitle="Total Project Value"
              color="purple"
            />
          </div>

          <div>
            <KpiCard
              title="Received"
              value={
                `\u20B9 ${formatIndianAmount(
                  stats.received
                )}`
              }
              icon={
                <Wallet
                  size={30}
                  strokeWidth={2.2}
                />
              }
              subtitle="Payments Received"
              color="green"
            />
          </div>

          <div>
            <KpiCard
              title="Pending Amount"
              value={
                `\u20B9 ${formatIndianAmount(
                  stats.pending
                )}`
              }
              icon={
                <Clock3
                  size={30}
                  strokeWidth={2.2}
                />
              }
              subtitle="Outstanding Payments"
              color="red"
              trend="down"
            />
          </div>

          <div>
            <KpiCard
              title="Profit"
              value={
                `\u20B9 ${formatIndianAmount(
                  stats.profit
                )}`
              }
              icon={
                <TrendingUp
                  size={30}
                  strokeWidth={2.2}
                />
              }
              subtitle="Overall Business Profit"
              color="green"
            />
          </div>

        </div>

        {/* =================================================
            FINANCE SUMMARY
        ================================================== */}

        <div
          className="
            mt-6
            rounded-2xl
            border
            border-blue-100
                  bg-gradient-to-br
                  from-purple-100
                  to-cyan-100
                  
            bg-white
            p-6
            shadow-md
          "
        >

          {/* TITLE */}

          <div
            className="
              flex
              items-center
              justify-between
              mb-6
            "
          >

            <div>

              <h2
                className="
                  text-xl
                  font-black
                  text-slate-800
                "
              >
                Finance Summary
              </h2>

              <div
                className="
                  mt-1
                  h-1
                  w-20
                  rounded-full
                  bg-gradient-to-r
                  from-blue-500
                  via-purple-500
                  to-pink-500
                "
              />

            </div>

            <span
              className="
                text-sm
                text-slate-400
              "
            >
              Overall Financial Overview
            </span>

          </div>

          {/* =================================================
              5 FINANCE CARDS
          ================================================== */}

          <div
            className="
              grid
              grid-cols-1
              sm:grid-cols-2
              lg:grid-cols-3
              xl:grid-cols-5
              gap-3
            "
          >

            {/* =================================================
                CUSTOMER PAYMENT
            ================================================== */}

            <div
              className="
                group
                rounded-2xl
                border
                border-emerald-200
                bg-emerald-50
                p-4
                shadow-sm
                transition-all
                duration-300
                hover:-translate-y-1
                hover:shadow-md
              "
            >

              <div
                className="
                  mb-2
                  flex
                  h-9
                  w-9
                  items-center
                  justify-center
                  rounded-xl
                  bg-emerald-100
                  text-emerald-600
                "
              >
                <IndianRupee size={18} />
              </div>

              <p
                className="
                  text-xs
                  font-bold
                  text-emerald-700
                  truncate
                "
              >
                Customer Payment
              </p>

              <p
                className="
                  mt-0.5
                  text-[10px]
                  text-slate-500
                  truncate
                "
              >
                All customer payments
              </p>

              <h3
                className="
                  mt-2
                  text-lg
                  font-black
                  text-emerald-700
                  truncate
                "
              >
                {String.fromCharCode(0x20B9)} {formatIndianAmount(stats.customerPayment)}
              </h3>

            </div>

            {/* =================================================
                PLANT COST
            ================================================== */}

            <div
              className="
                group
                rounded-2xl
                border
                border-cyan-200
                bg-cyan-50
                p-4
                shadow-sm
                transition-all
                duration-300
                hover:-translate-y-1
                hover:shadow-md
              "
            >

              <div
                className="
                  mb-2
                  flex
                  h-9
                  w-9
                  items-center
                  justify-center
                  rounded-xl
                  bg-cyan-100
                  text-cyan-600
                "
              >
                <IndianRupee size={18} />
              </div>

              <p
                className="
                  text-xs
                  font-bold
                  text-cyan-700
                  truncate
                "
              >
                Plant Cost
              </p>

              <p
                className="
                  mt-0.5
                  text-[10px]
                  text-slate-500
                  truncate
                "
              >
                Total plant expenses
              </p>

              <h3
                className="
                  mt-2
                  text-lg
                  font-black
                  text-cyan-700
                  truncate
                "
              >
                {String.fromCharCode(0x20B9)} {formatIndianAmount(stats.plantCost)}
              </h3>

            </div>

            {/* =================================================
                DEALER PAYMENT
            ================================================== */}

            <div
              className="
                group
                rounded-2xl
                border
                border-rose-200
                bg-rose-50
                p-4
                shadow-sm
                transition-all
                duration-300
                hover:-translate-y-1
                hover:shadow-md
              "
            >

              <div
                className="
                  mb-2
                  flex
                  h-9
                  w-9
                  items-center
                  justify-center
                  rounded-xl
                  bg-rose-100
                  text-rose-600
                "
              >
                <Wallet size={18} />
              </div>

              <p
                className="
                  text-xs
                  font-bold
                  text-rose-700
                  truncate
                "
              >
                Dealer Payment
              </p>

              <p
                className="
                  mt-0.5
                  text-[10px]
                  text-slate-500
                  truncate
                "
              >
                Payments made by Shiv Shakti Solar
              </p>

              <h3
                className="
                  mt-2
                  text-lg
                  font-black
                  text-rose-700
                  truncate
                "
              >
                {String.fromCharCode(0x20B9)} {formatIndianAmount(stats.dealerPayment)}
              </h3>

            </div>

            {/* =================================================
                EXPENSE
            ================================================== */}

            <div
              className="
                group
                rounded-2xl
                border
                border-orange-200
                bg-orange-50
                p-4
                shadow-sm
                transition-all
                duration-300
                hover:-translate-y-1
                hover:shadow-md
              "
            >

              <div
                className="
                  mb-2
                  flex
                  h-9
                  w-9
                  items-center
                  justify-center
                  rounded-xl
                  bg-orange-100
                  text-orange-600
                "
              >
                <TrendingUp size={18} />
              </div>

              <p
                className="
                  text-xs
                  font-bold
                  text-orange-700
                  truncate
                "
              >
                Expense
              </p>

              <p
                className="
                  mt-0.5
                  text-[10px]
                  text-slate-500
                  truncate
                "
              >
                Normal expenses and vendor payments
              </p>

              <h3
                className="
                  mt-2
                  text-lg
                  font-black
                  text-orange-700
                  truncate
                "
              >
                {String.fromCharCode(0x20B9)} {formatIndianAmount(stats.expense)}
              </h3>

            </div>

            {/* =================================================
                INVESTMENT
            ================================================== */}

            <div
              className="
                group
                rounded-2xl
                border
                border-purple-200
                bg-purple-50
                p-4
                shadow-sm
                transition-all
                duration-300
                hover:-translate-y-1
                hover:shadow-md
              "
            >

              <div
                className="
                  mb-2
                  flex
                  h-9
                  w-9
                  items-center
                  justify-center
                  rounded-xl
                  bg-purple-100
                  text-purple-600
                "
              >
                <IndianRupee size={18} />
              </div>

              <p
                className="
                  text-xs
                  font-bold
                  text-purple-700
                  truncate
                "
              >
                Investment
              </p>

              <p
                className="
                  mt-0.5
                  text-[10px]
                  text-slate-500
                  truncate
                "
              >
                Investments and investor payments
              </p>

              <h3
                className="
                  mt-2
                  text-lg
                  font-black
                  text-purple-700
                  truncate
                "
              >
                {String.fromCharCode(0x20B9)} {formatIndianAmount(stats.investment)}
              </h3>

            </div>

          </div>

        </div>

        
        {/* =================================================
            DASHBOARD CHARTS
        ================================================== */}

        <div className="mt-6 grid grid-cols-1 xl:grid-cols-2 gap-6">

          {/* MONTHLY REVENUE */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-lg font-bold text-slate-800">
              Monthly Revenue
            </h3>
            <p className="mb-4 text-xs text-slate-500">
              Customer payment collections
            </p>

            <div className="h-72">
              <Bar
                data={{
                  labels: dashboardCharts.labels,
                  datasets: [{
                    label: "Revenue",
                    data: dashboardCharts.revenue,
                    backgroundColor: "rgba(37, 99, 235, 0.75)",
                    borderRadius: 7,
                  }],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: false },
                    tooltip: {
                      callbacks: {
                        label: (context) =>
                          "\u20B9 " + Number(context.raw || 0).toLocaleString("en-IN"),
                      },
                    },
                  },
                  scales: {
                    y: {
                      beginAtZero: true,
                      ticks: {
                        callback: (value) =>
                          "\u20B9 " + Number(value).toLocaleString("en-IN"),
                      },
                    },
                  },
                }}
              />
            </div>
          </div>

          {/* PROJECT STATUS */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-lg font-bold text-slate-800">
              Project Status
            </h3>

            <p className="mb-3 text-xs text-slate-500">
              Distribution of all projects
            </p>

            <div className="relative mx-auto h-56 max-w-xs">
              <Doughnut
                data={{
                  labels: ["Completed", "Pending"],
                  datasets: [{
                    data: dashboardCharts.status,
                    backgroundColor: [
                      "#16a34a",
                      "#f59e0b",
                    ],
                    borderWidth: 3,
                    borderColor: "#ffffff",
                    hoverOffset: 7,
                  }],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  cutout: "72%",
                  plugins: {
                    legend: {
                      display: false,
                    },
                  },
                }}
              />

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xs font-medium text-slate-500">
                  Total Projects
                </span>
                <span className="text-3xl font-bold text-slate-800">
                  {stats.projects}
                </span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4">
              {[
                {
                  label: "Completed",
                  count: dashboardCharts.status[0],
                  color: "#16a34a",
                },
                {
                  label: "Pending",
                  count: dashboardCharts.status[1],
                  color: "#f59e0b",
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-start gap-3"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{
                        backgroundColor: item.color,
                      }}
                    />
                    <span className="text-sm text-slate-600">
                      {item.label}
                    </span>
                  </div>

                  <span className="text-sm font-bold text-slate-800">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-600">
                  ⚡ Installed Capacity
                </span>
                <span className="text-lg font-bold text-slate-800">
                  {dashboardCharts.capacity.toFixed(1)} kW
                </span>
              </div>
            </div>
          </div>
          {/* MONTHLY PROJECT GROWTH */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-lg font-bold text-slate-800">
              Monthly Project Growth
            </h3>
            <p className="mb-4 text-xs text-slate-500">
              Number of projects created each month
            </p>

            <div className="h-72">
              <Line
                data={{
                  labels: dashboardCharts.labels,
                  datasets: [{
                    label: "New Projects",
                    data: dashboardCharts.projects,
                    borderColor: "#7c3aed",
                    backgroundColor: "rgba(124, 58, 237, 0.12)",
                    fill: true,
                    tension: 0.35,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                  }],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: false },
                  },
                  scales: {
                    y: {
                      beginAtZero: true,
                      ticks: { precision: 0 },
                    },
                  },
                }}
              />
            </div>
          </div>

          {/* FINANCIAL BREAKDOWN */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-lg font-bold text-slate-800">
              Financial Breakdown
            </h3>
            <p className="mb-4 text-xs text-slate-500">
              Payments, expenses and investments
            </p>

            <div className="h-72">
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
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  cutout: "65%",
                  plugins: {
                    legend: { position: "bottom" },
                    tooltip: {
                      callbacks: {
                        label: (context) =>
                          context.label + ": ? " +
                          Number(context.raw || 0).toLocaleString("en-IN"),
                      },
                    },
                  },
                }}
              />
            </div>
          </div>

        </div>

      </div>

    </div>

  );
}


