import { transferPromoCode } from "./transfer-promo-code.mjs";
import { audit } from "./reconcile.mjs";
import pg from "pg";
import { cert } from "firebase-admin/app";
import { X509Certificate } from "node:crypto";
let client;
let count = 0;

const seen = new Map();
const updateTimes = new Map();
const operation = process.env.CYBER_FIRESTORE_OPERATION ?? "audit";
const codesOnly = operation === "codes_preview" || operation === "codes_transfer";
const root = "projects/cyber-rails/databases/(default)/documents";
const base = "https://firestore.googleapis.com/v1/";
try {
  const credentials = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (credentials.project_id !== "cyber-rails") throw new Error("WRONG_SOURCE");
  const credential = cert(credentials);
  const url = new URL(process.env.SUPABASE_DATABASE_URL);
  if (
    decodeURIComponent(url.username) !== "postgres.almobnenbknzdioyhkpm" ||
    url.hostname !== "aws-1-us-east-2.pooler.supabase.com" ||
    url.port !== "5432"
  )
    throw new Error("WRONG_TARGET");
  const ca = process.env.SUPABASE_CA_CERT.trim();
  new X509Certificate(ca);
  url.search = "";
  client = new pg.Client({
    connectionString: url.toString(),
    ssl: { ca, rejectUnauthorized: true },
    connectionTimeoutMillis: 20000,
    statement_timeout: 60000,
  });

  const snapshot = new Date().toISOString();
  async function request(path, body, params, method = body ? "POST" : "GET") {
    const endpoint = new URL(base + path);
    if (params) for (const [k, v] of Object.entries(params)) endpoint.searchParams.set(k, v);
    for (let attempt = 0; attempt < 4; attempt++) {
      const token = await credential.getAccessToken();
      const response = await fetch(endpoint, {
        method,
        headers: {
          Authorization: "Bearer " + token.access_token,
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(60000),
      });
      if (response.ok) return await response.json();
      if (method === "PATCH" || ![429, 500, 502, 503, 504].includes(response.status) || attempt === 3)
        throw new Error("FIRESTORE_HTTP_" + response.status);
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
    }
  }
  const encode = (path) => path.split("/").map(encodeURIComponent).join("/");
  const parents = [root];
  async function walk(parent) {
    let token;
    do {
      const collections = await request(encode(parent) + ":listCollectionIds", {
        pageSize: 100,
        readTime: snapshot,
        ...(token ? { pageToken: token } : {}),
      });
      for (const id of collections.collectionIds || []) {
        if (codesOnly && id !== (parent === root ? "codes" : "redemptions")) continue;
        let page;
        do {
          const data = await request(encode(parent) + "/" + encodeURIComponent(id), null, {
            pageSize: "100",
            showMissing: "true",
            readTime: snapshot,
            ...(page ? { pageToken: page } : {}),
          });
          for (const doc of data.documents || []) {
            if (!doc.name.startsWith(root + "/")) throw new Error("INVALID_PATH");
            const path = doc.name.slice(root.length + 1);
            if (doc.updateTime) {
              if (seen.has(path)) throw new Error("DUPLICATE_PATH");
              seen.set(path, doc.fields || {});
              if (codesOnly) updateTimes.set(path, doc.updateTime);
              count++;
            }
            parents.push(doc.name);
          }
          page = data.nextPageToken;
        } while (page);
      }
      token = collections.nextPageToken;
    } while (token);
  }
  while (parents.length) await Promise.all(parents.splice(0, 5).map(walk));
  if (!count) throw new Error("EMPTY_SOURCE");
  await client.connect();
  if (operation === "codes_transfer") {
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '4s'");
    await client.query("LOCK TABLE cyberrails_game.codes, cyberrails_game.redemptions IN SHARE ROW EXCLUSIVE MODE");
  } else {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  }
  console.log("::notice::Snapshot Firestore " + snapshot);
  let committed = false;
  if (codesOnly) {
    committed = await transferPromoCode({
      client, source: seen, updateTimes, apply: operation === "codes_transfer",
      patchActive: (path, active, version) => request(encode(root + "/" + path),
        { fields: { active: { booleanValue: active } } },
        { "updateMask.fieldPaths": "active", "currentDocument.updateTime": version }, "PATCH"),
    });
  } else {
    await audit(client, seen);
  }
  if (!committed) await client.query("COMMIT");

  console.log("Documentos verificados: " + count);
  console.log("Snapshot: " + snapshot);
  const result = await client.query(
    "SELECT count(*)::text AS total FROM cyberrails_import.documents",
  );
  console.log("Total staging: " + result.rows[0].total);
} catch (e) {
  if (client) await client.query("ROLLBACK").catch(() => {});
  console.error(
    "::error::Falha: " +
      (/^FIRESTORE_HTTP_\d+$|^REVIEW_REQUIRED$|^WRONG_SOURCE$|^WRONG_TARGET$|^EMPTY_SOURCE$|^INVALID_PATH$/.test(
        e.message,
      )
        ? e.message
        : /^[A-Z0-9_]+$/.test(e.message) ? e.message : e.code || "IMPORT_ERROR"),
  );

  process.exitCode = 1;
} finally {
  if (client) await client.end().catch(() => {});
}
