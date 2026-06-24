import { Pool } from "pg";
import fs from "fs";
import path from "path";
import { CustomerRequest, StaffMember, SimOperator, RechargeOption } from "./src/types";

const DB_FILE = path.join(process.cwd(), "db.json");

// Core local schema fallback
interface DatabaseSchema {
  requests: CustomerRequest[];
  staff: StaffMember[];
  operators: SimOperator[];
  rechargeOptions: RechargeOption[];
  adminGmail: string;
}

const DEFAULT_DB: DatabaseSchema = {
  requests: [
    {
      id: "1",
      name: "Aarav Sharma",
      mobile: "9876543210",
      current_sim: "Vi",
      port_sim: "Jio",
      recharge_status: "Yes",
      latitude: 19.0760,
      longitude: 72.8777,
      city: "Mumbai",
      address: "Bandra West, Mumbai, Maharashtra 400050",
      request_status: "Pending",
      assigned_staff: null,
      assigned_staff_name: null,
      created_at: new Date(Date.now() - 4 * 3600000).toISOString()
    },
    {
      id: "2",
      name: "Priyanka Patel",
      mobile: "9123456789",
      current_sim: "Airtel",
      port_sim: "Vi",
      recharge_status: "No",
      latitude: 19.1256,
      longitude: 72.8256,
      city: "Mumbai",
      address: "Andheri West, Mumbai, Maharashtra 400053",
      request_status: "On Going",
      assigned_staff: "staff@gmail.com",
      assigned_staff_name: "Rahul Verma",
      created_at: new Date(Date.now() - 12 * 3600000).toISOString()
    },
    {
      id: "3",
      name: "Kabir Singh",
      mobile: "8887776665",
      current_sim: "BSNL",
      port_sim: "Airtel",
      recharge_status: "Yes",
      latitude: 28.6139,
      longitude: 77.2090,
      city: "Delhi",
      address: "Connaught Place, New Delhi, Delhi 110001",
      request_status: "Confirmed",
      assigned_staff: "staff@gmail.com",
      assigned_staff_name: "Rahul Verma",
      created_at: new Date(Date.now() - 24 * 3600000).toISOString()
    }
  ],
  staff: [
    {
      id: "staff-1",
      name: "Rahul Verma",
      mobile: "9822334455",
      gmail: "staff@gmail.com",
      verified: true,
      active: true,
      latitude: 19.0805,
      longitude: 72.8825
    },
    {
      id: "staff-2",
      name: "Amit Patel",
      mobile: "9811223344",
      gmail: "vijaystaff@gmail.com",
      verified: true,
      active: true,
      latitude: 19.1300,
      longitude: 72.8300
    }
  ],
  operators: [
    { id: "op-1", name: "Jio" },
    { id: "op-2", name: "Airtel" },
    { id: "op-3", name: "Vi" },
    { id: "op-4", name: "BSNL" }
  ],
  rechargeOptions: [
    { id: "ro-1", label: "Yes (Needs current scheme)", active: true, sort_order: 1 },
    { id: "ro-2", label: "Yes (Recharge Required)", active: true, sort_order: 2 },
    { id: "ro-3", label: "No Recharge Required", active: true, sort_order: 3 },
    { id: "ro-4", label: "Already Recharged", active: true, sort_order: 4 },
    { id: "ro-5", label: "Custom Option", active: true, sort_order: 5 }
  ],
  adminGmail: "vijaymanasuriya1@gmail.com"
};

let pool: Pool | null = null;
let usePostgres = false;

// Initialize Postgres connection if database URL is defined
export async function initializeDatabase() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.log("No DATABASE_URL environment variable found. Falling back to local db.json persistence.");
    return;
  }

  try {
    pool = new Pool({
      connectionString: dbUrl,
      ssl: {
        rejectUnauthorized: false
      }
    });

    // Test connection
    const client = await pool.connect();
    console.log("Successfully connected to PostgreSQL/Supabase Database!");
    
    // Auto-create Tables if missing
    await client.query(`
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

      CREATE TABLE IF NOT EXISTS mnp_recharge_options (
        id VARCHAR(100) PRIMARY KEY,
        label VARCHAR(255) NOT NULL,
        active BOOLEAN DEFAULT true,
        sort_order INTEGER DEFAULT 0
      );
    `);

    // Alter column to handle longer dynamic recharge labels if existing table has VARCHAR(20)
    try {
      await client.query("ALTER TABLE mnp_requests ALTER COLUMN recharge_status TYPE VARCHAR(255)");
    } catch (colErr) {
      // Column might already be widened or table not yet created completely
    }

    // Insert Default adminGmail if missing
    const adminRes = await client.query("SELECT * FROM mnp_config WHERE key = 'adminGmail'");
    if (adminRes.rowCount === 0) {
      await client.query("INSERT INTO mnp_config (key, value) VALUES ('adminGmail', 'vijaymanasuriya1@gmail.com')");
    }

    // Populate default staff if tables are completely empty (Seed data)
    const staffCount = await client.query("SELECT COUNT(*) FROM mnp_staff");
    if (parseInt(staffCount.rows[0].count, 10) === 0) {
      for (const member of DEFAULT_DB.staff) {
        await client.query(
          "INSERT INTO mnp_staff (id, name, mobile, gmail, verified, active, latitude, longitude) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
          [member.id, member.name, member.mobile, member.gmail, member.verified, member.active, member.latitude, member.longitude]
        );
      }
    }

    // Populate operators if empty
    const opCount = await client.query("SELECT COUNT(*) FROM mnp_operators");
    if (parseInt(opCount.rows[0].count, 10) === 0) {
      for (const op of DEFAULT_DB.operators) {
        await client.query("INSERT INTO mnp_operators (id, name) VALUES ($1, $2)", [op.id, op.name]);
      }
    }

    // Populate default requests if empty
    const reqCount = await client.query("SELECT COUNT(*) FROM mnp_requests");
    if (parseInt(reqCount.rows[0].count, 10) === 0) {
      for (const r of DEFAULT_DB.requests) {
        await client.query(
          "INSERT INTO mnp_requests (id, name, mobile, current_sim, port_sim, recharge_status, latitude, longitude, city, address, state, pincode, request_status, assigned_staff, assigned_staff_name, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)",
          [r.id, r.name, r.mobile, r.current_sim, r.port_sim, r.recharge_status, r.latitude, r.longitude, r.city, r.address, r.state, r.pincode, r.request_status, r.assigned_staff, r.assigned_staff_name, r.created_at]
        );
      }
    }

    // Populate default recharge options if empty
    const roCount = await client.query("SELECT COUNT(*) FROM mnp_recharge_options");
    if (parseInt(roCount.rows[0].count, 10) === 0) {
      for (const ro of DEFAULT_DB.rechargeOptions) {
        await client.query(
          "INSERT INTO mnp_recharge_options (id, label, active, sort_order) VALUES ($1, $2, $3, $4)",
          [ro.id, ro.label, ro.active, ro.sort_order]
        );
      }
    }

    client.release();
    usePostgres = true;
    console.log("PostgreSQL setup completed successfully and tables are verified/populated!");
  } catch (err: any) {
    console.error("Failed to connect or migrate PostgreSQL Database. Falling back to db.json local file.", err.message || err);
    usePostgres = false;
  }
}

// Local JSON file DB helper fallbacks
function readLocalDB(): DatabaseSchema {
  try {
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2), "utf8");
      return DEFAULT_DB;
    }
    const raw = fs.readFileSync(DB_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed.rechargeOptions) {
      parsed.rechargeOptions = DEFAULT_DB.rechargeOptions;
    }
    return parsed;
  } catch (err) {
    console.error("Error reading database file, returning defaults:", err);
    return DEFAULT_DB;
  }
}

function writeLocalDB(data: DatabaseSchema) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    console.error("Error writing database file:", err);
  }
}

// Global High Level DB API Router implementations
export async function getFullState(): Promise<DatabaseSchema> {
  if (usePostgres && pool) {
    try {
      const client = await pool.connect();
      
      const configRes = await client.query("SELECT value FROM mnp_config WHERE key = 'adminGmail'");
      const adminGmail = configRes.rows[0]?.value || "vijaymanasuriya1@gmail.com";

      const staffRes = await client.query("SELECT * FROM mnp_staff ORDER BY name ASC");
      const staff: StaffMember[] = staffRes.rows.map(row => ({
        id: row.id,
        name: row.name,
        mobile: row.mobile,
        gmail: row.gmail,
        verified: row.verified,
        active: row.active,
        latitude: row.latitude,
        longitude: row.longitude
      }));

      const opRes = await client.query("SELECT * FROM mnp_operators");
      const operators: SimOperator[] = opRes.rows.map(row => ({
        id: row.id,
        name: row.name
      }));

      const roRes = await client.query("SELECT * FROM mnp_recharge_options ORDER BY sort_order ASC, label ASC");
      const rechargeOptions: RechargeOption[] = roRes.rows.map(row => ({
        id: row.id,
        label: row.label,
        active: row.active,
        sort_order: row.sort_order
      }));

      const reqRes = await client.query("SELECT * FROM mnp_requests ORDER BY created_at DESC");
      const requests: CustomerRequest[] = reqRes.rows.map(row => ({
        id: row.id,
        name: row.name,
        mobile: row.mobile,
        current_sim: row.current_sim,
        port_sim: row.port_sim,
        recharge_status: row.recharge_status,
        latitude: row.latitude,
        longitude: row.longitude,
        city: row.city,
        address: row.address,
        state: row.state,
        pincode: row.pincode,
        request_status: row.request_status,
        assigned_staff: row.assigned_staff,
        assigned_staff_name: row.assigned_staff_name,
        created_at: new Date(row.created_at).toISOString()
      }));

      client.release();
      return { adminGmail, staff, operators, rechargeOptions, requests };
    } catch (err) {
      console.error("Postgres error in getFullState, reverting to local DB file:", err);
    }
  }

  return readLocalDB();
}

export async function addCustomerRequest(req: CustomerRequest): Promise<boolean> {
  if (usePostgres && pool) {
    try {
      const client = await pool.connect();
      await client.query(
        `INSERT INTO mnp_requests (
          id, name, mobile, current_sim, port_sim, recharge_status, 
          latitude, longitude, city, address, state, pincode, request_status, 
          assigned_staff, assigned_staff_name, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
        [
          req.id, req.name, req.mobile, req.current_sim, req.port_sim, req.recharge_status,
          req.latitude, req.longitude, req.city, req.address, req.state, req.pincode, req.request_status,
          req.assigned_staff, req.assigned_staff_name, req.created_at
        ]
      );
      client.release();
      return true;
    } catch (err) {
      console.error("Postgres error adding customer request:", err);
    }
  }

  const db = readLocalDB();
  db.requests.unshift(req);
  writeLocalDB(db);
  return true;
}

export async function updateRequestStatus(
  reqId: string, 
  action: "accept" | "update_status", 
  staffGmail: string, 
  status?: string, 
  latitude?: number, 
  longitude?: number
): Promise<{ success: boolean; request?: CustomerRequest; error?: string }> {
  
  if (usePostgres && pool) {
    try {
      const client = await pool.connect();
      
      const resReq = await client.query("SELECT * FROM mnp_requests WHERE id = $1", [reqId]);
      if (resReq.rowCount === 0) {
        client.release();
        return { success: false, error: "Request not found." };
      }
      
      const targetReq = resReq.rows[0];

      if (action === "accept") {
        if (targetReq.assigned_staff) {
          client.release();
          return { success: false, error: "Locked: This request was already accepted by another staff member." };
        }

        const resStaff = await client.query("SELECT * FROM mnp_staff WHERE LOWER(gmail) = LOWER($1)", [staffGmail]);
        if (resStaff.rowCount === 0) {
          client.release();
          return { success: false, error: "Staff member identity not found." };
        }

        const staffMember = resStaff.rows[0];
        
        await client.query(
          "UPDATE mnp_requests SET assigned_staff = $1, assigned_staff_name = $2, request_status = 'On Going' WHERE id = $3",
          [staffMember.gmail, staffMember.name, reqId]
        );

        if (latitude !== undefined && longitude !== undefined) {
          await client.query(
            "UPDATE mnp_staff SET latitude = $1, longitude = $2 WHERE gmail = $3",
            [latitude, longitude, staffMember.gmail]
          );
        }
      } else if (action === "update_status") {
        if (targetReq.assigned_staff?.toLowerCase() !== staffGmail.toLowerCase()) {
          client.release();
          return { success: false, error: "Unauthorized: You are not assigned to this request." };
        }

        await client.query(
          "UPDATE mnp_requests SET request_status = $1 WHERE id = $2",
          [status, reqId]
        );

        if (latitude !== undefined && longitude !== undefined) {
          await client.query(
            "UPDATE mnp_staff SET latitude = $1, longitude = $2 WHERE gmail = $3",
            [latitude, longitude, staffGmail]
          );
        }
      }

      const updatedRes = await client.query("SELECT * FROM mnp_requests WHERE id = $1", [reqId]);
      const updatedRow = updatedRes.rows[0];
      client.release();

      return {
        success: true,
        request: {
          id: updatedRow.id,
          name: updatedRow.name,
          mobile: updatedRow.mobile,
          current_sim: updatedRow.current_sim,
          port_sim: updatedRow.port_sim,
          recharge_status: updatedRow.recharge_status,
          latitude: updatedRow.latitude,
          longitude: updatedRow.longitude,
          city: updatedRow.city,
          address: updatedRow.address,
          state: updatedRow.state,
          pincode: updatedRow.pincode,
          request_status: updatedRow.request_status,
          assigned_staff: updatedRow.assigned_staff,
          assigned_staff_name: updatedRow.assigned_staff_name,
          created_at: new Date(updatedRow.created_at).toISOString()
        }
      };
    } catch (err: any) {
      console.error("Postgres error updating request status:", err);
      return { success: false, error: "Database transaction failure: " + (err.message || err) };
    }
  }

  // File fallback
  const db = readLocalDB();
  const requestIndex = db.requests.findIndex(r => r.id === reqId);
  if (requestIndex === -1) {
    return { success: false, error: "Request not found." };
  }

  const targetReq = db.requests[requestIndex];

  if (action === "accept") {
    if (targetReq.assigned_staff) {
      return { success: false, error: "Locked: This request was already accepted by another staff member." };
    }

    const activeStaff = db.staff.find(s => s.gmail.toLowerCase() === staffGmail.toLowerCase());
    if (!activeStaff) {
      return { success: false, error: "Staff member identity not found." };
    }

    targetReq.assigned_staff = activeStaff.gmail;
    targetReq.assigned_staff_name = activeStaff.name;
    targetReq.request_status = "On Going";

    if (latitude && longitude) {
      activeStaff.latitude = latitude;
      activeStaff.longitude = longitude;
    }
  } else if (action === "update_status") {
    if (targetReq.assigned_staff?.toLowerCase() !== staffGmail.toLowerCase()) {
      return { success: false, error: "Unauthorized: You are not assigned to this request." };
    }

    if (status === "Pending" || status === "On Going" || status === "Confirmed") {
      targetReq.request_status = status as any;
    } else {
      return { success: false, error: "Invalid status code provided." };
    }

    if (latitude && longitude) {
      const activeStaff = db.staff.find(s => s.gmail.toLowerCase() === staffGmail.toLowerCase());
      if (activeStaff) {
        activeStaff.latitude = latitude;
        activeStaff.longitude = longitude;
      }
    }
  }

  writeLocalDB(db);
  return { success: true, request: targetReq };
}

export async function addStaffMember(member: StaffMember): Promise<{ success: boolean; staff?: StaffMember; error?: string }> {
  if (usePostgres && pool) {
    try {
      const client = await pool.connect();
      // Check duplicate
      const dup = await client.query("SELECT id FROM mnp_staff WHERE LOWER(gmail) = LOWER($1)", [member.gmail]);
      if (dup.rowCount > 0) {
        client.release();
        return { success: false, error: "A staff member with this email already exists" };
      }

      await client.query(
        "INSERT INTO mnp_staff (id, name, mobile, gmail, verified, active, latitude, longitude) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        [member.id, member.name, member.mobile, member.gmail, member.verified, member.active, member.latitude, member.longitude]
      );
      client.release();
      return { success: true, staff: member };
    } catch (err: any) {
      console.error("Postgres error adding staff member:", err);
      return { success: false, error: err.message || "Database connection failure" };
    }
  }

  const db = readLocalDB();
  if (db.staff.some(s => s.gmail.toLowerCase() === member.gmail.toLowerCase())) {
    return { success: false, error: "A staff member with this email already exists" };
  }
  db.staff.push(member);
  writeLocalDB(db);
  return { success: true, staff: member };
}

export async function updateStaffMember(
  id: string, 
  data: Partial<StaffMember>
): Promise<{ success: boolean; staff?: StaffMember; error?: string }> {
  
  if (usePostgres && pool) {
    try {
      const client = await pool.connect();
      
      const checkStaff = await client.query("SELECT * FROM mnp_staff WHERE id = $1", [id]);
      if (checkStaff.rowCount === 0) {
        client.release();
        return { success: false, error: "Staff member not found" };
      }

      const current = checkStaff.rows[0];
      const name = data.name !== undefined ? data.name : current.name;
      const mobile = data.mobile !== undefined ? data.mobile : current.mobile;
      const gmail = data.gmail !== undefined ? data.gmail.trim().toLowerCase() : current.gmail;
      const verified = data.verified !== undefined ? data.verified : current.verified;
      const active = data.active !== undefined ? data.active : current.active;

      // Uniqueness check
      const dup = await client.query("SELECT id FROM mnp_staff WHERE LOWER(gmail) = LOWER($1) AND id <> $2", [gmail, id]);
      if (dup.rowCount > 0) {
        client.release();
        return { success: false, error: "Another staff member is already using this email" };
      }

      await client.query(
        "UPDATE mnp_staff SET name = $1, mobile = $2, gmail = $3, verified = $4, active = $5 WHERE id = $6",
        [name, mobile, gmail, verified, active, id]
      );

      const latest = await client.query("SELECT * FROM mnp_staff WHERE id = $1", [id]);
      client.release();
      const updatedRow = latest.rows[0];

      return {
        success: true,
        staff: {
          id: updatedRow.id,
          name: updatedRow.name,
          mobile: updatedRow.mobile,
          gmail: updatedRow.gmail,
          verified: updatedRow.verified,
          active: updatedRow.active,
          latitude: updatedRow.latitude,
          longitude: updatedRow.longitude
        }
      };
    } catch (err: any) {
      console.error("Postgres error updating staff member:", err);
      return { success: false, error: err.message || "Database connection failure" };
    }
  }

  const db = readLocalDB();
  const index = db.staff.findIndex(s => s.id === id);
  if (index === -1) {
    return { success: false, error: "Staff member not found" };
  }

  const cleanGmail = data.gmail ? data.gmail.trim().toLowerCase() : db.staff[index].gmail;
  const duplicate = db.staff.find((s, idx) => s.gmail.toLowerCase() === cleanGmail && idx !== index);
  if (duplicate) {
    return { success: false, error: "Another staff member is already using this email" };
  }

  db.staff[index] = {
    ...db.staff[index],
    name: data.name !== undefined ? data.name : db.staff[index].name,
    mobile: data.mobile !== undefined ? data.mobile : db.staff[index].mobile,
    gmail: cleanGmail,
    verified: data.verified !== undefined ? !!data.verified : db.staff[index].verified,
    active: data.active !== undefined ? !!data.active : db.staff[index].active
  };

  writeLocalDB(db);
  return { success: true, staff: db.staff[index] };
}

export async function deleteStaffMember(id: string): Promise<boolean> {
  if (usePostgres && pool) {
    try {
      const client = await pool.connect();
      await client.query("DELETE FROM mnp_staff WHERE id = $1", [id]);
      client.release();
      return true;
    } catch (err) {
      console.error("Postgres error deleting staff member:", err);
    }
  }

  const db = readLocalDB();
  const initialLength = db.staff.length;
  db.staff = db.staff.filter(s => s.id !== id);
  writeLocalDB(db);
  return db.staff.length < initialLength;
}

export async function addOperator(name: string): Promise<{ success: boolean; operator?: SimOperator; error?: string }> {
  const cleanName = name.trim();
  const newId = `op-${Date.now()}`;
  
  if (usePostgres && pool) {
    try {
      const client = await pool.connect();
      const dup = await client.query("SELECT id FROM mnp_operators WHERE LOWER(name) = LOWER($1)", [cleanName]);
      if (dup.rowCount > 0) {
        client.release();
        return { success: false, error: "This operator already exists" };
      }

      await client.query("INSERT INTO mnp_operators (id, name) VALUES ($1, $2)", [newId, cleanName]);
      client.release();
      return { success: true, operator: { id: newId, name: cleanName } };
    } catch (err: any) {
      console.error("Postgres error adding operator:", err);
      return { success: false, error: err.message || "Database connection failure" };
    }
  }

  const db = readLocalDB();
  if (db.operators.some(o => o.name.toLowerCase() === cleanName.toLowerCase())) {
    return { success: false, error: "This operator already exists" };
  }
  const newOp = { id: newId, name: cleanName };
  db.operators.push(newOp);
  writeLocalDB(db);
  return { success: true, operator: newOp };
}

export async function updateOperator(id: string, name: string): Promise<{ success: boolean; operator?: SimOperator; error?: string }> {
  const cleanName = name.trim();
  
  if (usePostgres && pool) {
    try {
      const client = await pool.connect();
      const dup = await client.query("SELECT id FROM mnp_operators WHERE LOWER(name) = LOWER($1) AND id <> $2", [cleanName, id]);
      if (dup.rowCount > 0) {
        client.release();
        return { success: false, error: "Another operator is already using this name" };
      }

      await client.query("UPDATE mnp_operators SET name = $1 WHERE id = $2", [cleanName, id]);
      client.release();
      return { success: true, operator: { id, name: cleanName } };
    } catch (err: any) {
      console.error("Postgres error updating operator:", err);
      return { success: false, error: err.message || "Database connection failure" };
    }
  }

  const db = readLocalDB();
  const opIndex = db.operators.findIndex(o => o.id === id);
  if (opIndex === -1) {
    return { success: false, error: "Operator not found" };
  }
  db.operators[opIndex].name = cleanName;
  writeLocalDB(db);
  return { success: true, operator: db.operators[opIndex] };
}

export async function deleteOperator(id: string): Promise<boolean> {
  if (usePostgres && pool) {
    try {
      const client = await pool.connect();
      await client.query("DELETE FROM mnp_operators WHERE id = $1", [id]);
      client.release();
      return true;
    } catch (err) {
      console.error("Postgres error deleting operator:", err);
    }
  }

  const db = readLocalDB();
  const initialLength = db.operators.length;
  db.operators = db.operators.filter(o => o.id !== id);
  writeLocalDB(db);
  return db.operators.length < initialLength;
}

// RECHARGE OPTIONS CRUD METHODS
export async function addRechargeOption(label: string, active: boolean, sort_order: number): Promise<{ success: boolean; option?: RechargeOption; error?: string }> {
  const cleanLabel = label.trim();
  const newId = `ro-${Date.now()}`;

  if (usePostgres && pool) {
    try {
      const client = await pool.connect();
      const dup = await client.query("SELECT id FROM mnp_recharge_options WHERE LOWER(label) = LOWER($1)", [cleanLabel]);
      if (dup.rowCount > 0) {
        client.release();
        return { success: false, error: "This recharge option already exists" };
      }

      await client.query(
        "INSERT INTO mnp_recharge_options (id, label, active, sort_order) VALUES ($1, $2, $3, $4)",
        [newId, cleanLabel, active, sort_order]
      );
      client.release();
      return { success: true, option: { id: newId, label: cleanLabel, active, sort_order } };
    } catch (err: any) {
      console.error("Postgres error adding recharge option:", err);
      return { success: false, error: err.message || "Database connection failure" };
    }
  }

  const db = readLocalDB();
  if (db.rechargeOptions.some(ro => ro.label.toLowerCase() === cleanLabel.toLowerCase())) {
    return { success: false, error: "This recharge option already exists" };
  }
  const newRo: RechargeOption = { id: newId, label: cleanLabel, active, sort_order };
  db.rechargeOptions.push(newRo);
  writeLocalDB(db);
  return { success: true, option: newRo };
}

export async function updateRechargeOption(
  id: string,
  label: string,
  active: boolean,
  sort_order: number
): Promise<{ success: boolean; option?: RechargeOption; error?: string }> {
  const cleanLabel = label.trim();

  if (usePostgres && pool) {
    try {
      const client = await pool.connect();
      const dup = await client.query("SELECT id FROM mnp_recharge_options WHERE LOWER(label) = LOWER($1) AND id <> $2", [cleanLabel, id]);
      if (dup.rowCount > 0) {
        client.release();
        return { success: false, error: "Another recharge option is already using this label" };
      }

      await client.query(
        "UPDATE mnp_recharge_options SET label = $1, active = $2, sort_order = $3 WHERE id = $4",
        [cleanLabel, active, sort_order, id]
      );
      client.release();
      return { success: true, option: { id, label: cleanLabel, active, sort_order } };
    } catch (err: any) {
      console.error("Postgres error updating recharge option:", err);
      return { success: false, error: err.message || "Database connection failure" };
    }
  }

  const db = readLocalDB();
  const roIndex = db.rechargeOptions.findIndex(ro => ro.id === id);
  if (roIndex === -1) {
    return { success: false, error: "Recharge option not found" };
  }
  db.rechargeOptions[roIndex] = { id, label: cleanLabel, active, sort_order };
  writeLocalDB(db);
  return { success: true, option: db.rechargeOptions[roIndex] };
}

export async function deleteRechargeOption(id: string): Promise<boolean> {
  if (usePostgres && pool) {
    try {
      const client = await pool.connect();
      await client.query("DELETE FROM mnp_recharge_options WHERE id = $1", [id]);
      client.release();
      return true;
    } catch (err) {
      console.error("Postgres error deleting recharge option:", err);
    }
  }

  const db = readLocalDB();
  const initialLength = db.rechargeOptions.length;
  db.rechargeOptions = db.rechargeOptions.filter(ro => ro.id !== id);
  writeLocalDB(db);
  return db.rechargeOptions.length < initialLength;
}

export async function reorderRechargeOptions(options: { id: string; sort_order: number }[]): Promise<boolean> {
  if (usePostgres && pool) {
    try {
      const client = await pool.connect();
      await client.query("BEGIN");
      for (const opt of options) {
        await client.query("UPDATE mnp_recharge_options SET sort_order = $1 WHERE id = $2", [opt.sort_order, opt.id]);
      }
      await client.query("COMMIT");
      client.release();
      return true;
    } catch (err) {
      console.error("Postgres error reordering recharge options:", err);
      return false;
    }
  }

  const db = readLocalDB();
  for (const opt of options) {
    const match = db.rechargeOptions.find(ro => ro.id === opt.id);
    if (match) {
      match.sort_order = opt.sort_order;
    }
  }
  // Keep sorted array
  db.rechargeOptions.sort((a, b) => a.sort_order - b.sort_order);
  writeLocalDB(db);
  return true;
}
