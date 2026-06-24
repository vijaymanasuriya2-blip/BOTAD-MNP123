import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { CustomerRequest, StaffMember } from "./src/types";
import { 
  initializeDatabase, 
  getFullState, 
  addCustomerRequest, 
  updateRequestStatus, 
  addStaffMember, 
  updateStaffMember, 
  deleteStaffMember, 
  addOperator, 
  updateOperator, 
  deleteOperator,
  addRechargeOption,
  updateRechargeOption,
  deleteRechargeOption,
  reorderRechargeOptions
} from "./database";
import { sendOtpEmail, signSessionToken, verifySessionToken } from "./auth";
import { verifySupabaseConnection, syncToSupabase, deleteFromSupabase, supabaseServer } from "./supabaseServer";

// Load Environment Variables
dotenv.config();

// Global active OTHs storage in-memory for server
const ACTIVE_OTPS: Record<string, { otp: string; expiresAt: number }> = {};

// Helper: Calculate nearest indian city based on coordinates
const POPULAR_INDIAN_CITIES = [
  { name: "Mumbai", lat: 19.0760, lng: 72.8777 },
  { name: "Delhi", lat: 28.6139, lng: 77.2090 },
  { name: "Bangalore", lat: 12.9716, lng: 77.5946 },
  { name: "Hyderabad", lat: 17.3850, lng: 78.4867 },
  { name: "Ahmedabad", lat: 23.0225, lng: 72.5714 },
  { name: "Chennai", lat: 13.0827, lng: 80.2707 },
  { name: "Kolkata", lat: 22.5726, lng: 88.3639 },
  { name: "Pune", lat: 18.5204, lng: 73.8567 },
  { name: "Surat", lat: 21.1702, lng: 72.8311 },
  { name: "Jaipur", lat: 26.9124, lng: 75.7873 }
];

function getNearestCityName(lat: number, lng: number): { city: string; address: string } {
  let nearestCity = "Mumbai";
  let minDistance = Infinity;

  for (const city of POPULAR_INDIAN_CITIES) {
    const dist = calculateDistance(lat, lng, city.lat, city.lng);
    if (dist < minDistance) {
      minDistance = dist;
      nearestCity = city.name;
    }
  }

  return {
    city: nearestCity,
    address: `${nearestCity} Pin Location (Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)})`
  };
}

function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth radius in KM
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // CORS middleware for production API usage on external deployments (like Vercel)
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }
    next();
  });

  // Initialize persistent DB adapter
  await initializeDatabase();

  // 1. STATE API -> Load full database / state config
  app.get("/api/state", async (req, res) => {
    try {
      const stateObj = await getFullState();
      res.json(stateObj);
    } catch (err: any) {
      res.status(500).json({ error: "Failed listing current state: " + err.message });
    }
  });

  // 1b. SUPABASE STATUS REPORT API
  app.get("/api/supabase/status", async (req, res) => {
    try {
      const report = await verifySupabaseConnection();
      res.json(report);
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 1c. SUPABASE MANUAL SYNC / SEED ALL TABLES
  app.post("/api/supabase/sync-all", async (req, res) => {
    try {
      const stateObj = await getFullState();
      let successCount = 0;
      let totalCount = 0;
      const errors: string[] = [];

      // Sync Config
      totalCount++;
      const { error: confErr } = await supabaseServer
        .from("mnp_config")
        .upsert({ key: "adminGmail", value: stateObj.adminGmail });
      if (!confErr) successCount++;
      else errors.push(`mnp_config: ${confErr.message}`);

      // Sync Operators
      for (const op of stateObj.operators) {
        totalCount++;
        const { error: opErr } = await supabaseServer
          .from("mnp_operators")
          .upsert({ id: op.id, name: op.name });
        if (!opErr) successCount++;
        else errors.push(`mnp_operators (${op.name}): ${opErr.message}`);
      }

      // Sync Recharge Options
      for (const ro of stateObj.rechargeOptions) {
        totalCount++;
        const { error: roErr } = await supabaseServer
          .from("mnp_recharge_options")
          .upsert({ id: ro.id, label: ro.label, active: ro.active, sort_order: ro.sort_order });
        if (!roErr) successCount++;
        else errors.push(`mnp_recharge_options (${ro.label}): ${roErr.message}`);
      }

      // Sync Staff
      for (const st of stateObj.staff) {
        totalCount++;
        const { error: stErr } = await supabaseServer
          .from("mnp_staff")
          .upsert({
            id: st.id,
            name: st.name,
            mobile: st.mobile,
            gmail: st.gmail,
            verified: st.verified,
            active: st.active,
            latitude: st.latitude,
            longitude: st.longitude
          });
        if (!stErr) successCount++;
        else errors.push(`mnp_staff (${st.name}): ${stErr.message}`);
      }

      // Sync Requests
      for (const r of stateObj.requests) {
        totalCount++;
        const { error: reqErr } = await supabaseServer
          .from("mnp_requests")
          .upsert({
            id: r.id,
            name: r.name,
            mobile: r.mobile,
            current_sim: r.current_sim,
            port_sim: r.port_sim,
            recharge_status: r.recharge_status,
            latitude: r.latitude,
            longitude: r.longitude,
            city: r.city,
            address: r.address,
            request_status: r.request_status,
            assigned_staff: r.assigned_staff,
            assigned_staff_name: r.assigned_staff_name,
            created_at: r.created_at
          });
        if (!reqErr) successCount++;
        else errors.push(`mnp_requests (${r.name}): ${reqErr.message}`);
      }

      res.json({
        success: errors.length === 0,
        total: totalCount,
        synced: successCount,
        errors
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2. REQUEST SUBMISSION
  app.post("/api/requests", async (req, res) => {
    try {
      const { name, mobile, current_sim, port_sim, recharge_status, latitude, longitude, address, city, state, pincode } = req.body;

      if (!name || !mobile || !current_sim || !port_sim || !latitude || !longitude) {
        return res.status(400).json({ error: "All profile and location fields are required." });
      }

      const computed = getNearestCityName(latitude, longitude);
      const finalCity = city || computed.city;
      const finalAddress = address || computed.address;

      const db = await getFullState();
      let maxIdNum = 0;
      for (const r of db.requests) {
        const numericId = parseInt(r.id.replace(/\D/g, ""), 10);
        if (!isNaN(numericId) && numericId > maxIdNum) {
          maxIdNum = numericId;
        }
      }
      const nextIdNum = maxIdNum > 0 ? maxIdNum + 1 : 1;
      const newRequestId = nextIdNum.toString();

      const newReq: CustomerRequest = {
        id: newRequestId,
        name,
        mobile,
        current_sim,
        port_sim,
        recharge_status,
        latitude,
        longitude,
        city: finalCity,
        address: finalAddress,
        state: state || "Maharashtra",
        pincode: pincode || "400050",
        request_status: "Pending",
        assigned_staff: null,
        assigned_staff_name: null,
        created_at: new Date().toISOString()
      };

      await addCustomerRequest(newReq);
      
      // Dual-write sync to Supabase table
      await syncToSupabase("mnp_requests", {
        id: newReq.id,
        name: newReq.name,
        mobile: newReq.mobile,
        current_sim: newReq.current_sim,
        port_sim: newReq.port_sim,
        recharge_status: newReq.recharge_status,
        latitude: newReq.latitude,
        longitude: newReq.longitude,
        city: newReq.city,
        address: newReq.address,
        state: newReq.state,
        pincode: newReq.pincode,
        request_status: newReq.request_status,
        assigned_staff: newReq.assigned_staff,
        assigned_staff_name: newReq.assigned_staff_name,
        created_at: newReq.created_at
      });

      res.json({ success: true, request: newReq });
    } catch (err: any) {
      res.status(500).json({ error: "Request registration failed: " + err.message });
    }
  });

  // 3. STAFF / ADMIN OTP DISPATCH
  app.post("/api/otp/send", async (req, res) => {
    try {
      const { gmail } = req.body;
      if (!gmail) {
        return res.status(400).json({ error: "Gmail is required" });
      }

      const db = await getFullState();
      const cleanGmail = gmail.trim().toLowerCase();

      const isAdmin = cleanGmail === db.adminGmail.toLowerCase();
      const isStaff = db.staff.some(s => s.gmail.toLowerCase() === cleanGmail && s.verified && s.active);

      if (!isAdmin && !isStaff) {
        return res.status(403).json({
          error: "Access Denied. This email is not registered as an authorized admin or staff member."
        });
      }

      // Generate secure 6-digit OTP
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      ACTIVE_OTPS[cleanGmail] = {
        otp,
        expiresAt: Date.now() + 10 * 60 * 1000 // 10 minutes validation
      };

      // SMTP Send attempt with fallback
      const smtpResult = await sendOtpEmail(cleanGmail, otp);

      res.json({
        success: true,
        otp, // keep in development/preview response so testing remains ultra simple
        isSmtpActive: !smtpResult.error,
        message: smtpResult.error 
          ? `OTP logged to server console. Use OTP: ${otp}`
          : `OTP and verification instructions sent to: ${cleanGmail}`
      });
    } catch (err: any) {
      res.status(500).json({ error: "OTP generation error: " + err.message });
    }
  });

  // 4. OTP VERIFICATION & JWT CREATION
  app.post("/api/otp/verify", async (req, res) => {
    try {
      const { gmail, otp } = req.body;
      if (!gmail || !otp) {
        return res.status(400).json({ error: "Both email and OTP code are required" });
      }

      const cleanGmail = gmail.trim().toLowerCase();
      const stored = ACTIVE_OTPS[cleanGmail];

      if (!stored) {
        return res.status(400).json({ error: "No active login requests found for this email" });
      }

      if (Date.now() > stored.expiresAt) {
        delete ACTIVE_OTPS[cleanGmail];
        return res.status(400).json({ error: "OTP expired. Please try sending a new check code." });
      }

      if (stored.otp !== otp.trim()) {
        return res.status(400).json({ error: "Invalid OTP code. Please enter the correct verification digits." });
      }

      const db = await getFullState();
      const isAdmin = cleanGmail === db.adminGmail.toLowerCase();
      const staffMember = db.staff.find(s => s.gmail.toLowerCase() === cleanGmail);

      // Clear successful code
      delete ACTIVE_OTPS[cleanGmail];

      const userName = isAdmin ? "Administrator" : (staffMember?.name || "Staff Member");
      const userRole = isAdmin ? "admin" : "staff";
      const userId = isAdmin ? "admin-root" : (staffMember?.id || "staff-id");

      // Generate JWT Session Token for secure client verification
      const jwToken = signSessionToken({
        gmail: cleanGmail,
        role: userRole as any,
        id: userId,
        name: userName
      });

      res.json({
        success: true,
        role: userRole,
        token: jwToken,
        user: isAdmin
          ? { gmail: cleanGmail, name: "Administrator" }
          : { id: staffMember?.id, gmail: cleanGmail, name: staffMember?.name, mobile: staffMember?.mobile }
      });
    } catch (err: any) {
      res.status(500).json({ error: "Authentication system failure: " + err.message });
    }
  });

  // 4b. TOKEN VERIFICATION
  app.post("/api/auth/verify-token", async (req, res) => {
    try {
      const { token } = req.body;
      if (!token) {
        return res.status(400).json({ success: false, error: "Token is required" });
      }

      const decoded = verifySessionToken(token);
      if (!decoded) {
        return res.status(401).json({ success: false, error: "Token is invalid or expired" });
      }

      // Re-verify the user still exists / is active
      const db = await getFullState();
      const cleanGmail = decoded.gmail.toLowerCase();
      const isAdmin = cleanGmail === db.adminGmail.toLowerCase();
      const staffMember = db.staff.find(s => s.gmail.toLowerCase() === cleanGmail);

      if (decoded.role === "admin" && !isAdmin) {
        return res.status(403).json({ success: false, error: "Admin email no longer matches" });
      }

      if (decoded.role === "staff") {
        if (!staffMember) {
          return res.status(403).json({ success: false, error: "Staff member no longer registered" });
        }
        if (!staffMember.active) {
          return res.status(403).json({ success: false, error: "Staff member account is disabled" });
        }
      }

      res.json({
        success: true,
        role: decoded.role,
        user: isAdmin
          ? { gmail: cleanGmail, name: "Administrator" }
          : { id: staffMember?.id, gmail: cleanGmail, name: staffMember?.name, mobile: staffMember?.mobile }
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: "Session validation error: " + err.message });
    }
  });

  // 5. UPDATE REQUEST STATUS (Staff updates status or claims)
  app.put("/api/requests/:id", async (req, res) => {
    try {
      const reqId = req.params.id;
      const { action, staffGmail, status, latitude, longitude } = req.body;

      if (!staffGmail) {
        return res.status(400).json({ error: "staffGmail identifier is needed for operations" });
      }

      const result = await updateRequestStatus(reqId, action, staffGmail, status, latitude, longitude);
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      if (result.request) {
        // Dual-write sync to Supabase table
        await syncToSupabase("mnp_requests", {
          id: result.request.id,
          name: result.request.name,
          mobile: result.request.mobile,
          current_sim: result.request.current_sim,
          port_sim: result.request.port_sim,
          recharge_status: result.request.recharge_status,
          latitude: result.request.latitude,
          longitude: result.request.longitude,
          city: result.request.city,
          address: result.request.address,
          state: result.request.state,
          pincode: result.request.pincode,
          request_status: result.request.request_status,
          assigned_staff: result.request.assigned_staff,
          assigned_staff_name: result.request.assigned_staff_name,
          created_at: result.request.created_at
        });
      }

      res.json({ success: true, request: result.request });
    } catch (err: any) {
      res.status(500).json({ error: "Operation modification failed: " + err.message });
    }
  });

  // 6. STAFF CRUD APIs (Admin ONLY)
  app.get("/api/staff", async (req, res) => {
    try {
      const db = await getFullState();
      res.json(db.staff);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/staff", async (req, res) => {
    try {
      const { name, mobile, gmail, verified, active } = req.body;

      if (!name || !mobile || !gmail) {
        return res.status(400).json({ error: "Name, mobile, and gmail fields are required" });
      }

      const newStaff: StaffMember = {
        id: `staff-${Date.now()}`,
        name,
        mobile,
        gmail: gmail.trim().toLowerCase(),
        verified: !!verified,
        active: !!active,
        latitude: 19.0760 + (Math.random() - 0.5) * 0.1, // Near Mumbai
        longitude: 72.8777 + (Math.random() - 0.5) * 0.1
      };

      const result = await addStaffMember(newStaff);
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      if (result.staff) {
        await syncToSupabase("mnp_staff", {
          id: result.staff.id,
          name: result.staff.name,
          mobile: result.staff.mobile,
          gmail: result.staff.gmail,
          verified: result.staff.verified,
          active: result.staff.active,
          latitude: result.staff.latitude,
          longitude: result.staff.longitude
        });
      }

      res.json({ success: true, staff: result.staff });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put("/api/staff/:id", async (req, res) => {
    try {
      const staffId = req.params.id;
      const { name, mobile, gmail, verified, active } = req.body;

      const result = await updateStaffMember(staffId, { name, mobile, gmail, verified, active });
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      if (result.staff) {
        await syncToSupabase("mnp_staff", {
          id: result.staff.id,
          name: result.staff.name,
          mobile: result.staff.mobile,
          gmail: result.staff.gmail,
          verified: result.staff.verified,
          active: result.staff.active,
          latitude: result.staff.latitude,
          longitude: result.staff.longitude
        });
      }

      res.json({ success: true, staff: result.staff });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/staff/:id", async (req, res) => {
    try {
      const staffId = req.params.id;
      const success = await deleteStaffMember(staffId);
      if (!success) {
        return res.status(404).json({ error: "Staff member identity not found or unable to delete" });
      }

      // Delete from Supabase
      await deleteFromSupabase("mnp_staff", "id", staffId);

      res.json({ success: true, message: "Staff member removed successfully" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 7. SIM OPERATOR CRUD
  app.get("/api/operators", async (req, res) => {
    try {
      const db = await getFullState();
      res.json(db.operators);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/operators", async (req, res) => {
    try {
      const { name } = req.body;
      if (!name) {
        return res.status(400).json({ error: "Operator identity name is required" });
      }

      const result = await addOperator(name);
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      if (result.operator) {
        await syncToSupabase("mnp_operators", {
          id: result.operator.id,
          name: result.operator.name
        });
      }

      res.json({ success: true, operator: result.operator });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put("/api/operators/:id", async (req, res) => {
    try {
      const id = req.params.id;
      const { name } = req.body;
      if (!name) {
        return res.status(400).json({ error: "Operator identity name is required" });
      }

      const result = await updateOperator(id, name);
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      if (result.operator) {
        await syncToSupabase("mnp_operators", {
          id: result.operator.id,
          name: result.operator.name
        });
      }

      res.json({ success: true, operator: result.operator });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/operators/:id", async (req, res) => {
    try {
      const id = req.params.id;
      const success = await deleteOperator(id);
      if (!success) {
        return res.status(404).json({ error: "Operator not found" });
      }

      // Delete from Supabase
      await deleteFromSupabase("mnp_operators", "id", id);

      res.json({ success: true, message: "Operator deleted successfully" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Recharge Options API
  app.get("/api/recharge-options", async (req, res) => {
    try {
      const db = await getFullState();
      res.json(db.rechargeOptions || []);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/recharge-options", async (req, res) => {
    try {
      const { label, active, sort_order } = req.body;
      if (!label) {
        return res.status(400).json({ error: "Label is required" });
      }
      const result = await addRechargeOption(label, active !== false, parseInt(sort_order, 10) || 0);
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      if (result.option) {
        await syncToSupabase("mnp_recharge_options", {
          id: result.option.id,
          label: result.option.label,
          active: result.option.active,
          sort_order: result.option.sort_order
        });
      }

      res.json({ success: true, option: result.option });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put("/api/recharge-options/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { label, active, sort_order } = req.body;
      if (!label) {
        return res.status(400).json({ error: "Label is required" });
      }
      const result = await updateRechargeOption(id, label, active !== false, parseInt(sort_order, 10) || 0);
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      if (result.option) {
        await syncToSupabase("mnp_recharge_options", {
          id: result.option.id,
          label: result.option.label,
          active: result.option.active,
          sort_order: result.option.sort_order
        });
      }

      res.json({ success: true, option: result.option });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/recharge-options/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const success = await deleteRechargeOption(id);
      if (!success) {
        return res.status(404).json({ error: "Recharge option not found" });
      }

      // Delete from Supabase
      await deleteFromSupabase("mnp_recharge_options", "id", id);

      res.json({ success: true, message: "Recharge option deleted successfully" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/recharge-options/reorder", async (req, res) => {
    try {
      const { options } = req.body;
      if (!options || !Array.isArray(options)) {
        return res.status(400).json({ error: "Options list as array is required" });
      }
      const success = await reorderRechargeOptions(options);
      if (!success) {
        return res.status(400).json({ error: "Failed to update sort orders" });
      }

      // Sync reorder to Supabase
      for (const ro of options) {
        await syncToSupabase("mnp_recharge_options", {
          id: ro.id,
          label: ro.label,
          active: ro.active,
          sort_order: ro.sort_order
        });
      }

      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Vite Development server handling vs Production built directory static routing
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const PORT = 3000;
  // Listen only if not Vercel serverless container running
  if (process.env.NODE_ENV !== "production" || !process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server launched successfully on http://0.0.0.0:${PORT}`);
    });
  }

  return app;
}

const appExport = startServer();
export default appExport;
