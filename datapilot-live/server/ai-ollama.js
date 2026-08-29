import { z } from "zod";

const AskResponseSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("clarify"),
    question: z.string(),
    options: z.array(z.string()).max(6),
  }),
  z.object({
    type: z.literal("sql"),
    sql: z.string(),
    explanation: z.string(),
  }),
]);

const OLLAMA_URL = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "qwen2.5-coder:7b";

function schemaToText(schema) {
  return schema
    .map((t) => {
      const cols = t.columns
        .map((c) => `${c.name} ${c.type}${c.key === "PRI" ? " PK" : ""}`)
        .join(", ");
      return `Table \`${t.name}\` (${cols})`;
    })
    .join("\n");
}

async function ollamaChat(messages, { json = false } = {}) {
  let res;
  try {
    res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages,
        stream: false,
        ...(json ? { format: "json" } : {}),
        options: { temperature: 0.1 },
      }),
    });
  } catch {
    throw new Error(
      `Can't reach Ollama at ${OLLAMA_URL}. Is it running? Start it with "ollama serve" or open the Ollama app.`,
    );
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 404) {
      throw new Error(
        `Model "${OLLAMA_MODEL}" isn't pulled yet. Run: ollama pull ${OLLAMA_MODEL}`,
      );
    }
    throw new Error(`Ollama request failed (${res.status}): ${text}`);
  }
  const data = await res.json();
  return data.message?.content ?? "";
}

function extractJson(text) {
  // Local models sometimes wrap JSON in prose or a markdown code fence —
  // pull out the first {...} block rather than requiring an exact match.
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("The local model did not return JSON. Raw response: " + text.slice(0, 200));
  return JSON.parse(match[0]);
}

const SQL_RULES = `You only ever produce read-only SELECT queries — never INSERT/UPDATE/DELETE/DDL.
Only use tables and columns that appear in the schema below — never invent one.
Common mistake to avoid: mixing an aggregate function (MAX, MIN, COUNT, AVG, SUM) with a
non-aggregated column in the same SELECT without GROUP BY — MySQL rejects this by default.
For "most/least/highest/lowest/cheapest/most expensive X" questions, prefer
ORDER BY <column> DESC/ASC LIMIT 1 over MAX()/MIN() when you also need to show other columns
from that row.`;

function glossaryToText(glossary) {
  if (!glossary || !glossary.length) return "";
  const lines = glossary
    .map((g) => {
      const tables = (g.relatedTables || []).join(", ");
      const cols = (g.relatedColumns || []).join(", ");
      return `- "${g.term}": ${g.definition}${tables ? ` (tables: ${tables})` : ""}${cols ? ` (columns: ${cols})` : ""}`;
    })
    .join("\n");
  return `\nBusiness glossary — use these definitions whenever the question uses one of these terms, instead of guessing what it means from column names alone:\n${lines}\n`;
}

export async function askOllama({ schema, question, glossary }) {
  const system = `You are DataPilot AI, a text-to-SQL assistant for a MySQL database.
${SQL_RULES}

Database schema:
${schemaToText(schema)}
${glossaryToText(glossary)}
Respond with ONLY a single JSON object — no prose, no markdown code fences.
If the question is ambiguous, respond exactly like:
{"type":"clarify","question":"...","options":["...","...","..."]}
Otherwise respond exactly like:
{"type":"sql","sql":"SELECT ...","explanation":"one sentence, plain language"}`;

  const content = await ollamaChat(
    [
      { role: "system", content: system },
      { role: "user", content: question },
    ],
    { json: true },
  );

  const parsed = extractJson(content);
  return AskResponseSchema.parse(parsed);
}

export async function fixSqlOllama({ schema, question, sql, error }) {
  const system = `You are DataPilot AI, a text-to-SQL assistant for a MySQL database.
The SQL query below failed when run against the real database. Fix it.
${SQL_RULES}

Database schema:
${schemaToText(schema)}

Original question: ${question}
SQL that failed:
${sql}
Database error:
${error}

Respond with ONLY a single JSON object — no prose, no markdown code fences:
{"type":"sql","sql":"SELECT ...","explanation":"one sentence, plain language"}`;

  const content = await ollamaChat(
    [
      { role: "system", content: system },
      { role: "user", content: "Fix the query so it runs." },
    ],
    { json: true },
  );

  const parsed = extractJson(content);
  const result = AskResponseSchema.parse(parsed);
  if (result.type !== "sql") throw new Error("Could not repair the query.");
  return result;
}

export async function explainResultsOllama({ question, sql, columns, rows }) {
  const sample = rows.slice(0, 20);
  const content = await ollamaChat([
    {
      role: "system",
      content:
        "You are a data analyst. Explain query results in 2-3 plain-language sentences for a business user. No preamble, no markdown headers.",
    },
    {
      role: "user",
      content: `Question: ${question}\nSQL: ${sql}\nColumns: ${columns.join(", ")}\nRow count: ${rows.length}\nSample rows (first ${sample.length}): ${JSON.stringify(sample)}`,
    },
  ]);
  return content.trim();
}
