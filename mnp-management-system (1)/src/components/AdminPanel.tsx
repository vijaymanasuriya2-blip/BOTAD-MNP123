import React, { useState, useEffect } from "react";
import { CustomerRequest, StaffMember, SimOperator, RechargeOption } from "../types";
import { 
  Users, Layers, BarChart3, Database, Trash2, Edit3, Plus, ShieldCheck, Mail, LogOut, Search, Clock, CheckCircle2, AlertCircle, X, Check, Filter, Calendar, Play, ArrowUp, ArrowDown, GripVertical
} from "lucide-react";

interface AdminPanelProps {
  requests: CustomerRequest[];
  staffList: StaffMember[];
  operators: SimOperator[];
  rechargeOptions: RechargeOption[];
  onDataChanged: () => void;
  latestDevOtp?: string;
}

export default function AdminPanel({ requests, staffList, operators, rechargeOptions, onDataChanged, latestDevOtp }: AdminPanelProps) {
  // Login flow states
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [loggedInAdmin, setLoggedInAdmin] = useState<string | null>(null);

  // Filter settings
  const [selectedCity, setSelectedCity] = useState("All");

  // Tab selection
  const [activeTab, setActiveTab] = useState<"analytics" | "requests" | "staff" | "operators" | "recharge font" | "supabase">("analytics");

  // Supabase Integration states
  const [supabaseReport, setSupabaseReport] = useState<{
    connected: boolean;
    tables: {
      mnp_config: boolean;
      mnp_operators: boolean;
      mnp_staff: boolean;
      mnp_requests: boolean;
      mnp_recharge_options: boolean;
    };
    authStatus: string;
    realtimeStatus: string;
    errors: string[];
  } | null>(null);
  const [supabaseLoading, setSupabaseLoading] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{ success?: boolean; message?: string } | null>(null);
  const [syncing, setSyncing] = useState(false);

  const fetchSupabaseStatus = async () => {
    setSupabaseLoading(true);
    try {
      const res = await fetch("/api/supabase/status");
      const data = await res.json();
      setSupabaseReport(data);
    } catch (err) {
      console.error("Failed to fetch Supabase status:", err);
    } finally {
      setSupabaseLoading(false);
    }
  };

  useEffect(() => {
    if (loggedInAdmin && activeTab === "supabase") {
      fetchSupabaseStatus();
    }
  }, [loggedInAdmin, activeTab]);

  const handleSyncAllToSupabase = async () => {
    setSyncing(true);
    setSyncStatus(null);
    try {
      const res = await fetch("/api/supabase/sync-all", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setSyncStatus({ success: true, message: `Successfully synchronized ${data.synced}/${data.total} records to Supabase tables!` });
        fetchSupabaseStatus();
      } else {
        setSyncStatus({ success: false, message: `Sync completed with some errors: ${data.errors.join(", ")}` });
      }
    } catch (err: any) {
      setSyncStatus({ success: false, message: `Failed to communicate with sync endpoint: ${err.message}` });
    } finally {
      setSyncing(false);
    }
  };

  // Forms for Recharge options management
  const [editingOptionId, setEditingOptionId] = useState<string | null>(null);
  const [optionForm, setOptionForm] = useState({ label: "", active: true, sort_order: 1 });
  const [optionError, setOptionError] = useState("");
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
  };

  const handleDrop = async (e: React.DragEvent, targetIndex: number) => {
    if (draggedIndex === null || draggedIndex === targetIndex) return;

    const list = [...rechargeOptions];
    const [removed] = list.splice(draggedIndex, 1);
    list.splice(targetIndex, 0, removed);

    const reordered = list.map((item, idx) => ({
      id: item.id,
      sort_order: idx + 1
    }));

    try {
      const res = await fetch("/api/recharge-options/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ options: reordered })
      });
      if (res.ok) {
        onDataChanged();
      }
    } catch (err) {
      console.error("Failed to save order:", err);
    }
    setDraggedIndex(null);
  };

  const handleMoveOption = async (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= rechargeOptions.length) return;

    const list = [...rechargeOptions];
    const temp = list[index];
    list[index] = list[targetIndex];
    list[targetIndex] = temp;

    const reordered = list.map((item, idx) => ({
      id: item.id,
      sort_order: idx + 1
    }));

    try {
      const res = await fetch("/api/recharge-options/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ options: reordered })
      });
      if (res.ok) {
        onDataChanged();
      }
    } catch (err) {
      console.error("Failed to save order:", err);
    }
  };

  const handleSaveOption = async (e: React.FormEvent) => {
    e.preventDefault();
    setOptionError("");

    if (!optionForm.label.trim()) {
      setOptionError("Option label cannot be empty.");
      return;
    }

    try {
      const isEditing = !!editingOptionId;
      const url = isEditing ? `/api/recharge-options/${editingOptionId}` : "/api/recharge-options";
      const method = isEditing ? "PUT" : "POST";

      const body = {
        label: optionForm.label.trim(),
        active: optionForm.active,
        sort_order: isEditing ? optionForm.sort_order : rechargeOptions.length + 1
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setEditingOptionId(null);
        setOptionForm({ label: "", active: true, sort_order: 1 });
        onDataChanged();
      } else {
        setOptionError(data.error || "Failed to save option");
      }
    } catch (err) {
      setOptionError("Network error. Please try again.");
    }
  };

  const handleDeleteOption = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this recharge option? This could affect pending requests using this option.")) return;

    try {
      const res = await fetch(`/api/recharge-options/${id}`, {
        method: "DELETE"
      });
      if (res.ok) {
        onDataChanged();
      }
    } catch (err) {
      console.error("Failed to delete option:", err);
    }
  };

  // Forms for Staff creation/edit
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffForm, setStaffForm] = useState({ name: "", mobile: "", gmail: "", verified: true, active: true });
  const [staffError, setStaffError] = useState("");

  // Forms for Operator creation/edit
  const [editingOpId, setEditingOpId] = useState<string | null>(null);
  const [opName, setOpName] = useState("");
  const [opError, setOpError] = useState("");

  // Read admin session on mount
  useEffect(() => {
    const saved = localStorage.getItem("mnp_auth_admin");
    if (saved) {
      setLoggedInAdmin(saved);
    }
  }, []);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);

    if (email.trim().toLowerCase() !== "vijaymanasuriya1@gmail.com") {
      setErrorMsg("Access Denied: Email not registered in Default Administrator Security Policy.");
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gmail: email.trim() })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOtpSent(true);
        if (data.otp) {
          setDevOtpHint(data.otp);
        }
      } else {
        setErrorMsg(data.error || "Failed dispatching OTP. Check server logs.");
      }
    } catch (err) {
      setErrorMsg("Failed to connect with authentication server.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);

    try {
      const res = await fetch("/api/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gmail: email.trim(), otp: otp.trim() })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.role === "admin") {
          setLoggedInAdmin(data.user.gmail);
          localStorage.setItem("mnp_auth_admin", data.user.gmail);
          localStorage.setItem("mnp_auth_token", data.token);
          localStorage.setItem("mnp_auth_role", "admin");
          window.location.hash = "#/admin";
          setEmail("");
          setOtp("");
          setOtpSent(false);
          setDevOtpHint("");
        } else {
          setErrorMsg("Access Denied: Insufficient authorization role.");
        }
      } else {
        setErrorMsg(data.error || "The secure OTP key entered does not match.");
      }
    } catch (err) {
      setErrorMsg("OTP server failure.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setLoggedInAdmin(null);
    localStorage.removeItem("mnp_auth_admin");
    localStorage.removeItem("mnp_auth_token");
    localStorage.removeItem("mnp_auth_role");
    window.location.hash = "#/customer";
  };

  // Staff Operations CRUD
  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffError("");

    if (!staffForm.name || !staffForm.mobile || !staffForm.gmail) {
      setStaffError("Please fill out all staff properties.");
      return;
    }

    try {
      const endpoint = editingStaffId ? `/api/staff/${editingStaffId}` : "/api/staff";
      const method = editingStaffId ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: staffForm.name.trim(),
          mobile: staffForm.mobile.trim(),
          gmail: staffForm.gmail.trim(),
          verified: staffForm.verified,
          active: staffForm.active
        })
      });

      if (res.ok) {
        setStaffForm({ name: "", mobile: "", gmail: "", verified: true, active: true });
        setEditingStaffId(null);
        onDataChanged(); // refresh list
      } else {
        const data = await res.json();
        setStaffError(data.error || "Operation failed.");
      }
    } catch (err) {
      setStaffError("Server communication error.");
    }
  };

  const handleEditStaff = (staff: StaffMember) => {
    setEditingStaffId(staff.id);
    setStaffForm({
      name: staff.name,
      mobile: staff.mobile,
      gmail: staff.gmail,
      verified: staff.verified,
      active: staff.active
    });
  };

  const handleDeleteStaff = async (id: string) => {
    if (!confirm("Are you sure you want to delete this staff member?")) return;
    try {
      const res = await fetch(`/api/staff/${id}`, { method: "DELETE" });
      if (res.ok) {
        onDataChanged();
      }
    } catch (err) {
      console.error("Delete staff failed");
    }
  };

  // Operator Operations CRUD
  const handleSaveOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    setOpError("");

    if (!opName.trim()) {
      setOpError("Operator name is required.");
      return;
    }

    try {
      const endpoint = editingOpId ? `/api/operators/${editingOpId}` : "/api/operators";
      const method = editingOpId ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: opName.trim() })
      });

      if (res.ok) {
        setOpName("");
        setEditingOpId(null);
        onDataChanged();
      } else {
        const data = await res.json();
        setOpError(data.error || "Operation failed.");
      }
    } catch (err) {
      setOpError("Server error.");
    }
  };

  const handleDeleteOperator = async (id: string) => {
    if (!confirm("Are you sure you want to remove this operator?")) return;
    try {
      const res = await fetch(`/api/operators/${id}`, { method: "DELETE" });
      if (res.ok) {
        onDataChanged();
      }
    } catch (err) {
      console.error("Delete operator failed");
    }
  };

  // If not logged in, show secure form
  if (!loggedInAdmin) {
    return (
      <div className="max-w-md mx-auto bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 lg:p-8 shadow-xs space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 bg-emerald-50 dark:bg-emerald-950/20 rounded-2xl flex items-center justify-center border border-emerald-100 dark:border-emerald-800">
            <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <h2 className="text-xl font-bold text-slate-950 dark:text-white">Admin Security Console</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Authoritative portal access via Gmail OTP token authentication.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 dark:bg-red-950/20 text-red-800 dark:text-red-300 rounded-xl text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        {!otpSent ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">Default Admin Email</label>
              <input
                type="email"
                required
                placeholder="vijaymanasuriya1@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 px-4 py-3 text-sm text-slate-950 dark:text-white focus:border-slate-950 focus:outline-hidden"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-xl text-xs font-extrabold shadow-sm transition"
            >
              {loading ? "Decrypting Authorizations..." : "Generate OTP Code"}
            </button>
            <div className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-200/50 dark:border-slate-800/50 text-[11px] text-slate-500 space-y-1">
              <p className="font-bold text-slate-705">Production-Ready Fallback Policy:</p>
              <p>For instant developer test audits, use the system-authorized admin email: <span className="font-mono text-emerald-600 font-bold">vijaymanasuriya1@gmail.com</span></p>
            </div>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4 animate-in fade-in-50">
            <div>
              <div className="flex justify-between">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">6-Digit Verification Code</label>
                <button
                  type="button"
                  onClick={() => setOtpSent(false)}
                  className="text-xs text-slate-400 hover:text-slate-900 font-semibold"
                >
                  Change Email
                </button>
              </div>
              <input
                type="text"
                required
                maxLength={6}
                placeholder="──────"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                className="mt-1 block w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-center tracking-widest text-lg font-black text-slate-950 dark:text-white focus:outline-hidden"
              />
            </div>

            {(devOtpHint || latestDevOtp) && (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200 rounded-xl text-[11px] font-sans border border-amber-200/50 flex flex-col gap-1">
                <p className="font-bold flex items-center gap-1">
                  <Play className="w-3 h-3 text-amber-600 fill-amber-600" />
                  Visual Live OTP Logger Console
                </p>
                <p>The code is: <span className="font-mono font-black text-xs text-amber-800 dark:text-amber-300 select-all tracking-wider bg-white dark:bg-slate-900 px-2.5 py-1 rounded-sm border border-amber-300">{devOtpHint || latestDevOtp}</span></p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-slate-950 text-white hover:bg-slate-900 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 py-3 rounded-xl text-xs font-extrabold shadow-sm transition"
            >
              {loading ? "Matching Code..." : "Verify Administrator Credentials"}
            </button>
          </form>
        )}
      </div>
    );
  }

  // City wise list calculation
  const citiesPool = ["All", ...Array.from(new Set(requests.map((r) => r.city)))];

  // Filtering requests
  const filteredRequests = selectedCity === "All" 
    ? requests 
    : requests.filter((r) => r.city.toLowerCase() === selectedCity.toLowerCase());

  // Dashboard calculations for cards
  const totalCount = requests.length;
  const pendingCount = requests.filter(r => r.request_status === "Pending").length;
  const goingCount = requests.filter(r => r.request_status === "On Going").length;
  const confirmedCount = requests.filter(r => r.request_status === "Confirmed").length;
  const activeStaffCount = staffList.filter(s => s.active && s.verified).length;

  return (
    <div className="space-y-6">
      
      {/* Control Station Header */}
      <div className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] bg-red-100 text-red-900 dark:bg-red-950/40 dark:text-red-300 px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wide">
            Root Administrator Mode
          </span>
          <h2 className="text-xl font-bold text-slate-950 dark:text-white mt-1.5 flex items-center gap-2">
            Vijay SIM Management Control Engine
          </h2>
          <p className="text-xs text-slate-500">
            System Admin Root: {loggedInAdmin}
          </p>
        </div>

        <div className="flex gap-2">
          {/* Filter City Tool */}
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl text-xs">
            <Filter className="w-4 h-4 text-slate-400" />
            <span className="font-semibold text-slate-600 dark:text-slate-300">Region:</span>
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="bg-transparent font-bold text-slate-950 dark:text-white focus:outline-hidden"
            >
              {citiesPool.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={handleLogout}
            className="p-2 text-slate-400 hover:text-red-500 rounded-xl transition cursor-pointer bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            title="Exit Admin Console"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Analytics Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-5 shadow-xs relative overflow-hidden text-center md:text-left">
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 font-mono">Total Requests</span>
          <h4 className="text-2xl font-black text-slate-950 dark:text-white mt-1 font-sans">{totalCount}</h4>
        </div>
        <div className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-5 shadow-xs relative overflow-hidden text-center md:text-left">
          <span className="text-[10px] uppercase font-bold tracking-wider text-amber-500 font-mono">Pending</span>
          <h4 className="text-2xl font-black text-amber-600 dark:text-amber-500 mt-1">{pendingCount}</h4>
        </div>
        <div className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-5 shadow-xs relative overflow-hidden text-center md:text-left">
          <span className="text-[10px] uppercase font-bold tracking-wider text-blue-500 font-mono">On Going</span>
          <h4 className="text-2xl font-black text-blue-600 dark:text-blue-500 mt-1">{goingCount}</h4>
        </div>
        <div className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-5 shadow-xs relative overflow-hidden text-center md:text-left">
          <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-500 font-mono">Confirmed</span>
          <h4 className="text-2xl font-black text-emerald-600 dark:text-emerald-500 mt-1">{confirmedCount}</h4>
        </div>
        <div className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-5 shadow-xs relative overflow-hidden text-center md:text-left col-span-2 md:col-span-1">
          <span className="text-[10px] uppercase font-bold tracking-wider text-purple-500 font-mono">Active Staff</span>
          <h4 className="text-2xl font-black text-purple-600 dark:text-purple-500 mt-1">{activeStaffCount}</h4>
        </div>
      </div>

      {/* Tabs Menu */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6">
        <button
          onClick={() => setActiveTab("analytics")}
          className={`pb-3 text-xs font-extrabold tracking-wider uppercase border-b-2 transition ${
            activeTab === "analytics"
              ? "border-slate-950 text-slate-950 dark:border-white dark:text-white"
              : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4" />
            Dashboard Analytics
          </span>
        </button>

        <button
          onClick={() => setActiveTab("requests")}
          className={`pb-3 text-xs font-extrabold tracking-wider uppercase border-b-2 transition ${
            activeTab === "requests"
              ? "border-slate-950 text-slate-950 dark:border-white dark:text-white"
              : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Calendar className="w-4 h-4" />
            Requests History ({filteredRequests.length})
          </span>
        </button>

        <button
          onClick={() => setActiveTab("staff")}
          className={`pb-3 text-xs font-extrabold tracking-wider uppercase border-b-2 transition ${
            activeTab === "staff"
              ? "border-slate-950 text-slate-950 dark:border-white dark:text-white"
              : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            Staff Directory ({staffList.length})
          </span>
        </button>

        <button
          onClick={() => setActiveTab("operators")}
          className={`pb-3 text-xs font-extrabold tracking-wider uppercase border-b-2 transition ${
            activeTab === "operators"
              ? "border-slate-950 text-slate-950 dark:border-white dark:text-white"
              : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Layers className="w-4 h-4" />
            SIM Providers ({operators.length})
          </span>
        </button>

        <button
          onClick={() => setActiveTab("recharge")}
          className={`pb-3 text-xs font-extrabold tracking-wider uppercase border-b-2 transition ${
            activeTab === "recharge font" || activeTab === "recharge"
              ? "border-slate-950 text-slate-950 dark:border-white dark:text-white"
              : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Database className="w-4 h-4" />
            Recharge Options ({(rechargeOptions || []).length})
          </span>
        </button>

        <button
          onClick={() => setActiveTab("supabase")}
          className={`pb-3 text-xs font-extrabold tracking-wider uppercase border-b-2 transition ${
            activeTab === "supabase"
              ? "border-slate-950 text-slate-950 dark:border-white dark:text-white"
              : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          <span className="flex items-center gap-1.5 font-bold text-sky-600 dark:text-sky-400">
            <Database className="w-4 h-4 text-sky-500 animate-pulse" />
            Supabase Connection
          </span>
        </button>
      </div>

      {/* TAB SUBSECTIONS CONTENT */}

      {/* 1. Analytics tab */}
      {activeTab === "analytics" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Live request statistics */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-6">
            <div>
              <h3 className="text-sm font-black uppercase font-mono tracking-wider text-slate-400">MNP Demand Analytics</h3>
              <p className="text-xs text-slate-500 mt-0.5">Live market share and distribution of ports based on active database entries.</p>
            </div>

            {/* Visual Flex Graph bar representation */}
            <div className="space-y-4 pt-2">
              <div>
                <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300 font-bold mb-1">
                  <span>Pending Requests (Idle Pool)</span>
                  <span>{pendingCount} of {totalCount} ({totalCount ? Math.round((pendingCount/totalCount)*100) : 0}%)</span>
                </div>
                <div className="h-3.5 bg-slate-100 dark:bg-slate-900 rounded-full overflow-hidden">
                  <div className="h-full bg-amber-500 transition-all duration-500" style={{ width: `${totalCount ? (pendingCount/totalCount)*100 : 0}%` }}></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300 font-bold mb-1">
                  <span>Ongoing Doorstep Deliveries</span>
                  <span>{goingCount} of {totalCount} ({totalCount ? Math.round((goingCount/totalCount)*100) : 0}%)</span>
                </div>
                <div className="h-3.5 bg-slate-100 dark:bg-slate-900 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 transition-all duration-500" style={{ width: `${totalCount ? (goingCount/totalCount)*100 : 0}%` }}></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300 font-bold mb-1">
                  <span>Confirmed & Active SIMs</span>
                  <span>{confirmedCount} of {totalCount} ({totalCount ? Math.round((confirmedCount/totalCount)*100) : 0}%)</span>
                </div>
                <div className="h-3.5 bg-slate-100 dark:bg-slate-900 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${totalCount ? (confirmedCount/totalCount)*100 : 0}%` }}></div>
                </div>
              </div>
            </div>

            {/* Active Operators Port Analysis */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-dashed border-slate-100 dark:border-slate-800">
              {operators.map((op) => {
                const incomingPorts = requests.filter(r => r.port_sim.toLowerCase() === op.name.toLowerCase()).length;
                return (
                  <div key={op.id} className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
                    <span className="text-xs font-semibold text-slate-500 block mb-1">{op.name} Incoming</span>
                    <span className="text-xl font-black text-slate-950 dark:text-white font-mono">{incomingPorts}</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">Port requests</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Staff overview status box */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-black uppercase font-mono tracking-wider text-slate-400">On Duty Agents</h3>
            
            <div className="space-y-3">
              {staffList.map((s) => {
                const jobsClaimed = requests.filter(r => r.assigned_staff?.toLowerCase() === s.gmail.toLowerCase()).length;
                return (
                  <div key={s.id} className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 rounded-2xl">
                    <div className="space-y-0.5">
                      <p className="text-xs font-extrabold text-slate-950 dark:text-white">{s.name}</p>
                      <p className="text-[10px] text-slate-400 font-mono">{s.gmail}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300 font-mono block">{jobsClaimed} Claims</span>
                      <span className={`inline-block text-[9px] px-1.5 py-0.5 font-bold uppercase rounded-md tracking-wider ${
                        s.active ? "bg-emerald-100 text-emerald-900" : "bg-red-100 text-red-900"
                      }`}>
                        {s.active ? "Online" : "Away"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 2. Requests History List */}
      {activeTab === "requests" && (
        <div className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-400 font-mono">MNP Port Requests Database</h3>
              <p className="text-xs text-slate-400">View and audit all incoming customers and assigned delivery executives.</p>
            </div>
          </div>

          {filteredRequests.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-10">No requests found matching filters.</p>
          ) : (
            <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-2xl">
              <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500 uppercase text-[10px] font-bold">
                  <tr>
                    <th className="px-4 py-3.5 font-mono">ID</th>
                    <th className="px-4 py-3.5">Customer</th>
                    <th className="px-4 py-3.5">Scheme Loop</th>
                    <th className="px-4 py-3.5">Location</th>
                    <th className="px-4 py-3.5">Executive Assigned</th>
                    <th className="px-4 py-3.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-sans">
                  {filteredRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/30">
                      <td className="px-4 py-4 font-mono font-bold text-slate-900 dark:text-white">{req.id}</td>
                      <td className="px-4 py-4">
                        <p className="font-extrabold text-slate-900 dark:text-white">{req.name}</p>
                        <p className="text-[10px] text-slate-400 font-mono">{req.mobile}</p>
                      </td>
                      <td className="px-4 py-4">
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          {req.current_sim} → <span className="text-emerald-500 font-black">{req.port_sim}</span>
                        </span>
                        <span className="block text-[9px] text-slate-400">Recharge: {req.recharge_status}</span>
                      </td>
                      <td className="px-4 py-4 max-w-xs truncate" title={req.address}>
                        <p className="font-bold text-slate-700 dark:text-slate-300">{req.city}</p>
                        <p className="text-[10px] text-slate-400 truncate">{req.address}</p>
                        {req.pincode && (
                          <p className="text-[9px] text-slate-400 font-mono mt-0.5">
                            {req.state || "Maharashtra"} - <strong className="text-emerald-600 dark:text-emerald-400">{req.pincode}</strong>
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4 font-semibold">
                        {req.assigned_staff ? (
                          <div className="flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            <div>
                              <p className="text-slate-800 dark:text-slate-200">{req.assigned_staff_name}</p>
                              <p className="text-[10px] text-slate-400 font-mono">{req.assigned_staff}</p>
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic font-medium">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-right">
                        <span className={`inline-block px-2.5 py-0.5 text-[10px] font-black uppercase rounded-full tracking-wider ${
                          req.request_status === "Pending"
                            ? "bg-amber-100 text-amber-900 dark:bg-amber-950/20 dark:text-amber-400"
                            : req.request_status === "On Going"
                            ? "bg-blue-100 text-blue-900 dark:bg-blue-950/20 dark:text-blue-400"
                            : "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/20 dark:text-emerald-400"
                        }`}>
                          {req.request_status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 3. Staff Directory tab with CRUD panel */}
      {activeTab === "staff" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Create/Edit Staff Form */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-400 font-mono">
              {editingStaffId ? "Edit Executive Info" : "Register Code Delivery Staff"}
            </h3>

            {staffError && (
              <p className="text-xs text-red-650 font-bold bg-red-50 p-2.5 rounded-xl">{staffError}</p>
            )}

            <form onSubmit={handleSaveStaff} className="space-y-4 text-xs font-semibold">
              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="Rahul Verma"
                  value={staffForm.name}
                  onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                  className="mt-1 block w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-4 py-2.5 text-xs text-slate-950 dark:text-white focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Mobile Contact</label>
                <input
                  type="tel"
                  required
                  placeholder="9822334455"
                  value={staffForm.mobile}
                  onChange={(e) => setStaffForm({ ...staffForm, mobile: e.target.value.replace(/\D/g, "") })}
                  className="mt-1 block w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-4 py-2.5 text-xs text-slate-950 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Gmail Address (OAuth Verification)</label>
                <input
                  type="email"
                  required
                  placeholder="staff@gmail.com"
                  value={staffForm.gmail}
                  onChange={(e) => setStaffForm({ ...staffForm, gmail: e.target.value })}
                  className="mt-1 block w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-4 py-2.5 text-xs text-slate-950 dark:text-white"
                />
              </div>

              <div className="flex gap-4 pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-750">
                  <input
                    type="checkbox"
                    checked={staffForm.verified}
                    onChange={(e) => setStaffForm({ ...staffForm, verified: e.target.checked })}
                    className="w-4 h-4 rounded-md border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Verified Account</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-750">
                  <input
                    type="checkbox"
                    checked={staffForm.active}
                    onChange={(e) => setStaffForm({ ...staffForm, active: e.checked })}
                    className="w-4 h-4 rounded-md border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Active / Duty Status</span>
                </label>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="w-full bg-slate-950 text-white dark:bg-white dark:text-slate-950 hover:opacity-90 py-3 rounded-xl text-xs font-bold transition shadow-xs"
                >
                  {editingStaffId ? "Update Staff Entry" : "Register On-Duty Agent"}
                </button>
                {editingStaffId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingStaffId(null);
                      setStaffForm({ name: "", mobile: "", gmail: "", verified: true, active: true });
                    }}
                    className="p-3 border border-slate-250 text-slate-500 rounded-xl hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Directory Listings */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-400 font-mono">Duty Staff Database Listing</h3>
            
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {staffList.map((s) => (
                <div key={s.id} className="py-4 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="font-extrabold text-slate-900 dark:text-white text-base leading-snug">{s.name}</p>
                      <span className={`px-1.5 py-0.5 text-[8px] font-black uppercase rounded-md tracking-wider ${
                        s.verified ? "bg-emerald-100 text-emerald-900" : "bg-red-150 text-red-900"
                      }`}>
                        {s.verified ? "Verified Verify" : "Unverified"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-mono">Email: {s.gmail} | Ph: {s.mobile}</p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => handleEditStaff(s)}
                      className="p-2 text-slate-500 hover:text-blue-500 rounded-lg transition hover:bg-slate-100 dark:hover:bg-slate-900 border border-slate-200/50 dark:border-slate-800/50"
                      title="Edit Staff Member"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteStaff(s.id)}
                      className="p-2 text-slate-500 hover:text-red-550 rounded-lg transition hover:bg-slate-100 dark:hover:bg-slate-900 border border-slate-200/50 dark:border-slate-800/50"
                      title="De-register Staff Member"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. Operators Providers tab */}
      {activeTab === "operators" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* SIM operators CRUD Form */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-400 font-mono">
              {editingOpId ? "Edit SIM operator" : "Add Allowed SIM operator"}
            </h3>

            {opError && (
              <p className="text-xs text-red-650 font-bold bg-red-50 p-2.5 rounded-xl">{opError}</p>
            )}

            <form onSubmit={handleSaveOperator} className="space-y-3 font-semibold">
              <div>
                <label className="block text-[10px] uppercase font-black text-slate-500 mb-1">Operator Brand Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Jio"
                  value={opName}
                  onChange={(e) => setOpName(e.target.value)}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-4 py-2.5 text-xs text-slate-950 dark:text-white"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="w-full bg-slate-950 text-white dark:bg-white dark:text-slate-950 py-2.5 rounded-xl text-xs font-bold transition hover:opacity-90"
                >
                  {editingOpId ? "Update SIM operator" : "Register SIM Operator"}
                </button>
                {editingOpId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingOpId(null);
                      setOpName("");
                    }}
                    className="px-3 border text-slate-500 border-slate-250 rounded-xl"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>

          <div className="lg:col-span-8 bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-400 font-mono">Authorized SIM Telecomm Operators</h3>
            
            <div className="divide-y divide-slate-100 dark:divide-slate-800 font-sans">
              {operators.map((op) => (
                <div key={op.id} className="py-3.5 flex items-center justify-between">
                  <div>
                    <span className="font-extrabold text-slate-900 dark:text-white mb-0.5 block">{op.name}</span>
                    <span className="text-[10px] font-mono text-slate-400 uppercase">Provider ID: {op.id}</span>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setEditingOpId(op.id);
                        setOpName(op.name);
                      }}
                      className="p-2 text-slate-400 hover:text-blue-500"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteOperator(op.id)}
                      className="p-2 text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. Recharge Options Management tab */}
      {(activeTab === "recharge font" || activeTab === "recharge") && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Recharge option CRUD Form */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-400 font-mono">
              {editingOptionId ? "Edit Recharge Option" : "Add Recharge Option"}
            </h3>

            {optionError && (
              <p className="text-xs text-red-650 font-bold bg-red-50 p-2.5 rounded-xl">{optionError}</p>
            )}

            <form onSubmit={handleSaveOption} className="space-y-4 font-semibold">
              <div>
                <label className="block text-[10px] uppercase font-black text-slate-500 mb-1">Option Label / Description</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Yes (Needs current scheme)"
                  value={optionForm.label}
                  onChange={(e) => setOptionForm({ ...optionForm, label: e.target.value })}
                  className="block w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-4 py-2.5 text-xs text-slate-950 dark:text-white focus:outline-hidden focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900 rounded-xl">
                <div>
                  <span className="block text-[11px] font-bold text-slate-850 dark:text-white">Enable Option?</span>
                  <span className="text-[9px] text-slate-400 font-medium">Controls visible list in Customer form</span>
                </div>
                <input
                  type="checkbox"
                  checked={optionForm.active}
                  onChange={(e) => setOptionForm({ ...optionForm, active: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-600 accent-emerald-600"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="w-full bg-slate-950 text-white dark:bg-white dark:text-slate-950 py-2.5 rounded-xl text-xs font-bold transition hover:opacity-90"
                >
                  {editingOptionId ? "Update Option" : "Create Option"}
                </button>
                {editingOptionId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingOptionId(null);
                      setOptionForm({ label: "", active: true, sort_order: 1 });
                    }}
                    className="px-3 border text-slate-500 border-slate-250 rounded-xl text-xs"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>

          <div className="lg:col-span-8 bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-400 font-mono">Dynamic Dropdown Options</h3>
                <p className="text-[10px] text-slate-400">Drag or click arrows to sort priorities. Changes sync instantly.</p>
              </div>
              <span className="text-[10px] px-2.5 py-1 font-mono font-bold uppercase rounded-full bg-slate-100 dark:bg-slate-900 text-slate-500">
                {(rechargeOptions || []).length} Options
              </span>
            </div>
            
            <div className="divide-y divide-slate-100 dark:divide-slate-800 font-sans">
              {(rechargeOptions || []).map((ro, index) => (
                <div 
                  key={ro.id} 
                  draggable
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => handleDrop(e, index)}
                  className={`py-3 flex items-center justify-between group transition-all duration-150 ${
                    draggedIndex === index ? "bg-slate-100/50 opacity-50 border-y-2 border-dashed border-emerald-500/50" : "hover:bg-slate-50/50 dark:hover:bg-slate-900/30"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {/* Drag Handle */}
                    <div className="cursor-grab text-slate-350 hover:text-slate-500 p-1">
                      <GripVertical className="w-4 h-4" />
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-900 dark:text-white text-xs">{ro.label}</span>
                        <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold ${
                          ro.active 
                            ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400" 
                            : "bg-slate-100 dark:bg-slate-900 text-slate-400"
                        }`}>
                          {ro.active ? "Active" : "Disabled"}
                        </span>
                      </div>
                      <span className="text-[9px] font-mono text-slate-400 uppercase">Sort Order: {ro.sort_order} | ID: {ro.id}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    {/* Move Up/Down buttons */}
                    <div className="flex flex-col sm:flex-row gap-0.5 mr-2">
                      <button
                        onClick={() => handleMoveOption(index, "up")}
                        disabled={index === 0}
                        title="Move Up"
                        className={`p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-850 ${
                          index === 0 ? "text-slate-300 dark:text-slate-800 cursor-not-allowed" : "text-slate-500 hover:text-emerald-600"
                        }`}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleMoveOption(index, "down")}
                        disabled={index === (rechargeOptions || []).length - 1}
                        title="Move Down"
                        className={`p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-850 ${
                          index === (rechargeOptions || []).length - 1 ? "text-slate-300 dark:text-slate-800 cursor-not-allowed" : "text-slate-500 hover:text-emerald-600"
                        }`}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      onClick={() => {
                        setEditingOptionId(ro.id);
                        setOptionForm({ label: ro.label, active: ro.active, sort_order: ro.sort_order });
                      }}
                      className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/20 rounded-lg transition"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteOption(ro.id)}
                      className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === "supabase" && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-sky-500 font-mono">Integration Suite</span>
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-white mt-1 font-sans">Supabase Live Connection Panel</h2>
                <p className="text-xs text-slate-500 font-sans">View live status, verify PostgreSQL structures, manage authentication, and synchronize tables.</p>
              </div>
              <button
                type="button"
                onClick={fetchSupabaseStatus}
                disabled={supabaseLoading}
                className="px-4 py-2 bg-slate-950 hover:bg-slate-900 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
              >
                {supabaseLoading ? "Refreshing..." : "Re-Verify Connection"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Status Summary */}
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 font-mono">System Report Status</h3>
                  {supabaseReport?.connected ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 px-2.5 py-1 rounded-full font-mono">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      ONLINE / CONNECTED
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-rose-600 bg-rose-50 dark:bg-rose-950/20 px-2.5 py-1 rounded-full font-mono animate-pulse">
                      <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                      DISCONNECTED / STANDBY
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-slate-50 dark:bg-slate-900/30 p-4 rounded-2xl border border-slate-100 dark:border-slate-900">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">Supabase URL</span>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1 truncate">https://budqgrtgbimhtnljxraa.supabase.co</p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900/30 p-4 rounded-2xl border border-slate-100 dark:border-slate-900">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">Project ID</span>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1 font-mono">budqgrtgbimhtnljxraa</p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900/30 p-4 rounded-2xl border border-slate-100 dark:border-slate-900">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">Auth System Integration</span>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1 truncate">
                      {supabaseReport ? supabaseReport.authStatus : "Pending Check..."}
                    </p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900/30 p-4 rounded-2xl border border-slate-100 dark:border-slate-900">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">Realtime Live Status</span>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1">
                      {supabaseReport ? supabaseReport.realtimeStatus : "Pending Check..."}
                    </p>
                  </div>
                </div>

                {/* Tables Found Status */}
                <div className="space-y-4">
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-400 font-mono border-t border-slate-100 dark:border-slate-800 pt-4">Supabase DB Relational Schema verification</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      { key: "mnp_config", label: "Configuration Params (mnp_config)" },
                      { key: "mnp_operators", label: "SIM Providers Registry (mnp_operators)" },
                      { key: "mnp_staff", label: "Staff Directory Records (mnp_staff)" },
                      { key: "mnp_requests", label: "Customer Port Requests (mnp_requests)" },
                      { key: "mnp_recharge_options", label: "Dropdown Options (mnp_recharge_options)" }
                    ].map((tbl) => {
                      const isFound = supabaseReport?.tables?.[tbl.key as keyof typeof supabaseReport.tables] ?? false;
                      return (
                        <div key={tbl.key} className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-100 dark:border-slate-850">
                          <div>
                            <p className="text-xs font-extrabold text-slate-800 dark:text-slate-200">{tbl.label}</p>
                            <span className="text-[9px] font-mono text-slate-400">table: {tbl.key}</span>
                          </div>
                          {isFound ? (
                            <span className="flex items-center gap-1 text-[9px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 px-2 py-0.5 rounded-full font-mono">
                              <Check className="w-3.5 h-3.5" /> FOUND
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-[9px] font-bold text-rose-500 bg-rose-50 dark:bg-rose-950/20 px-2 py-0.5 rounded-full font-mono">
                              <AlertCircle className="w-3.5 h-3.5" /> MISSING
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Connection Errors list if any */}
                {supabaseReport?.errors && supabaseReport.errors.length > 0 && (
                  <div className="bg-rose-50 dark:bg-rose-950/10 border border-rose-150 dark:border-rose-900/30 p-4 rounded-2xl space-y-1">
                    <span className="text-xs font-bold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4" /> Detected Setup Anomalies
                    </span>
                    <ul className="list-disc list-inside text-[11px] text-rose-600 dark:text-rose-400 space-y-1">
                      {supabaseReport.errors.map((err, idx) => (
                        <li key={idx}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            {/* Sync Manager and Schema Setup Guide */}
            <div className="space-y-6">
              {/* Sync Actions Card */}
              <div className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 font-mono">Supabase Sync Engine</h3>
                <p className="text-[11px] text-slate-500 leading-relaxed font-sans">
                  Bulk sync local <code>db.json</code> state (requests, staff directory, sim providers, recharge rules) directly into Supabase. All future client modifications will automatically dual-write to Supabase live.
                </p>

                {syncStatus && (
                  <div className={`p-3.5 rounded-xl border text-[11px] font-bold font-sans ${
                    syncStatus.success 
                      ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-900/30 text-emerald-700 dark:text-emerald-400" 
                      : "bg-rose-50 dark:bg-rose-950/20 border-rose-100 dark:border-rose-900/30 text-rose-700 dark:text-rose-400"
                  }`}>
                    {syncStatus.message}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleSyncAllToSupabase}
                  disabled={syncing}
                  className="w-full py-3 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {syncing ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                      Synchronizing State...
                    </>
                  ) : (
                    "Sync Local Data to Supabase"
                  )}
                </button>
              </div>

              {/* RLS, Auth, Schema Copy Guide */}
              <div className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 font-mono">Postgres Table Init Guide</h3>
                <p className="text-[11px] text-slate-500 leading-relaxed font-sans">
                  If tables are reported as <span className="text-rose-500 font-bold">MISSING</span>, open the SQL Editor inside your Supabase dashboard and execute this statement to create them:
                </p>
                <div className="bg-slate-950 text-slate-300 p-3 rounded-xl font-mono text-[9px] overflow-x-auto max-h-48 whitespace-pre border border-slate-800 leading-relaxed">
{`-- Create tables for doorstep porting
CREATE TABLE IF NOT EXISTS mnp_config (
  key VARCHAR(100) PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mnp_operators (
  id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(100) UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS mnp_staff (
  id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  mobile VARCHAR(30) NOT NULL,
  gmail VARCHAR(150) UNIQUE NOT NULL,
  verified BOOLEAN DEFAULT true,
  active BOOLEAN DEFAULT true,
  latitude DOUBLE PRECISION DEFAULT 19.0760,
  longitude DOUBLE PRECISION DEFAULT 72.8777
);

CREATE TABLE IF NOT EXISTS mnp_recharge_options (
  id VARCHAR(100) PRIMARY KEY,
  label VARCHAR(255) NOT NULL,
  active BOOLEAN DEFAULT true,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS mnp_requests (
  id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  mobile VARCHAR(30) NOT NULL,
  current_sim VARCHAR(50) NOT NULL,
  port_sim VARCHAR(50) NOT NULL,
  recharge_status VARCHAR(255) DEFAULT 'Yes',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  city VARCHAR(100),
  address TEXT,
  state VARCHAR(150),
  pincode VARCHAR(30),
  request_status VARCHAR(50) DEFAULT 'Pending',
  assigned_staff VARCHAR(150) REFERENCES mnp_staff(gmail) ON DELETE SET NULL,
  assigned_staff_name VARCHAR(150),
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Turn off RLS for testing or create public policies
ALTER TABLE mnp_config DISABLE ROW LEVEL SECURITY;
ALTER TABLE mnp_operators DISABLE ROW LEVEL SECURITY;
ALTER TABLE mnp_staff DISABLE ROW LEVEL SECURITY;
ALTER TABLE mnp_recharge_options DISABLE ROW LEVEL SECURITY;
ALTER TABLE mnp_requests DISABLE ROW LEVEL SECURITY;`}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
