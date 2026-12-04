//
const mysql = require("mysql2/promise");
require("dotenv").config();

const sslCa = process.env.DB_SSL_CA_BASE64
  ? Buffer.from(process.env.DB_SSL_CA_BASE64, "base64").toString("utf8")
  : undefined;

const isLocalHost = ["localhost", "127.0.0.1", "::1"].includes(
  process.env.DB_HOST,
);
const useSsl =
  process.env.DB_SSL === "true" ||
  (process.env.DB_SSL !== "false" && (Boolean(sslCa) || !isLocalHost));

const ssl = useSsl
  ? {
      minVersion: "TLSv1.2",
      rejectUnauthorized: true,
      ...(sslCa && { ca: sslCa }),
    }
  : undefined;

const db = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  connectTimeout: 30000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  ...(ssl && { ssl }),
});
// TiDB runs in UTC, so make every connection use Indian time
db.pool.on("connection", function (connection) {
  connection.query("SET time_zone = '+05:30'");
});

module.exports = db;
