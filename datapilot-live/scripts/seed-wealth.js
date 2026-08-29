// Creates a realistic "wealth_analytics_demo" MySQL database (distributors,
// investors, investments, transactions — matching the AUM/distributor
// scenario used throughout the DataPilot AI product concept) and a
// read-only MySQL user for DataPilot to connect with instead of root.
//
// Run with: node scripts/seed-wealth.js
// Requires a local MySQL server reachable as root (adjust ROOT_* below if needed).

import mysql from "mysql2/promise";
import crypto from "crypto";

const ROOT_HOST = "127.0.0.1";
const ROOT_PORT = 3306;
const ROOT_USER = "root";
const ROOT_PASSWORD = "root";

const DB_NAME = "wealth_analytics_demo";
const READER_USER = "datapilot_reader";
const READER_PASSWORD = crypto.randomBytes(9).toString("base64url");

const REGIONS = ["Maharashtra", "Karnataka", "Delhi NCR", "Tamil Nadu", "Gujarat", "West Bengal", "Telangana", "Rajasthan"];
const DISTRIBUTOR_NAMES = [
  "Nirvana Wealth Advisors", "Zenith Capital Partners", "Meridian Financial Group",
  "Ashoka Investment Services", "BlueCrest Wealth Managers", "Sundar Financial Advisors",
  "Everest Portfolio Solutions", "Aurora Wealth Consultants", "Prakash Investment House",
  "Silverline Capital Advisors", "Horizon Wealth Partners", "Kavya Financial Services",
];
const RM_NAMES = ["Rahul Mehta", "Ananya Iyer", "Karan Malhotra", "Priya Nair", "Vikram Rao", "Sneha Kapoor", "Arjun Desai", "Meera Pillai"];
const FUND_NAMES = [
  "Bluechip Equity Fund", "Flexi Cap Growth Fund", "Corporate Bond Fund", "Balanced Advantage Fund",
  "Small Cap Opportunities Fund", "Liquid Fund", "Multi Asset Allocation Fund", "Mid Cap Fund",
  "Debt Income Fund", "ELSS Tax Saver Fund",
];
const CATEGORIES = ["Equity", "Debt", "Hybrid"];
const PERIODS = ["2026-Q1", "2026-Q2"];

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function randDate(start, end) {
  const d = new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
  return d.toISOString().slice(0, 10);
}
function esc(v) {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return v;
  return "'" + String(v).replace(/'/g, "''") + "'";
}

async function main() {
  const root = await mysql.createConnection({
    host: ROOT_HOST, port: ROOT_PORT, user: ROOT_USER, password: ROOT_PASSWORD,
    multipleStatements: true,
  });

  console.log(`Creating database ${DB_NAME}...`);
  await root.query(`DROP DATABASE IF EXISTS \`${DB_NAME}\`; CREATE DATABASE \`${DB_NAME}\`;`);
  await root.query(`USE \`${DB_NAME}\`;`);

  await root.query(`
    CREATE TABLE distributors (
      distributor_id INT AUTO_INCREMENT PRIMARY KEY,
      distributor_name VARCHAR(120) NOT NULL,
      region VARCHAR(60) NOT NULL,
      relationship_manager VARCHAR(120) NOT NULL,
      aum_previous DECIMAL(14,2) NOT NULL,
      aum_current DECIMAL(14,2) NOT NULL,
      customer_count INT NOT NULL,
      pan_number VARCHAR(20) NOT NULL,
      onboarded_date DATE NOT NULL
    );
    CREATE TABLE investors (
      investor_id INT AUTO_INCREMENT PRIMARY KEY,
      investor_name VARCHAR(120) NOT NULL,
      region VARCHAR(60) NOT NULL,
      kyc_status VARCHAR(20) NOT NULL,
      distributor_id INT NOT NULL,
      onboarded_date DATE NOT NULL,
      FOREIGN KEY (distributor_id) REFERENCES distributors(distributor_id)
    );
    CREATE TABLE investments (
      investment_id INT AUTO_INCREMENT PRIMARY KEY,
      investor_id INT NOT NULL,
      distributor_id INT NOT NULL,
      fund_name VARCHAR(120) NOT NULL,
      category VARCHAR(30) NOT NULL,
      amount DECIMAL(14,2) NOT NULL,
      period VARCHAR(10) NOT NULL,
      invested_date DATE NOT NULL,
      status VARCHAR(20) NOT NULL,
      FOREIGN KEY (investor_id) REFERENCES investors(investor_id),
      FOREIGN KEY (distributor_id) REFERENCES distributors(distributor_id)
    );
    CREATE TABLE transactions (
      transaction_id INT AUTO_INCREMENT PRIMARY KEY,
      investment_id INT NOT NULL,
      transaction_type VARCHAR(20) NOT NULL,
      amount DECIMAL(14,2) NOT NULL,
      transaction_date DATE NOT NULL,
      status VARCHAR(20) NOT NULL,
      FOREIGN KEY (investment_id) REFERENCES investments(investment_id)
    );
  `);

  console.log("Seeding distributors...");
  const distributorRows = DISTRIBUTOR_NAMES.map((name) => {
    const region = pick(REGIONS);
    const aumPrevious = randInt(400, 1400) * 10;
    const growthPct = randInt(-8, 32) / 100;
    const aumCurrent = Math.round(aumPrevious * (1 + growthPct));
    return [
      name, region, pick(RM_NAMES), aumPrevious, aumCurrent, randInt(80, 620),
      "AAAPL" + randInt(1000, 9999) + "C", randDate(new Date("2022-01-01"), new Date("2025-06-01")),
    ];
  });
  await root.query(
    `INSERT INTO distributors (distributor_name, region, relationship_manager, aum_previous, aum_current, customer_count, pan_number, onboarded_date) VALUES ${distributorRows.map((r) => `(${r.map(esc).join(",")})`).join(",")}`,
  );

  console.log("Seeding investors...");
  const investorRows = [];
  for (let i = 1; i <= 60; i++) {
    const distributorId = randInt(1, distributorRows.length);
    investorRows.push([
      `Investor ${i}`, pick(REGIONS), pick(["Verified", "Verified", "Verified", "Pending"]),
      distributorId, randDate(new Date("2023-01-01"), new Date("2026-07-01")),
    ]);
  }
  await root.query(
    `INSERT INTO investors (investor_name, region, kyc_status, distributor_id, onboarded_date) VALUES ${investorRows.map((r) => `(${r.map(esc).join(",")})`).join(",")}`,
  );

  console.log("Seeding investments...");
  const investmentRows = [];
  for (let i = 1; i <= 180; i++) {
    const investorId = randInt(1, investorRows.length);
    const distributorId = investorRows[investorId - 1][3];
    investmentRows.push([
      investorId, distributorId, pick(FUND_NAMES), pick(CATEGORIES),
      randInt(50000, 2500000), pick(PERIODS),
      randDate(new Date("2026-01-01"), new Date("2026-06-30")),
      pick(["Active", "Active", "Active", "Redeemed"]),
    ]);
  }
  await root.query(
    `INSERT INTO investments (investor_id, distributor_id, fund_name, category, amount, period, invested_date, status) VALUES ${investmentRows.map((r) => `(${r.map(esc).join(",")})`).join(",")}`,
  );

  console.log("Seeding transactions...");
  const transactionRows = [];
  for (let i = 1; i <= 350; i++) {
    const investmentId = randInt(1, investmentRows.length);
    transactionRows.push([
      investmentId, pick(["Buy", "Buy", "Sell", "Switch"]),
      randInt(5000, 500000), randDate(new Date("2026-01-01"), new Date("2026-08-20")),
      pick(["Completed", "Completed", "Completed", "Completed", "Failed", "Pending"]),
    ]);
  }
  await root.query(
    `INSERT INTO transactions (investment_id, transaction_type, amount, transaction_date, status) VALUES ${transactionRows.map((r) => `(${r.map(esc).join(",")})`).join(",")}`,
  );

  console.log(`Creating read-only user ${READER_USER}...`);
  await root.query(`DROP USER IF EXISTS '${READER_USER}'@'localhost';`);
  await root.query(`CREATE USER '${READER_USER}'@'localhost' IDENTIFIED BY '${READER_PASSWORD}';`);
  await root.query(`GRANT SELECT ON \`${DB_NAME}\`.* TO '${READER_USER}'@'localhost';`);
  try {
    await root.query(`GRANT SELECT ON \`retailmart_demo\`.* TO '${READER_USER}'@'localhost';`);
  } catch {
    // retailmart_demo may not exist in every environment — fine to skip.
  }
  await root.query(`FLUSH PRIVILEGES;`);

  await root.end();

  console.log("\nDone.");
  console.log(JSON.stringify({ database: DB_NAME, readerUser: READER_USER, readerPassword: READER_PASSWORD }));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
