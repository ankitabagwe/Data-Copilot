import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");
const FILE = path.join(DATA_DIR, "connections.json");

function ensureFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, "[]", "utf-8");
}

function readAll() {
  ensureFile();
  return JSON.parse(fs.readFileSync(FILE, "utf-8"));
}

function writeAll(list) {
  ensureFile();
  fs.writeFileSync(FILE, JSON.stringify(list, null, 2), "utf-8");
}

// Public shape never includes the password.
function toPublic(c) {
  const { password, ...rest } = c;
  return rest;
}

export function listConnections() {
  return readAll().map(toPublic);
}

// Internal use only (DB calls) — includes the password.
export function getConnectionRaw(id) {
  const conn = readAll().find((c) => c.id === id);
  if (!conn) throw new Error("Connection not found.");
  return conn;
}

export function saveConnection(cfg) {
  const list = readAll();
  const record = {
    id: crypto.randomUUID(),
    name: cfg.name,
    type: "mysql",
    host: cfg.host,
    port: cfg.port,
    database: cfg.database,
    user: cfg.user,
    password: cfg.password,
    createdAt: new Date().toISOString(),
    lastStatus: "connected",
    lastTestedAt: new Date().toISOString(),
    restricted: false,
  };
  list.push(record);
  writeAll(list);
  return toPublic(record);
}

export function deleteConnection(id) {
  const list = readAll().filter((c) => c.id !== id);
  writeAll(list);
}

export function touchStatus(id, status) {
  const list = readAll();
  const conn = list.find((c) => c.id === id);
  if (conn) {
    conn.lastStatus = status;
    conn.lastTestedAt = new Date().toISOString();
    writeAll(list);
  }
}

export function setConnectionAccess(id, restricted) {
  const list = readAll();
  const conn = list.find((c) => c.id === id);
  if (!conn) throw new Error("Connection not found.");
  conn.restricted = !!restricted;
  writeAll(list);
  return toPublic(conn);
}
