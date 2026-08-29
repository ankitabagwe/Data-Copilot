import mysql from "mysql2/promise";

function connectionOptions(cfg) {
  return {
    host: cfg.host,
    port: Number(cfg.port) || 3306,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    connectTimeout: 8000,
  };
}

export async function testConnection(cfg) {
  const conn = await mysql.createConnection(connectionOptions(cfg));
  try {
    await conn.query("SELECT 1");
  } finally {
    await conn.end();
  }
}

export async function getSchema(cfg) {
  const conn = await mysql.createConnection(connectionOptions(cfg));
  try {
    const [tables] = await conn.query(
      `SELECT TABLE_NAME, TABLE_ROWS FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME`,
      [cfg.database],
    );
    const [columns] = await conn.query(
      `SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY
       FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME, ORDINAL_POSITION`,
      [cfg.database],
    );
    const byTable = {};
    for (const c of columns) {
      (byTable[c.TABLE_NAME] ??= []).push({
        name: c.COLUMN_NAME,
        type: c.COLUMN_TYPE,
        nullable: c.IS_NULLABLE === "YES",
        key: c.COLUMN_KEY || null,
      });
    }
    return tables.map((t) => ({
      name: t.TABLE_NAME,
      rowEstimate: t.TABLE_ROWS,
      columns: byTable[t.TABLE_NAME] || [],
    }));
  } finally {
    await conn.end();
  }
}

const FORBIDDEN_KEYWORDS =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|GRANT|REVOKE|REPLACE|CALL|LOCK|UNLOCK|SET|EXEC|EXECUTE|MERGE)\b/i;

export function assertReadOnly(sql) {
  const trimmed = sql.trim().replace(/;+\s*$/, "");
  if (!trimmed) throw new Error("Empty query.");
  if (trimmed.includes(";")) {
    throw new Error("Multiple statements are not allowed.");
  }
  if (!/^(SELECT|WITH)\b/i.test(trimmed)) {
    throw new Error("Only SELECT queries can be executed.");
  }
  if (FORBIDDEN_KEYWORDS.test(trimmed)) {
    throw new Error("Query contains a disallowed keyword.");
  }
  return trimmed;
}

export async function runQuery(cfg, sql) {
  const clean = assertReadOnly(sql);
  const limited = /\bLIMIT\s+\d+/i.test(clean) ? clean : `${clean} LIMIT 500`;
  const conn = await mysql.createConnection(connectionOptions(cfg));
  try {
    const start = Date.now();
    const [rows, fields] = await conn.query(limited);
    return {
      columns: fields.map((f) => f.name),
      rows,
      ms: Date.now() - start,
      sqlRun: limited,
    };
  } finally {
    await conn.end();
  }
}
