import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

import { testConnection, getSchema, runQuery } from "./db.js";
import {
  listConnections,
  getConnectionRaw,
  saveConnection,
  deleteConnection,
  touchStatus,
  setConnectionAccess,
} from "./store.js";
import { askQuestion, explainQueryResults, fixSql, llmProvider } from "./llm.js";
import { listHistory, addHistoryEntry, deleteHistoryEntry, toggleSaved, getStats } from "./history.js";
import { listGlossary, addGlossaryTerm, deleteGlossaryTerm } from "./glossary.js";
import { listSensitive, markSensitive, unmarkSensitive, findSensitiveHits } from "./sensitivity.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 4000;

// Local-only tool: allow any localhost origin (the static mockup on :8765,
// this server's own :4000 frontend, etc.) to call this API.
app.use(cors({ origin: /^http:\/\/(localhost|127\.0\.0\.1):\d+$/ }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

function handle(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      console.error(err);
      res.status(400).json({ error: err.message || "Something went wrong." });
    }
  };
}

// ---- Connections ----

app.get(
  "/api/connections",
  handle(async (req, res) => {
    res.json(listConnections());
  }),
);

app.post(
  "/api/connections/test",
  handle(async (req, res) => {
    await testConnection(req.body);
    res.json({ ok: true });
  }),
);

app.post(
  "/api/connections",
  handle(async (req, res) => {
    await testConnection(req.body); // fail fast before saving
    const saved = saveConnection(req.body);
    res.json(saved);
  }),
);

app.delete(
  "/api/connections/:id",
  handle(async (req, res) => {
    deleteConnection(req.params.id);
    res.json({ ok: true });
  }),
);

app.post(
  "/api/connections/:id/access",
  handle(async (req, res) => {
    res.json(setConnectionAccess(req.params.id, req.body.restricted));
  }),
);

app.get(
  "/api/connections/:id/schema",
  handle(async (req, res) => {
    const cfg = getConnectionRaw(req.params.id);
    try {
      const tables = await getSchema(cfg);
      touchStatus(cfg.id, "connected");
      res.json({ tables });
    } catch (err) {
      touchStatus(cfg.id, "error");
      throw err;
    }
  }),
);

// ---- Query ----

app.post(
  "/api/query/ask",
  handle(async (req, res) => {
    const { connectionId, question } = req.body;
    if (!connectionId) return res.status(400).json({ error: "No data source selected." });
    if (!question || !question.trim()) return res.status(400).json({ error: "Ask a question first." });

    const cfg = getConnectionRaw(connectionId);
    if (cfg.restricted) {
      throw new Error("You don't have permission to access this data. This connection is marked restricted — lift the restriction in Settings > Data Sources.");
    }

    const schema = await getSchema(cfg);
    const glossary = listGlossary(connectionId);
    const result = await askQuestion({ schema, question, glossary });

    if (result.type === "sql") {
      const hits = findSensitiveHits(result.sql, connectionId);
      if (hits.length) {
        throw new Error(`This request contains restricted data (${hits.map((h) => `${h.table}.${h.column}`).join(", ")}). These columns are classified as sensitive.`);
      }
    }

    res.json(result);
  }),
);

app.post(
  "/api/query/run",
  handle(async (req, res) => {
    const { connectionId, sql, question } = req.body;
    if (!connectionId) return res.status(400).json({ error: "No data source selected." });
    if (!sql || !sql.trim()) return res.status(400).json({ error: "No SQL to run." });

    const cfg = getConnectionRaw(connectionId);

    function deniedError(message) {
      const err = new Error(message);
      err.denied = true;
      return err;
    }
    function sensitiveError(hits) {
      return deniedError(`This request contains restricted data (${hits.map((h) => `${h.table}.${h.column}`).join(", ")}). These columns are classified as sensitive.`);
    }

    let sqlToRun = sql;
    let result;
    let repaired = null;

    try {
      if (cfg.restricted) {
        throw deniedError("You don't have permission to access this data. This connection is marked restricted — lift the restriction in Settings > Data Sources.");
      }
      const hits = findSensitiveHits(sqlToRun, connectionId);
      if (hits.length) throw sensitiveError(hits);

      try {
        result = await runQuery(cfg, sqlToRun);
      } catch (err) {
        // The generated SQL failed against the real database — give the model
        // one chance to see the actual error and fix it, rather than dead-ending.
        const schema = await getSchema(cfg);
        const fixed = await fixSql({ schema, question: question || "", sql: sqlToRun, error: err.message });
        const fixedHits = findSensitiveHits(fixed.sql, connectionId);
        if (fixedHits.length) throw sensitiveError(fixedHits);
        sqlToRun = fixed.sql;
        repaired = { from: sql, to: fixed.sql, reason: err.message, explanation: fixed.explanation };
        result = await runQuery(cfg, sqlToRun); // let a second failure propagate as a normal error
      }
    } catch (err) {
      addHistoryEntry({
        connectionId,
        connectionName: cfg.name,
        database: cfg.database,
        question: question || "",
        sql: sqlToRun,
        status: err.denied ? "denied" : "failed",
        error: err.message,
      });
      throw err;
    }

    let explanation = repaired?.explanation || "";
    try {
      if (!explanation) {
        explanation = await explainQueryResults({
          question: question || "",
          sql: result.sqlRun,
          columns: result.columns,
          rows: result.rows,
        });
      }
    } catch {
      // Explanation is a nice-to-have — don't fail the whole request if it errors.
    }

    const saved = addHistoryEntry({
      connectionId,
      connectionName: cfg.name,
      database: cfg.database,
      question: question || "",
      sql: result.sqlRun,
      status: "completed",
      rowCount: result.rows.length,
      ms: result.ms,
      repaired: !!repaired,
    });

    res.json({ ...result, explanation, repaired, historyId: saved.id });
  }),
);

// ---- History ----

app.get(
  "/api/history",
  handle(async (req, res) => {
    res.json(listHistory());
  }),
);

app.delete(
  "/api/history/:id",
  handle(async (req, res) => {
    deleteHistoryEntry(req.params.id);
    res.json({ ok: true });
  }),
);

app.post(
  "/api/history/:id/save",
  handle(async (req, res) => {
    res.json(toggleSaved(req.params.id));
  }),
);

app.get(
  "/api/history/stats",
  handle(async (req, res) => {
    res.json(getStats());
  }),
);

// ---- Business Glossary ----

app.get(
  "/api/glossary",
  handle(async (req, res) => {
    res.json(listGlossary(req.query.connectionId));
  }),
);

app.post(
  "/api/glossary",
  handle(async (req, res) => {
    const { connectionId, term, definition } = req.body;
    if (!connectionId) return res.status(400).json({ error: "No data source selected." });
    if (!term || !term.trim()) return res.status(400).json({ error: "Term name is required." });
    if (!definition || !definition.trim()) return res.status(400).json({ error: "Definition is required." });
    res.json(addGlossaryTerm(req.body));
  }),
);

app.delete(
  "/api/glossary/:id",
  handle(async (req, res) => {
    deleteGlossaryTerm(req.params.id);
    res.json({ ok: true });
  }),
);

// ---- Column sensitivity ----

app.get(
  "/api/sensitivity",
  handle(async (req, res) => {
    res.json(listSensitive(req.query.connectionId));
  }),
);

app.post(
  "/api/sensitivity",
  handle(async (req, res) => {
    const { connectionId, table, column } = req.body;
    if (!connectionId || !table || !column) {
      return res.status(400).json({ error: "connectionId, table and column are all required." });
    }
    res.json(markSensitive(req.body));
  }),
);

app.delete(
  "/api/sensitivity/:id",
  handle(async (req, res) => {
    unmarkSensitive(req.params.id);
    res.json({ ok: true });
  }),
);

app.get(
  "/api/status",
  handle(async (req, res) => {
    res.json({ llmProvider });
  }),
);

app.listen(PORT, () => {
  console.log(`DataPilot AI (live) running at http://localhost:${PORT} — LLM provider: ${llmProvider}`);
});
