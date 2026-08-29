import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");
const FILE = path.join(DATA_DIR, "history.json");
const MAX_ENTRIES = 200;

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

export function listHistory() {
  return readAll().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function trim(list) {
  // Keep every saved entry, plus the most recent unsaved ones up to the cap —
  // a bookmark shouldn't silently fall off the end once history grows.
  const saved = list.filter((h) => h.saved);
  const unsaved = list.filter((h) => !h.saved);
  const keepUnsaved = Math.max(0, MAX_ENTRIES - saved.length);
  return [...unsaved.slice(-keepUnsaved), ...saved].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

export function addHistoryEntry(entry) {
  const list = readAll();
  const record = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), saved: false, ...entry };
  list.push(record);
  writeAll(trim(list));
  return record;
}

export function deleteHistoryEntry(id) {
  writeAll(readAll().filter((h) => h.id !== id));
}

export function toggleSaved(id) {
  const list = readAll();
  const entry = list.find((h) => h.id === id);
  if (!entry) throw new Error("History entry not found.");
  entry.saved = !entry.saved;
  writeAll(list);
  return entry;
}

function extractTables(sql) {
  if (!sql) return [];
  const names = new Set();
  const re = /\b(?:FROM|JOIN)\s+`?([a-zA-Z_][a-zA-Z0-9_]*)`?/gi;
  let m;
  while ((m = re.exec(sql))) names.add(m[1].toLowerCase());
  return [...names];
}

function topCounts(pairs, limit) {
  const counts = {};
  for (const key of pairs) counts[key] = (counts[key] || 0) + 1;
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

export function getStats() {
  const all = readAll();
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const today = all.filter((h) => new Date(h.createdAt) >= startOfToday);
  const completed = all.filter((h) => h.status === "completed");
  const failed = all.filter((h) => h.status === "failed");
  const denied = all.filter((h) => h.status === "denied");
  const withMs = completed.filter((h) => typeof h.ms === "number");
  const cleanRuns = completed.filter((h) => !h.repaired);

  const byDay = {};
  for (const h of all) {
    const day = h.createdAt.slice(0, 10);
    byDay[day] = (byDay[day] || 0) + 1;
  }
  const last14 = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    last14.push({ date: key, count: byDay[key] || 0 });
  }

  const allTables = all.flatMap((h) => extractTables(h.sql));

  return {
    totalQueries: all.length,
    queriesToday: today.length,
    successCount: completed.length,
    failCount: failed.length,
    deniedCount: denied.length,
    successRate: all.length ? Math.round((completed.length / all.length) * 1000) / 10 : null,
    avgMs: withMs.length ? Math.round(withMs.reduce((s, h) => s + h.ms, 0) / withMs.length) : null,
    sqlAccuracyRate: completed.length ? Math.round((cleanRuns.length / completed.length) * 1000) / 10 : null,
    byDatabase: topCounts(all.map((h) => h.database).filter(Boolean), 5),
    byTable: topCounts(allTables, 5),
    byDay: last14,
  };
}
