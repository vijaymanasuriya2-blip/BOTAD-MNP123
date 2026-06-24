import React, { useState, useEffect } from "react";
import { CustomerRequest, StaffMember } from "../types";
import { 
  Lock, CheckCircle2, Phone, MessageSquare, MapPin, Compass, Search, LogOut, ArrowRight, ShieldCheck, Play, HelpCircle, CornerRightDown 
} from "lucide-react";

interface StaffPanelProps {
  requests: CustomerRequest[];
  onActionCompleted: () => void;
  staffList: StaffMember[];
  latestDevOtp?: string; // Latest generated OTP passed down to help previewers
}

export default function StaffPanel({ requests, onActionCompleted, staffList, latestDevOtp }: StaffPanelProps) {
  // Login flow
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  
  // Authenticated State
  const [loggedInStaff, setLoggedInStaff] = useState<{ id: string; gmail: string; name: string; mobile: string } | null>(null);

  // Staff simulation coordinates
  const [staffLat, setStaffLat] = useState(19.0800); // Nearby Bandra Mumbai
  const [staffLng, setStaffLng] = useState(72.8800);

  // Quick action states
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Read saved authentication from local storage on mount
  useEffect(() => {
    const saved = localStorage.getItem("mnp_auth_staff");
    if (saved) {
      try {
        setLoggedInStaff(JSON.parse(saved));
      } catch (e) {
        localStorage.removeItem("mnp_auth_staff");
      }
    }
  }, []);

  // Set default simulated location based on logged in staff item structure if found
  useEffect(() => {
    if (loggedInStaff) {
      const dbMatch = staffList.find(s => s.gmail.toLowerCase() === loggedInStaff.gmail.toLowerCase());
      if (dbMatch && dbMatch.latitude && dbMatch.longitude) {
        setStaffLat(dbMatch.latitude);
        setStaffLng(dbMatch.longitude);
      }
    }
  }, [loggedInStaff, staffList]);

  // Hidden requests for clean dashboard list view
  const [hiddenRequestIds, setHiddenRequestIds] = useState<string[]>([]);
  const [showHidden, setShowHidden] = useState(false);

  // Load hidden request IDs from local storage when loggedInStaff changes
  useEffect(() => {
    if (loggedInStaff) {
      const savedHidden = localStorage.getItem(`mnp_hidden_requests_${loggedInStaff.gmail.toLowerCase()}`);
      if (savedHidden) {
        try {
          setHiddenRequestIds(JSON.parse(savedHidden));
        } catch (e) {
          setHiddenRequestIds([]);
        }
      } else {
        setHiddenRequestIds([]);
      }
    } else {
      setHiddenRequestIds([]);
    }
  }, [loggedInStaff]);

  const handleHideRequest = (requestId: string) => {
    if (!loggedInStaff) return;
    const nextHidden = [...hiddenRequestIds, requestId];
    setHiddenRequestIds(nextHidden);
    localStorage.setItem(`mnp_hidden_requests_${loggedInStaff.gmail.toLowerCase()}`, JSON.stringify(nextHidden));
  };

  const handleUnhideRequest = (requestId: string) => {
    if (!loggedInStaff) return;
    const nextHidden = hiddenRequestIds.filter(id => id !== requestId);
    setHiddenRequestIds(nextHidden);
    localStorage.setItem(`mnp_hidden_requests_${loggedInStaff.gmail.toLowerCase()}`, JSON.stringify(nextHidden));
  };

  // Handle Send OTP
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);

    if (!email.trim()) {
      setErrorMsg("Please enter your registered Gmail identifier.");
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
        // Expose the OTP in visual banner to make preview frictionless!
        if (data.otp) {
          setDevOtpHint(data.otp);
        }
      } else {
        setErrorMsg(data.error || "Email unauthorized. Ask the Admin to register you inside the Staff Directory.");
      }
    } catch (err) {
      setErrorMsg("Unable to communicate with authentication server.");
    } finally {
      setLoading(false);
    }
  };

  // Handle Verify OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);

    if (!otp.trim()) {
      setErrorMsg("Please enter the 6-digit OTP code.");
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gmail: email.trim(), otp: otp.trim() })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.role === "staff") {
          const staffUserObj = data.user;
          setLoggedInStaff(staffUserObj);
          localStorage.setItem("mnp_auth_staff", JSON.stringify(staffUserObj));
          localStorage.setItem("mnp_auth_token", data.token);
          localStorage.setItem("mnp_auth_role", "staff");
          // Update URL hash to staff panel to secure role navigation
          window.location.hash = "#/staff";
          // Reset states
          setEmail("");
          setOtp("");
          setOtpSent(false);
          setDevOtpHint("");
        } else {
          setErrorMsg("Unauthorized role mapping. Please perform administrator checks on Admin Panel.");
        }
      } else {
        setErrorMsg(data.error || "Failed verifying OTP. Please match the exact code.");
      }
    } catch (err) {
      setErrorMsg("Failed to connect with verify API.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setLoggedInStaff(null);
    localStorage.removeItem("mnp_auth_staff");
    localStorage.removeItem("mnp_auth_token");
    localStorage.removeItem("mnp_auth_role");
    window.location.hash = "#/customer";
  };

  // Harversine formula to render distance live in dashboard
  const getDistanceKM = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // Earth radius
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
        Math.cos(lat2 * (Math.PI / 180)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return (R * c).toFixed(2);
  };

  // Staff accepts customer request
  const claimRequest = async (requestId: string) => {
    if (!loggedInStaff) return;
    setErrorMsg("");
    setUpdatingId(requestId);
    try {
      const res = await fetch(`/api/requests/${requestId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "accept",
          staffGmail: loggedInStaff.gmail,
          latitude: staffLat,
          longitude: staffLng
        })
      });

      const data = await res.json();
      if (res.ok) {
        onActionCompleted();
      } else {
        alert(data.error || "Lock conflict: This request was accepted by another staff executive.");
      }
    } catch (err) {
      console.error("Error claiming request:", err);
    } finally {
      setUpdatingId(null);
    }
  };

  // Staff updates ongoing delivery state
  const editRequestStatus = async (requestId: string, newStatus: string) => {
    if (!loggedInStaff) return;
    setUpdatingId(requestId);
    try {
      const res = await fetch(`/api/requests/${requestId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_status",
          staffGmail: loggedInStaff.gmail,
          status: newStatus,
          latitude: staffLat,
          longitude: staffLng
        })
      });

      if (res.ok) {
        onActionCompleted();
      } else {
        const data = await res.json();
        alert(data.error || "Unauthorized action.");
      }
    } catch (err) {
      console.error("Error setting request status:", err);
    } finally {
      setUpdatingId(null);
    }
  };

  // Trigger simulated step closer to customer to show live tracking!
  const triggerSimStepCloser = (customerLat: number, customerLng: number) => {
    // Progressively interpolate 20% closer
    const nextLat = staffLat + (customerLat - staffLat) * 0.25;
    const nextLng = staffLng + (customerLng - staffLng) * 0.25;
    setStaffLat(parseFloat(nextLat.toFixed(5)));
    setStaffLng(parseFloat(nextLng.toFixed(5)));
  };

  // If NOT logged in, render Blinkit Styled Login Form
  if (!loggedInStaff) {
    return (
      <div className="max-w-md mx-auto bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 lg:p-8 shadow-xs space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 bg-emerald-50 dark:bg-emerald-950/20 rounded-2xl flex items-center justify-center border border-emerald-100 dark:border-emerald-800">
            <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <h2 className="text-xl font-bold text-slate-950 dark:text-white">Staff Verification Portal</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Access secure mobile portability deliveries via secure OTP checks.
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
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">Staff Gmail Address</label>
              <input
                type="email"
                required
                placeholder="staff@gmail.com"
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
              {loading ? "Authorizing..." : "Request OTP Code"}
            </button>
            <div className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-200/50 dark:border-slate-800/50 text-[11px] text-slate-500 space-y-1">
              <p className="font-bold text-slate-700 dark:text-slate-300">Quick Test Environment Notice:</p>
              <p>Registered preview staff emails: <span className="font-mono text-emerald-600 font-bold">staff@gmail.com</span> or <span className="font-mono text-emerald-600 font-bold">vijaystaff@gmail.com</span></p>
            </div>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4 animate-in fade-in-50">
            <div>
              <div className="flex justify-between">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">Secure 6-Digit OTP</label>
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

            {/* Simulated OTP Logger visually loaded for ease of sandbox previewing */}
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
              {loading ? "Verifying Token..." : "Submit Verification"}
            </button>
          </form>
        )}
      </div>
    );
  }

  // Filter requests
  const pendingRequests = requests.filter(r => r.request_status === "Pending" && !r.assigned_staff);
  const myAssignedRequests = requests.filter(r => r.assigned_staff?.toLowerCase() === loggedInStaff.gmail.toLowerCase());
  const visibleAssignedRequests = myAssignedRequests.filter(r => {
    if (showHidden) return true;
    return !hiddenRequestIds.includes(r.id);
  });

  return (
    <div className="space-y-6">
      {/* Staff Cockpit Header */}
      <div className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 rounded-2xl">
            <Compass className="w-6 h-6 shrink-0" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-400 px-2 py-0.5 rounded-full font-bold uppercase tracking-wide">
                Staff Account Active
              </span>
            </div>
            <h2 className="text-lg font-extrabold text-slate-950 dark:text-white mt-1">
              Executive: {loggedInStaff.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              Email: {loggedInStaff.gmail} | Ph: {loggedInStaff.mobile}
            </p>
          </div>
        </div>

        {/* Live coordinate simulators (fully interactive tracking simulator) */}
        <div className="flex flex-col md:flex-row items-start md:items-center gap-4 bg-slate-50 dark:bg-slate-900/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
          <div>
            <span className="text-[9px] uppercase font-black text-slate-400 tracking-widest block">Simulate GPS Executive</span>
            <div className="mt-1 flex gap-2 font-mono text-[10px] font-bold text-slate-700 dark:text-slate-200">
              <span>Lat: {staffLat.toFixed(4)}</span>
              <span>•</span>
              <span>Lng: {staffLng.toFixed(4)}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                setStaffLat(parseFloat((staffLat + 0.003).toFixed(5)));
                onActionCompleted(); // Update to parent
              }}
              className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 rounded-lg text-[10px] font-bold"
            >
              Move North ↑
            </button>
            <button
              onClick={() => {
                setStaffLat(parseFloat((staffLat - 0.003).toFixed(5)));
                onActionCompleted();
              }}
              className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 rounded-lg text-[10px] font-bold"
            >
              Move South ↓
            </button>
          </div>
          <button
            onClick={handleLogout}
            className="p-2 text-slate-400 hover:text-red-500 rounded-xl transition cursor-pointer md:ml-2"
            title="Log out of Staff Portal"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Active Ongoing Work List or Claimable Pool (Left Column) */}
        <div className="lg:col-span-12 xl:col-span-8 space-y-6">
          
          {/* Ongoing Claims Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-400 font-mono">
                My Active Deliveries ({visibleAssignedRequests.length})
              </h3>
              {hiddenRequestIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHidden(!showHidden)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                >
                  {showHidden ? "Hide Hidden Requests" : `Show Hidden Requests (${hiddenRequestIds.length})`}
                </button>
              )}
            </div>

            {visibleAssignedRequests.length === 0 ? (
              <div className="bg-slate-50 dark:bg-slate-950/20 border border-slate-200 dark:border-slate-800 text-slate-500 rounded-3xl p-8 text-center text-xs space-y-2">
                <HelpCircle className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
                <p className="font-bold text-slate-700 dark:text-slate-300">No active ports claimed</p>
                <p className="text-slate-400">Claim pending customer requests below to configure Verification & SIM dispatch.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleAssignedRequests.map((req) => {
                  const km = getDistanceKM(staffLat, staffLng, req.latitude, req.longitude);
                  return (
                    <div 
                      key={req.id} 
                      className={`bg-white dark:bg-slate-950 border rounded-3xl p-5 shadow-xs space-y-4 relative overflow-hidden transition ${
                        req.request_status === "Confirmed" 
                          ? "border-emerald-300 dark:border-emerald-900 bg-emerald-50/10" 
                          : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      {/* Card status tag */}
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="text-[10px] font-mono bg-slate-100 dark:bg-slate-900 text-slate-600 px-2 py-0.5 rounded-md font-bold uppercase">
                            {req.id}
                          </span>
                        </div>
                        <span className={`px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full ${
                          req.request_status === "On Going" 
                            ? "bg-blue-100 text-blue-900 dark:bg-blue-950/40 dark:text-blue-300"
                            : "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                        }`}>
                          {req.request_status}
                        </span>
                      </div>

                      {/* Customer info block */}
                      <div className="space-y-1">
                        <h4 className="font-extrabold text-slate-950 dark:text-white text-base leading-snug">{req.name}</h4>
                        <p className="text-xs text-slate-500 font-mono">{req.mobile}</p>
                        <p className="text-[11px] text-slate-400 flex flex-col gap-0.5">
                          <span className="flex items-start gap-1">
                            <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                            <span>{req.address}</span>
                          </span>
                          {req.pincode && (
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono ml-4.5">
                              {req.city} ({req.state || "Maharashtra"}) - <strong className="text-emerald-600 dark:text-emerald-400">{req.pincode}</strong>
                            </span>
                          )}
                        </p>
                      </div>

                      {/* Port Details */}
                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-900 p-3 rounded-2xl border border-slate-100 dark:border-slate-800">
                        <div>
                          <p className="text-[9px] text-slate-400 uppercase font-bold">Sim Loop</p>
                          <p className="font-semibold text-slate-700 dark:text-slate-300">
                            {req.current_sim} → <span className="text-emerald-500 font-black">{req.port_sim}</span>
                          </p>
                        </div>
                        <div>
                          <p className="text-[9px] text-slate-400 uppercase font-bold">Recharge Status</p>
                          <span className={`font-semibold inline-block text-[11px] ${req.recharge_status === "Yes" ? "text-emerald-600 font-black" : "text-amber-600 font-medium"}`}>
                            {req.recharge_status === "Yes" ? "Needs Active Plan" : "Inoperative"}
                          </span>
                        </div>
                      </div>

                      {/* Simulated customer distance details with GPS navigator link */}
                      <div className="flex items-center justify-between text-xs pt-1 border-t border-dashed border-slate-100 dark:border-slate-800">
                        <div className="flex flex-col">
                          <span className="text-[10px] text-slate-400">Customer Proximity</span>
                          <span className="font-mono text-emerald-600 dark:text-emerald-400 font-extrabold">{km} KM Away</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => triggerSimStepCloser(req.latitude, req.longitude)}
                          className="px-2 py-1 text-[10px] bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300 rounded-lg font-bold transition flex items-center gap-1"
                        >
                          <Compass className="w-3.5 h-3.5 animate-spin-slow" />
                          Simulate Driving Loop
                        </button>
                      </div>

                      {/* Call Actions Panel */}
                      <div className="grid grid-cols-3 gap-2 pt-2">
                        {/* Call */}
                        <a
                          href={`tel:${req.mobile}`}
                          className="py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl flex items-center justify-center gap-1 text-xs font-bold transition"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          Call
                        </a>

                        {/* WhatsApp */}
                        <a
                          href={`https://wa.me/91${req.mobile}?text=Hello%20${encodeURIComponent(req.name)},%20this%20is%20your%20MNP%20Executive%20from%20Vijay%20SIM.%20I%20am%20heading%20to%20your%20location%20at%20${encodeURIComponent(req.address)}%20for%20porting.`}
                          target="_blank"
                          rel="noreferrer"
                          className="py-2.5 bg-emerald-55 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-300 rounded-xl flex items-center justify-center gap-1 text-xs font-bold transition"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          Chat
                        </a>

                        {/* Navigation */}
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&origin=${staffLat},${staffLng}&destination=${req.latitude},${req.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="py-2.5 bg-slate-950 text-white hover:bg-slate-900 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-50 rounded-xl flex items-center justify-center gap-1 text-xs font-semibold transition"
                        >
                          <Compass className="w-3.5 h-3.5" />
                          Navigate
                        </a>
                      </div>

                      {/* Status transitions update selectors */}
                      {req.request_status === "On Going" && (
                        <div className="pt-2">
                          <button
                            type="button"
                            disabled={updatingId === req.id}
                            onClick={() => editRequestStatus(req.id, "Confirmed")}
                            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition shadow-sm cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Complete & Confirm Port Delivery
                          </button>
                        </div>
                      )}

                      {req.request_status === "Confirmed" && (
                        <div className="pt-2 flex flex-col gap-2">
                          {hiddenRequestIds.includes(req.id) ? (
                            <button
                              type="button"
                              onClick={() => handleUnhideRequest(req.id)}
                              className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition border border-slate-200 dark:border-slate-800 cursor-pointer"
                            >
                              Unhide / Show Card
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleHideRequest(req.id)}
                              className="w-full py-2.5 bg-red-50 hover:bg-red-150 dark:bg-red-950/20 dark:hover:bg-red-950/40 text-red-650 dark:text-red-400 text-xs font-extrabold rounded-xl flex items-center justify-center gap-1.5 transition border border-red-100 dark:border-red-900/30 cursor-pointer animate-in fade-in-50"
                            >
                              Delete / Hide Card
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pending Pool Section */}
          <div className="space-y-4 pt-4">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-400 font-mono">
              Pending Customer Requests Pool ({pendingRequests.length})
            </h3>

            {pendingRequests.length === 0 ? (
              <div className="bg-slate-50 dark:bg-slate-950/20 rounded-3xl p-6 text-center text-xs text-slate-400 border border-slate-100 dark:border-slate-800">
                All requests claimed! Check back later for incoming client registrations.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pendingRequests.map((req) => {
                  const km = getDistanceKM(staffLat, staffLng, req.latitude, req.longitude);
                  return (
                    <div 
                      key={req.id} 
                      className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4"
                    >
                      <div className="flex justify-between items-start">
                        <span className="text-[10px] font-mono bg-slate-100 dark:bg-slate-900 text-slate-500 px-2 py-0.5 rounded-md font-bold uppercase">
                          {req.id}
                        </span>
                        <span className="px-2 py-0.5 text-[9px] font-black uppercase tracking-wider bg-amber-50 text-amber-800 dark:bg-amber-950/20 dark:text-amber-400 rounded-md">
                          Unassigned
                        </span>
                      </div>

                      <div className="space-y-1">
                        <h4 className="font-extrabold text-slate-950 dark:text-white text-sm">{req.name}</h4>
                        <p className="text-[11px] text-slate-500 font-mono">Mobile: {req.mobile.replace(/(\d{5})(\d{5})/, "$1-$2")}</p>
                        <p className="text-[11px] text-slate-400 flex flex-col gap-0.5">
                          <span className="flex items-start gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span>{req.address}</span>
                          </span>
                          {req.pincode && (
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono ml-4.5">
                              {req.city} ({req.state || "Maharashtra"}) - <strong className="text-emerald-600 dark:text-emerald-400">{req.pincode}</strong>
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-900 p-3 rounded-2xl border border-slate-100 dark:border-slate-800">
                        <div>
                          <p className="text-[9px] text-slate-400 uppercase font-black">Port Goal</p>
                          <p className="font-bold text-slate-700 dark:text-slate-300">
                            {req.current_sim} → <span className="text-emerald-500">{req.port_sim}</span>
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[9px] text-slate-400 uppercase font-black">Staff Distance</p>
                          <p className="font-mono text-emerald-600 dark:text-emerald-400 font-black">{km} KM</p>
                        </div>
                      </div>

                      {/* Claim Button */}
                      <button
                        type="button"
                        disabled={updatingId === req.id}
                        onClick={() => claimRequest(req.id)}
                        className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold tracking-wider uppercase rounded-2xl transition shadow-sm"
                      >
                        {updatingId === req.id ? "Locking..." : "Accept Request & lock Code"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Informative Side Rules Panel (Right Column) */}
        <div className="lg:col-span-12 xl:col-span-4 space-y-4">
          <div className="bg-slate-950 text-white rounded-3xl p-6 space-y-4 relative overflow-hidden border border-slate-800">
            <h4 className="text-sm font-black uppercase tracking-widest text-emerald-400">Locking Policy Rulebook</h4>
            <div className="space-y-3 text-xs text-slate-300">
              <p className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0"></span>
                <span>Once one staff member accepts a request, no other staff member can accept it. The request becomes <strong>locked</strong> and assigned immediately.</span>
              </p>
              <p className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0"></span>
                <span>You can track distance in real-time. Move closer using the <strong>Simulate GPS Executive</strong> panel coordinate triggers.</span>
              </p>
              <p className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0"></span>
                <span>Trigger the 1-click doorstep <strong>WhatsApp Integration</strong> link to coordinates, auto-populating dispatch texts.</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
