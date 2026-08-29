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

const OPENROUTER_URL = process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1/chat/completions";
// "openrouter/free" is OpenRouter's own auto-router across whichever free models
// are currently available — avoids hardcoding one specific model's slug.
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || "openrouter/free";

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

async function openRouterChat(messages) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error(
      "OPENROUTER_API_KEY is not set. Get a free key at openrouter.ai/keys and add it to .env.",
    );
  }
  let res;
  try {
    res = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: OPENROUTER_MODEL,
        messages,
        temperature: 0.1,
      }),
    });
  } catch {
    throw new Error(`Can't reach OpenRouter (${OPENROUTER_URL}). Check your internet connection.`);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 401) {
      throw new Error("OpenRouter rejected the API key — check OPENROUTER_API_KEY in .env.");
    }
    if (res.status === 429) {
      throw new Error("OpenRouter free-tier rate limit hit — wait a bit and try again.");
    }
    throw new Error(`OpenRouter request failed (${res.status}): ${text.slice(0, 300)}`);
  }
  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("OpenRouter returned an empty response. Raw: " + JSON.stringify(data).slice(0, 300));
  return content;
}

function extractJson(text) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("The model did not return JSON. Raw response: " + text.slice(0, 200));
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

export async function askOpenRouter({ schema, question, glossary }) {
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

  const content = await openRouterChat([
    { role: "system", content: system },
    { role: "user", content: question },
  ]);

  const parsed = extractJson(content);
  return AskResponseSchema.parse(parsed);
}

export async function fixSqlOpenRouter({ schema, question, sql, error }) {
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

  const content = await openRouterChat([
    { role: "system", content: system },
    { role: "user", content: "Fix the query so it runs." },
  ]);

  const parsed = extractJson(content);
  const result = AskResponseSchema.parse(parsed);
  if (result.type !== "sql") throw new Error("Could not repair the query.");
  return result;
}

export async function explainResultsOpenRouter({ question, sql, columns, rows }) {
  const sample = rows.slice(0, 20);
  const content = await openRouterChat([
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
