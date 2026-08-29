import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

// Zero-arg client: resolves ANTHROPIC_API_KEY (or another configured credential
// source) from the environment. Never hardcode a key here.
const client = new Anthropic();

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

export async function askClaude({ schema, question, glossary }) {
  const system = `You are DataPilot AI, an enterprise text-to-SQL assistant for a MySQL database.
${SQL_RULES}

Database schema:
${schemaToText(schema)}
${glossaryToText(glossary)}
If the user's question is ambiguous (unclear metric, missing time range, unclear which table/column to use), respond with type "clarify": a short question and up to 4 concise answer options.
Otherwise respond with type "sql": one valid MySQL SELECT statement (using only the schema above) and a one-sentence, plain-language explanation of what it returns.`;

  const response = await client.messages.parse({
    model: "claude-opus-5",
    max_tokens: 2000,
    system,
    messages: [{ role: "user", content: question }],
    output_config: { format: zodOutputFormat(AskResponseSchema) },
  });

  if (!response.parsed_output) {
    throw new Error("Claude did not return a parseable response.");
  }
  return response.parsed_output;
}

export async function fixSqlClaude({ schema, question, sql, error }) {
  const system = `You are DataPilot AI, an enterprise text-to-SQL assistant for a MySQL database.
The SQL query below failed when run against the real database. Fix it.
${SQL_RULES}

Database schema:
${schemaToText(schema)}

Original question: ${question}
SQL that failed:
${sql}
Database error:
${error}

Respond with type "sql": a corrected MySQL SELECT statement and a one-sentence explanation.`;

  const response = await client.messages.parse({
    model: "claude-opus-5",
    max_tokens: 2000,
    system,
    messages: [{ role: "user", content: "Fix the query so it runs." }],
    output_config: { format: zodOutputFormat(AskResponseSchema) },
  });

  if (!response.parsed_output || response.parsed_output.type !== "sql") {
    throw new Error("Could not repair the query.");
  }
  return response.parsed_output;
}

export async function explainResults({ question, sql, columns, rows }) {
  const sample = rows.slice(0, 20);
  const response = await client.messages.create({
    model: "claude-opus-5",
    max_tokens: 500,
    system:
      "You are a data analyst. Explain query results in 2-3 plain-language sentences for a business user. No preamble, no markdown headers.",
    messages: [
      {
        role: "user",
        content: `Question: ${question}\nSQL: ${sql}\nColumns: ${columns.join(", ")}\nRow count: ${rows.length}\nSample rows (first ${sample.length}): ${JSON.stringify(sample)}`,
      },
    ],
  });
  const text = response.content.find((b) => b.type === "text");
  return text ? text.text : "";
}
