import React, { useState, useEffect } from "react";
import LocationPicker from "./LocationPicker";
import { CustomerRequest, SimOperator, RechargeOption } from "../types";
import { 
  ArrowRightLeft, Sparkles, User, Phone, CheckSquare, XCircle, Clock, CheckCircle2, Search, ArrowRight, CornerDownRight, Landmark, Navigation, MapPin, Home, Globe
} from "lucide-react";

interface CustomerPanelProps {
  operators: SimOperator[];
  rechargeOptions: RechargeOption[];
  onSubmitted: () => void;
}

export default function CustomerPanel({ operators, rechargeOptions, onSubmitted }: CustomerPanelProps) {
  // Input fields state
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [currentSim, setCurrentSim] = useState("Jio");
  const [portSim, setPortSim] = useState("Airtel");
  const [rechargeStatus, setRechargeStatus] = useState("");
  const [latitude, setLatitude] = useState(19.0760);
  const [longitude, setLongitude] = useState(72.8777);
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");
  const [isLocationConfirmed, setIsLocationConfirmed] = useState(false);

  // Status check state
  const [searchId, setSearchId] = useState("");
  const [searchedRequest, setSearchedRequest] = useState<CustomerRequest | null>(null);
  const [searchError, setSearchError] = useState("");

  // Submission messages
  const [submitting, setSubmitting] = useState(false);
  const [newRequest, setNewRequest] = useState<CustomerRequest | null>(null);
  const [formError, setFormError] = useState("");

  // Sync state drop downs with loaded operators if available
  useEffect(() => {
    if (operators.length >= 2) {
      setCurrentSim(operators[0].name);
      setPortSim(operators[1].name);
    }
  }, [operators]);

  const activeOptions = rechargeOptions && rechargeOptions.length > 0
    ? rechargeOptions.filter(o => o.active)
    : [
        { id: "ro-1", label: "Yes (Needs current scheme)", active: true, sort_order: 1 },
        { id: "ro-2", label: "Yes (Recharge Required)", active: true, sort_order: 2 },
        { id: "ro-3", label: "No Recharge Required", active: true, sort_order: 3 },
        { id: "ro-4", label: "Already Recharged", active: true, sort_order: 4 },
        { id: "ro-5", label: "Custom Option", active: true, sort_order: 5 }
      ];

  // Set default recharge option when options load or change
  useEffect(() => {
    const active = activeOptions.filter(o => o.active);
    if (active.length > 0 && !rechargeStatus) {
      setRechargeStatus(active[0].label);
    }
  }, [rechargeOptions]);

  const handleLocationConfirm = (lat: number, lng: number, addr: string, ct: string, st: string, pin: string) => {
    setLatitude(lat);
    setLongitude(lng);
    setAddress(addr);
    setCity(ct);
    setStateName(st);
    setPincode(pin);
    setIsLocationConfirmed(true);
  };

  const handleLocationMove = () => {
    setIsLocationConfirmed(false);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setNewRequest(null);

    // Validations
    if (!name.trim()) {
      setFormError("Please enter your full customer name.");
      return;
    }
    if (!mobile.trim() || mobile.length < 10) {
      setFormError("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (currentSim === portSim) {
      setFormError("Current operator and Ported operator cannot be identical.");
      return;
    }
    if (!isLocationConfirmed) {
      setFormError("Delivery address not confirmed. Please adjust the map pin and click 'Confirm & Lock Selected Coordinates'.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          mobile: mobile.trim(),
          current_sim: currentSim,
          port_sim: portSim,
          recharge_status: rechargeStatus,
          latitude,
          longitude,
          address,
          city,
          state: stateName,
          pincode
        })
      });

      const data = await response.json();
      if (response.ok && data.success) {
        setNewRequest(data.request);
        // Reset form
        setName("");
        setMobile("");
        setIsLocationConfirmed(false);
        onSubmitted(); // Notify parent to refresh state
      } else {
        setFormError(data.error || "An error occurred during submission.");
      }
    } catch (err) {
      console.error("Error submitting MNP request:", err);
      setFormError("Server connection error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSearchStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError("");
    setSearchedRequest(null);

    if (!searchId.trim()) {
      setSearchError("Please enter a valid Request ID.");
      return;
    }

    try {
      const response = await fetch("/api/state");
      const db = await response.json();
      const match = db.requests.find((r: CustomerRequest) => r.id.toLowerCase() === searchId.trim().toLowerCase());
      if (match) {
        setSearchedRequest(match);
      } else {
        setSearchError("No active requests found with this Request ID.");
      }
    } catch (err) {
      setSearchError("Failed to fetch live updates from server.");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Column: Input Form */}
      <div className="lg:col-span-7 bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 lg:p-8 shadow-xs space-y-6">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-emerald-100 dark:bg-emerald-950/30 rounded-2xl">
            <ArrowRightLeft className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-950 dark:text-white font-sans tracking-tight">
              Create New MNP request
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Submit your Mobile Number Porting instructions and secure your next-gen SIM arrival.
            </p>
          </div>
        </div>

        {formError && (
          <div className="p-4 bg-red-50 dark:bg-red-950/20 text-red-800 dark:text-red-300 rounded-2xl text-xs font-semibold flex items-center gap-2">
            <XCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-5">
          {/* Main User inputs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Full Name</label>
              <div className="mt-1.5 relative rounded-2xl shadow-xs">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                  <User className="w-4 h-4 text-slate-400" />
                </span>
                <input
                  type="text"
                  required
                  placeholder="Vijay Manasuriya"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="block w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 pl-11 pr-4 py-3 text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:border-slate-950 dark:focus:border-white focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Mobile Number</label>
              <div className="mt-1.5 relative rounded-2xl shadow-xs">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                  <Phone className="w-4 h-4 text-slate-400" />
                </span>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  placeholder="9876543210"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))}
                  className="block w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 pl-11 pr-4 py-3 text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:border-slate-950 dark:focus:border-white focus:outline-hidden font-mono"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Current SIM Operator</label>
              <select
                value={currentSim}
                onChange={(e) => setCurrentSim(e.target.value)}
                className="mt-1.5 block w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-4 py-3 text-sm text-slate-950 dark:text-white focus:outline-hidden"
              >
                {operators.map((op) => (
                  <option key={op.id} value={op.name}>
                    {op.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 font-sans">Port To SIM Operator</label>
              <select
                value={portSim}
                onChange={(e) => setPortSim(e.target.value)}
                className="mt-1.5 block w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-4 py-3 text-sm text-slate-950 dark:text-white focus:outline-hidden"
              >
                {operators.map((op) => (
                  <option key={op.id} value={op.name}>
                    {op.name}
                  </option>
                ))}
              </select>
            </div>

            <div id="recharge-status-form-group" className="relative group">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Recharge Available?</label>
              <select
                value={rechargeStatus}
                onChange={(e) => setRechargeStatus(e.target.value)}
                className="mt-1.5 block w-full rounded-2xl border border-emerald-500/30 dark:border-emerald-500/20 bg-slate-50 dark:bg-slate-900 px-4 py-3 text-sm text-slate-950 dark:text-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-hidden transition-all duration-200"
              >
                {activeOptions.map((opt) => (
                  <option key={opt.id} value={opt.label}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <span className="absolute -bottom-4 right-2 text-[8px] text-emerald-500 font-semibold opacity-0 group-hover:opacity-100 transition-opacity">
                Dynamic Option Loaded
              </span>
            </div>
          </div>

          {/* Location Picker Section */}
          <div className="pt-2">
            <LocationPicker 
              onConfirm={handleLocationConfirm} 
              onMapMove={handleLocationMove} 
              initialLat={latitude} 
              initialLng={longitude} 
            />
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={submitting}
            className={`w-full py-4 text-xs font-extrabold tracking-wider uppercase rounded-2xl text-white shadow-md transition-all duration-300 ${
              isLocationConfirmed
                ? "bg-slate-950 hover:bg-slate-900 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-50 cursor-pointer"
                : "bg-slate-300 dark:bg-slate-800 cursor-not-allowed text-slate-500 dark:text-slate-400"
            }`}
          >
            {submitting ? "Submitting Request..." : "Submit My MNP Request (Free)"}
          </button>
        </form>

        {/* Success Popup Card after customer submits request */}
        {newRequest && (
          <div className="p-6 bg-emerald-50 dark:bg-emerald-950/20 border-2 border-dashed border-emerald-300 dark:border-emerald-800 rounded-3xl space-y-4 animate-in fade-in-50 duration-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <h3 className="text-base font-extrabold text-emerald-900 dark:text-emerald-300">
                MNP Request Generated!
              </h3>
            </div>
            <p className="text-xs text-emerald-800 dark:text-emerald-400">
              Your request was registered successfully. Save the request ID below to get live updates on dispatch.
            </p>
            <div className="p-4 bg-white dark:bg-slate-900 border border-emerald-100 dark:border-emerald-950 rounded-2xl flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 font-mono">Request Tracking ID</span>
                <p className="text-lg font-black text-slate-950 dark:text-white font-mono mt-0.5">{newRequest.id}</p>
              </div>
              <button
                onClick={() => {
                  setSearchId(newRequest.id);
                  setSearchedRequest(newRequest);
                }}
                className="px-4 py-2 text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition"
              >
                Track Now
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Status Tracker Input / Quick Information */}
      <div className="lg:col-span-5 space-y-6">
        {/* Track Request Status Section */}
        <div className="bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-extrabold text-slate-950 dark:text-white flex items-center gap-1.5 font-sans">
              <Search className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Track MNP Request Live
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Enter your Request Number to check porting status and track live delivery.
            </p>
          </div>

          <form onSubmit={handleSearchStatus} className="flex gap-2">
            <input
              type="text"
              placeholder="e.g. 5"
              value={searchId}
              onChange={(e) => setSearchId(e.target.value)}
              className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-950 dark:text-white font-mono uppercase tracking-wider grow focus:border-slate-950 focus:outline-hidden"
            />
            <button
              type="submit"
              className="bg-slate-950 text-white hover:bg-slate-900 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 rounded-xl px-4 py-2 text-xs font-extrabold shadow-sm transition"
            >
              Verify Status
            </button>
          </form>

          {searchError && (
            <p className="text-xs text-red-600 font-semibold">{searchError}</p>
          )}

          {/* Searched Request Status Card layout */}
          {searchedRequest && (
            <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 space-y-3 animate-in slide-in-from-top-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-slate-500 uppercase">Status Tracking</span>
                <span className={`px-2.5 py-1 text-[10px] font-black uppercase rounded-full tracking-wider ${
                  searchedRequest.request_status === "Pending"
                    ? "bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
                    : searchedRequest.request_status === "On Going"
                    ? "bg-blue-100 text-blue-900 dark:bg-blue-950/40 dark:text-blue-300"
                    : "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                }`}>
                  {searchedRequest.request_status}
                </span>
              </div>

              <div className="space-y-1 pb-2 border-b border-dashed border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-400">Customer Details</p>
                <p className="text-sm font-bold text-slate-950 dark:text-white">{searchedRequest.name}</p>
                <p className="text-[11px] font-mono text-slate-500">{searchedRequest.mobile}</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400">Current Operator</span>
                  <p className="font-semibold text-red-600 dark:text-red-400">{searchedRequest.current_sim}</p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400">Porting To</span>
                  <p className="font-semibold text-emerald-600 dark:text-emerald-400">{searchedRequest.port_sim}</p>
                </div>
              </div>

              <div className="pt-2 text-[11px] text-slate-500">
                <p className="flex items-center gap-1 font-sans">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  Address: {searchedRequest.address}
                </p>
              </div>

              {searchedRequest.assigned_staff ? (
                <div className="mt-3 p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="text-[10px] text-slate-400 block mb-0.5">Assigned Delivery Agent</span>
                  <p className="font-bold text-slate-950 dark:text-white">{searchedRequest.assigned_staff_name}</p>
                  <p className="text-[10px] text-slate-500 font-mono">Email: {searchedRequest.assigned_staff}</p>
                </div>
              ) : (
                <div className="mt-2 p-3 bg-amber-50/50 dark:bg-amber-950/10 rounded-xl border border-amber-200/50 dark:border-amber-800/10 text-[10px] text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Waiting for free delivery staff to accept your request.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Informative visual cards in Blinkit Mode */}
        <div className="bg-emerald-600 text-white rounded-3xl p-6 relative overflow-hidden shadow-md">
          <div className="absolute -right-6 -bottom-6 w-32 h-32 bg-emerald-500/20 rounded-full blur-xl pointer-events-none"></div>
          <p className="text-xs uppercase tracking-widest font-mono font-bold text-emerald-300">Fast MNP Guarantee</p>
          <h4 className="text-lg font-extrabold mt-1 font-sans tracking-tight leading-snug">
            Express 2-Hour Doorstep SIM Delivery
          </h4>
          <p className="text-emerald-100 text-xs mt-2 leading-relaxed">
            Our active field staff accepts your request immediately and completes verification at your doorstep within 120 minutes with zero hassle.
          </p>
          <div className="mt-4 flex gap-3 text-[10px] font-mono font-black uppercase text-emerald-300">
            <span className="flex items-center gap-1">✔ 0 Porting Fees</span>
            <span className="flex items-center gap-1">✔ Instant Activation</span>
          </div>
        </div>
      </div>
    </div>
  );
}
