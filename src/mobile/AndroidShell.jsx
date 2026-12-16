import { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Home,
  Users,
  Package,
  Wallet,
  Menu,
  X,
  LogOut,
  ChevronRight,
  Boxes,
  ClipboardList,
  ChartNoAxesCombined,
  Settings,
  FileText,
  Receipt,
  BriefcaseBusiness,
  Landmark,
  Wrench,
  FileCheck,
  Calculator,
  UserRound,
} from "lucide-react";

import "./android-shell.css";

export default function AndroidShell({
  children,
  currentUser,
  onLogout,
}) {
  const [showMore, setShowMore] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const isAdmin = currentUser?.role === "Admin";

  const can = (permission) =>
    isAdmin || Boolean(currentUser?.[permission]);

  const bottomItems = [
    {
      label: "Home",
      path: "/",
      icon: Home,
      show: true,
      end: true,
    },
    {
      label: "Customers",
      path: "/customers",
      icon: Users,
      show: can("customers"),
    },
    {
      label: "Inventory",
      path: "/inventory",
      icon: Package,
      show: can("inventory"),
    },
    {
      label: "Finance",
      path: "/finance",
      icon: Wallet,
      show: can("billing"),
    },
  ].filter((item) => item.show);

  const moreItems = [
    { label: "Customer Service", path: "/customer-service", icon: UserRound, show: true },
    { label: "Letterhead Documents", path: "/letterhead-documents", icon: FileText, show: isAdmin },
    { label: "Master Inventory", path: "/master-inventory", icon: Boxes, show: can("inventory") },
    { label: "Panel & Inverter Stock", path: "/panel-inverter-management", icon: Package, show: can("inventory") },
    { label: "Material Consumption", path: "/used-inventory", icon: ClipboardList, show: can("used_inventory") },
    { label: "Investments", path: "/investments", icon: Landmark, show: can("investments") },
    { label: "Billing", path: "/billing", icon: Receipt, show: can("billing") },
    { label: "New Invoice", path: "/invoice/new", icon: FileText, show: can("invoices") },
    { label: "Invoice Design", path: "/invoice/new-design", icon: FileText, show: can("invoices") },
    { label: "Estimates", path: "/estimate", icon: Calculator, show: true },
    { label: "Payment Receipt", path: "/payment-receipt", icon: Receipt, show: can("invoices") },
    { label: "Plant Costing", path: "/plant-costing", icon: Wrench, show: can("settings") },
    { label: "Work Completion Report", path: "/work-completion-report", icon: FileCheck, show: true },
    { label: "Reports", path: "/reports", icon: ChartNoAxesCombined, show: can("reports") },
    { label: "Settings", path: "/settings", icon: Settings, show: can("settings") },
  ].filter((item) => item.show);

  const initials = (currentUser?.full_name || "User")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  const navigateMore = (path) => {
    setShowMore(false);
    navigate(path);
  };

  return (
    <div className="android-app-shell">
      <header className="android-app-toolbar">
        <div className="android-brand">
          <img
            src="/logo.png"
            alt="Shiv Shakti Solar"
            className="android-brand-logo"
          />
          <div className="min-w-0">
            <div className="android-brand-title">Shiv Shakti Solar</div>
            <div className="android-brand-subtitle">Solar Business Management</div>
          </div>
        </div>

        <div className="android-profile">
          <div className="android-profile-avatar">
            {initials || "U"}
          </div>
        </div>
      </header>

      <main className="android-app-content">
        {children}
      </main>

      {showMore && (
        <>
          <button
            type="button"
            className="android-more-backdrop"
            aria-label="Close menu"
            onClick={() => setShowMore(false)}
          />

          <section className="android-more-panel">
            <div className="android-more-heading">
              <div>
                <div className="android-more-title">More modules</div>
                <div className="android-more-caption">
                  Access your ERP features
                </div>
              </div>

              <button
                type="button"
                className="android-icon-button"
                onClick={() => setShowMore(false)}
                aria-label="Close"
              >
                <X size={21} />
              </button>
            </div>

            <div className="android-more-list">
              {moreItems.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.path;

                return (
                  <button
                    type="button"
                    key={item.path}
                    className={`android-more-item ${active ? "active" : ""}`}
                    onClick={() => navigateMore(item.path)}
                  >
                    <span className="android-more-item-icon">
                      <Icon size={19} />
                    </span>
                    <span>{item.label}</span>
                    <ChevronRight size={17} className="ml-auto opacity-50" />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className="android-logout-button"
              onClick={() => {
                setShowMore(false);
                onLogout();
              }}
            >
              <LogOut size={19} />
              Sign out
            </button>
          </section>
        </>
      )}

      <nav className="android-bottom-nav">
        {bottomItems.map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              onClick={() => setShowMore(false)}
              className={({ isActive }) =>
                `android-bottom-item ${isActive ? "active" : ""}`
              }
            >
              <Icon size={21} strokeWidth={2.2} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        <button
          type="button"
          className={`android-bottom-item ${showMore ? "active" : ""}`}
          onClick={() => setShowMore((value) => !value)}
        >
          {showMore ? <X size={21} /> : <Menu size={21} />}
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}