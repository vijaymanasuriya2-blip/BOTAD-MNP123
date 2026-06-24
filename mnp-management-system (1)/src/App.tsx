import React, { useState, useEffect } from "react";
import CustomerPanel from "./components/CustomerPanel";
import StaffPanel from "./components/StaffPanel";
import AdminPanel from "./components/AdminPanel";
import { CustomerRequest, StaffMember, SimOperator, RechargeOption } from "./types";
import { 
  Menu, Compass, ShieldAlert, ArrowRightLeft, Sparkles, Moon, Sun, Smartphone, Navigation, HelpCircle, Laptop 
} from "lucide-react";

export default function App() {
  // Navigation: customer, staff, admin
  const [activePanel, setActivePanel] = useState<"customer" | "staff" | "admin">("customer");
  
  // Theme Toggle: light or dark
  const [theme, setTheme] = useState<"light" | "dark">("light");

  // State loaded from Express Backend API
  const [requests, setRequests] = useState<CustomerRequest[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [operators, setOperators] = useState<SimOperator[]>([]);
  const [rechargeOptions, setRechargeOptions] = useState<RechargeOption[]>([]);
  const [adminGmail, setAdminGmail] = useState("vijaymanasuriya1@gmail.com");

  // Polling fetch to ensure "Real-time updates"
  const fetchLiveState = async () => {
    try {
      const res = await fetch("/api/state");
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
        setStaffList(data.staff || []);
        setOperators(data.operators || []);
        setRechargeOptions(data.rechargeOptions || []);
        setAdminGmail(data.adminGmail || "vijaymanasuriya1@gmail.com");
      }
    } catch (err) {
      console.warn("Unable to poll latest live server state, offline mode active:", err);
    }
  };

  useEffect(() => {
    // Initial fetch
    fetchLiveState();

    // 5-second polling interval for real-time status & coordinates sync
    const timer = setInterval(fetchLiveState, 5000);
    return () => clearInterval(timer);
  }, []);

  // Sync theme setting to local storage
  useEffect(() => {
    const savedTheme = localStorage.getItem("mnp_theme");
    if (savedTheme === "dark" || savedTheme === "light") {
      setTheme(savedTheme);
    } else {
      // default dark preferred or system choice
      setTheme("light");
    }
  }, []);

  const handleToggleTheme = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    localStorage.setItem("mnp_theme", nextTheme);
  };

  // Routing and session verification engine
  useEffect(() => {
    const verifyAndRoute = async () => {
      const token = localStorage.getItem("mnp_auth_token");
      const savedRole = localStorage.getItem("mnp_auth_role");

      if (token) {
        try {
          const res = await fetch("/api/auth/verify-token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token })
          });
          const data = await res.json();

          if (res.ok && data.success) {
            localStorage.setItem("mnp_auth_role", data.role);
            if (data.role === "staff") {
              localStorage.setItem("mnp_auth_staff", JSON.stringify(data.user));
              setActivePanel("staff");
              window.location.hash = "#/staff";
            } else if (data.role === "admin") {
              localStorage.setItem("mnp_auth_admin", data.user.gmail);
              setActivePanel("admin");
              window.location.hash = "#/admin";
            }
            return;
          } else {
            // Token expired or invalid
            localStorage.removeItem("mnp_auth_token");
            localStorage.removeItem("mnp_auth_role");
            localStorage.removeItem("mnp_auth_staff");
            localStorage.removeItem("mnp_auth_admin");

            if (savedRole === "staff") {
              setActivePanel("staff");
              window.location.hash = "#/staff";
            } else if (savedRole === "admin") {
              setActivePanel("admin");
              window.location.hash = "#/admin";
            } else {
              setActivePanel("customer");
              window.location.hash = "#/customer";
            }
            return;
          }
        } catch (err) {
          console.error("Token verification failed, using cached session fallback", err);
          if (savedRole === "staff") {
            setActivePanel("staff");
            window.location.hash = "#/staff";
          } else if (savedRole === "admin") {
            setActivePanel("admin");
            window.location.hash = "#/admin";
          } else {
            setActivePanel("customer");
            window.location.hash = "#/customer";
          }
          return;
        }
      }

      // No token found on startup: Route based on existing hash or default
      const h = window.location.hash;
      if (h === "#/admin" || h === "#/control-center") {
        setActivePanel("admin");
      } else if (h === "#/staff" || h === "#/agent") {
        setActivePanel("staff");
      } else {
        setActivePanel("customer");
        window.location.hash = "#/customer";
      }
    };

    verifyAndRoute();

    const handleHashChange = () => {
      const h = window.location.hash;
      const token = localStorage.getItem("mnp_auth_token");
      const role = localStorage.getItem("mnp_auth_role");

      if (h === "#/admin" || h === "#/control-center") {
        setActivePanel("admin");
      } else if (h === "#/staff" || h === "#/agent") {
        setActivePanel("staff");
      } else if (h === "#/customer") {
        // "Never redirect authenticated agents/admins to Customer Portal"
        if (token && role === "staff") {
          setActivePanel("staff");
          window.location.hash = "#/staff";
        } else if (token && role === "admin") {
          setActivePanel("admin");
          window.location.hash = "#/admin";
        } else {
          setActivePanel("customer");
        }
      } else {
        if (token && role === "staff") {
          setActivePanel("staff");
          window.location.hash = "#/staff";
        } else if (token && role === "admin") {
          setActivePanel("admin");
          window.location.hash = "#/admin";
        } else {
          setActivePanel("customer");
          window.location.hash = "#/customer";
        }
      }
    };

    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const handleNavClick = (panel: "customer" | "staff" | "admin") => {
    const token = localStorage.getItem("mnp_auth_token");
    const role = localStorage.getItem("mnp_auth_role");

    if (panel === "customer") {
      if (token && role === "staff") {
        // Authenticated agent cannot access customer portal
        return;
      }
      if (token && role === "admin") {
        // Authenticated admin cannot access customer portal
        return;
      }
      window.location.hash = "#/customer";
    } else if (panel === "staff") {
      window.location.hash = "#/staff";
    } else if (panel === "admin") {
      window.location.hash = "#/admin";
    }
  };

  return (
    <div className={theme === "dark" ? "dark bg-slate-950 text-slate-100 min-h-screen pb-16 transition-colors duration-300" : "bg-slate-50 text-slate-900 min-h-screen pb-16 transition-colors duration-300"}>
      
      {/* Main App Navigation (Blinkit + Uber Header styling) */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-100 dark:border-slate-800 transition">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 h-18 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center text-white shadow-xs">
              <Smartphone className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <span className="text-[10px] font-bold tracking-widest text-emerald-500 font-mono block">DOORSTEP PORTS</span>
              <h1 className="text-base font-extrabold tracking-tight text-slate-950 dark:text-white leading-tight">MNP Management System</h1>
            </div>
          </div>
 
          {/* Quick tab switchers */}
          <nav className="hidden md:flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-200/40 dark:border-slate-800/40">
            <button
              onClick={() => handleNavClick("customer")}
              className={`px-4 py-2 text-xs font-black tracking-wide uppercase rounded-xl transition cursor-pointer ${
                activePanel === "customer"
                  ? "bg-white dark:bg-slate-850 text-slate-950 dark:text-white shadow-xs"
                  : "text-slate-400 dark:text-slate-500 hover:text-slate-950 dark:hover:text-white"
              }`}
            >
              Customer Desk
            </button>
            <button
              onClick={() => handleNavClick("staff")}
              className={`px-4 py-2 text-xs font-black tracking-wide uppercase rounded-xl transition cursor-pointer ${
                activePanel === "staff"
                  ? "bg-white dark:bg-slate-850 text-slate-950 dark:text-white shadow-xs"
                  : "text-slate-400 dark:text-slate-500 hover:text-slate-950 dark:hover:text-white"
              }`}
            >
              On-Duty Agent
            </button>
            <button
              onClick={() => handleNavClick("admin")}
              className={`px-4 py-2 text-xs font-black tracking-wide uppercase rounded-xl transition cursor-pointer ${
                activePanel === "admin"
                  ? "bg-white dark:bg-slate-850 text-slate-950 dark:text-white shadow-xs"
                  : "text-slate-400 dark:text-slate-500 hover:text-slate-950 dark:hover:text-white"
              }`}
            >
              Control Center
            </button>
          </nav>
 
          {/* Control Right Panels */}
          <div className="flex items-center gap-3">
            <button
              onClick={handleToggleTheme}
              className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-350 transition"
              title="Toggle theme mode"
            >
              {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
 
            {/* Quick mini switcher for mobile layouts */}
            <div className="md:hidden flex items-center gap-1">
              <select
                value={activePanel}
                onChange={(e) => handleNavClick(e.target.value as any)}
                className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-xl px-2 py-2"
              >
                <option value="customer">Customer Desk</option>
                <option value="staff">Staff Portal</option>
                <option value="admin">Admin Root</option>
              </select>
            </div>
          </div>
        </div>
      </header>

      {/* Main Workspace Frame container */}
      <main className="max-w-7xl mx-auto px-4 lg:px-8 mt-8 animate-in fade-induration-300">
        
        {/* Active Panel dispatcher */}
        {activePanel === "customer" && (
          <CustomerPanel 
            operators={operators} 
            rechargeOptions={rechargeOptions} 
            onSubmitted={fetchLiveState} 
          />
        )}

        {activePanel === "staff" && (
          <StaffPanel 
            requests={requests} 
            staffList={staffList} 
            onActionCompleted={fetchLiveState} 
          />
        )}

        {activePanel === "admin" && (
          <AdminPanel 
            requests={requests} 
            staffList={staffList} 
            operators={operators} 
            rechargeOptions={rechargeOptions} 
            onDataChanged={fetchLiveState} 
          />
        )}
      </main>

    </div>
  );
}
