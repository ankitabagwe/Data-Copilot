import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");
const FILE = path.join(DATA_DIR, "sensitivity.json");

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

export function listSensitive(connectionId) {
  const all = readAll();
  return connectionId ? all.filter((s) => s.connectionId === connectionId) : all;
}

export function markSensitive({ connectionId, table, column }) {
  const list = readAll();
  if (list.some((s) => s.connectionId === connectionId && s.table === table && s.column === column)) {
    return list.find((s) => s.connectionId === connectionId && s.table === table && s.column === column);
  }
  const record = { id: crypto.randomUUID(), connectionId, table, column, createdAt: new Date().toISOString() };
  list.push(record);
  writeAll(list);
  return record;
}

export function unmarkSensitive(id) {
  writeAll(readAll().filter((s) => s.id !== id));
}

// Heuristic, whole-word match against the raw SQL text — same tradeoff as the
// table-name extraction in history.js: good enough to enforce a real block,
// not a full SQL parser.
export function findSensitiveHits(sql, connectionId) {
  if (!sql) return [];
  const sensitive = listSensitive(connectionId);
  const hits = [];
  for (const s of sensitive) {
    const re = new RegExp(`\\b${s.column.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (re.test(sql)) hits.push(s);
  }
  return hits;
}
