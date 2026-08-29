import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");
const FILE = path.join(DATA_DIR, "glossary.json");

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

export function listGlossary(connectionId) {
  const all = readAll();
  return connectionId ? all.filter((g) => g.connectionId === connectionId) : all;
}

export function addGlossaryTerm(entry) {
  const list = readAll();
  const record = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    connectionId: entry.connectionId,
    term: entry.term,
    definition: entry.definition,
    relatedTables: entry.relatedTables || [],
    relatedColumns: entry.relatedColumns || [],
    exampleQuestion: entry.exampleQuestion || "",
  };
  list.push(record);
  writeAll(list);
  return record;
}

export function deleteGlossaryTerm(id) {
  writeAll(readAll().filter((g) => g.id !== id));
}
