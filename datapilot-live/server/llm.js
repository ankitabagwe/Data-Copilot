// Picks which LLM answers "ask" and "explain" calls.
// LLM_PROVIDER in .env: "openrouter" (free, cloud, default), "ollama" (free,
// local — needs enough RAM to load a model), or "anthropic" (paid, Claude).
import { askClaude, explainResults as explainResultsClaude, fixSqlClaude } from "./ai.js";
import { askOllama, explainResultsOllama, fixSqlOllama } from "./ai-ollama.js";
import { askOpenRouter, explainResultsOpenRouter, fixSqlOpenRouter } from "./ai-openrouter.js";

export const llmProvider = (process.env.LLM_PROVIDER || "openrouter").toLowerCase();

const providers = {
  anthropic: { ask: askClaude, explain: explainResultsClaude, fix: fixSqlClaude },
  ollama: { ask: askOllama, explain: explainResultsOllama, fix: fixSqlOllama },
  openrouter: { ask: askOpenRouter, explain: explainResultsOpenRouter, fix: fixSqlOpenRouter },
};

function current() {
  return providers[llmProvider] || providers.openrouter;
}

export async function askQuestion(args) {
  return current().ask(args);
}

export async function explainQueryResults(args) {
  return current().explain(args);
}

export async function fixSql(args) {
  return current().fix(args);
}
