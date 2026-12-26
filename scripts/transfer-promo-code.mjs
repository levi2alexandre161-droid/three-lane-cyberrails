const codePath = /^codes\/([^/]+)$/;
const invariant = (pass, error = "INVALID_CODE_DOCUMENT") => {
  if (!pass) throw Error(error);
};

function decode(id, data) {
  invariant(id.length >= 3 && id.length <= 40 && id === id.trim().toUpperCase() &&
    !/[/.]/.test(id) && data.active?.booleanValue === true);
  function number(key, fallback) {
    const value = data[key];
    if (!value || "nullValue" in value) return fallback;
    const raw = value.integerValue;
    invariant(typeof raw === "string" && /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)));
    return Number(raw);
  }
  function field(key, type) {
    const value = data[key];
    if (!value || "nullValue" in value) return null;
    invariant(typeof value[type] === "string" && value[type].length > 0);
    if (type === "timestampValue") invariant(Number.isFinite(Date.parse(value[type])));
    return value[type];
  }
  function list(key) {
    const value = data[key];
    if (!value || "nullValue" in value) return [];
    invariant(value.arrayValue && (value.arrayValue.values === undefined || Array.isArray(value.arrayValue.values)));
    return (value.arrayValue.values ?? []).map(v => {
      invariant(typeof v.stringValue === "string" && v.stringValue.length > 0);
      return v.stringValue;
    });
  }
  const result = {
    reward_coins: number("reward_coins", 0),
    reward_tokens: number("reward_tokens", 0),
    reward_skin: field("reward_skin", "stringValue"),
    reward_map: field("reward_map", "stringValue"),
    reward_skins: list("reward_skins"),
    reward_capes: list("reward_capes"),
    reward_trails: list("reward_trails"),
    expires_at: field("expires_at", "timestampValue"),
    max_uses: number("max_uses", null),
    created_at: field("created_at", "timestampValue"),
    created_by: field("created_by", "stringValue"),
  };
  invariant(data.uses?.integerValue === "0", "LEGACY_CODE_ALREADY_USED");
  invariant(result.created_at && (result.max_uses === null || result.max_uses > 0));
  invariant(result.expires_at === null || Date.parse(result.expires_at) > Date.now(), "LEGACY_CODE_EXPIRED");
  invariant(result.reward_coins || result.reward_tokens || result.reward_skin || result.reward_map ||
    result.reward_skins.length || result.reward_capes.length || result.reward_trails.length);
  return result;
}

export async function transferPromoCode({ client, source, updateTimes, patchActive, apply }) {
  const { rows: catalog } = await client.query(`
    select id from cyberrails_game.codes
    union select document_id as id from cyberrails_import.documents where collection_path='codes'
  `);
  const known = new Set(catalog.map(row => row.id));
  const unmatched = [...source.entries()].filter(([path]) => {
    const id = codePath.exec(path)?.[1];
    return id && !known.has(id);
  });
  if (unmatched.length === 0) {
    console.log("::notice::Nenhum código novo exclusivo do Firestore.");
    return;
  }
  invariant(unmatched.length === 1, "EXPECTED_ONE_NEW_CODE");
  const [[path, payload]] = unmatched;
  const id = codePath.exec(path)[1];
  invariant(![...source.keys()].some(key => key.startsWith(path + "/redemptions/")), "LEGACY_CODE_ALREADY_USED");
  const data = decode(id, payload);
  const receiptCheck = await client.query("select 1 from cyberrails_game.redemptions where code_id=$1 limit 1", [id]);
  invariant(receiptCheck.rowCount === 0, "SUPABASE_CODE_ALREADY_USED");
  console.log("::notice::Um código ativo e novo, sem resgates em nenhuma origem, está apto para transferência.");
  if (!apply) return;

  // Use the Firestore version from the snapshot as a precondition. A concurrent
  // redemption changes the code document and makes this update fail.
  const before = updateTimes.get(path);
  invariant(before, "MISSING_FIRESTORE_VERSION");
  let locked;
  let commitAttempted = false;
  try {
    locked = await patchActive(path, false, before);
    invariant(locked.updateTime && locked.fields?.active?.booleanValue === false, "LEGACY_DISABLE_NOT_CONFIRMED");
    const record = { id, ...data, uses: 0, active: true, original_fields: payload };
    const keys = Object.keys(record);
    const placeholders = keys.map((_, n) => "$" + (n + 1));
    const inserted = await client.query(
      "insert into cyberrails_game.codes (" + keys.join(", ") + ") values (" + placeholders.join(", ") + ") on conflict(id) do nothing",
      Object.values(record),
    );
    invariant(inserted.rowCount === 1, "DESTINATION_CODE_CHANGED");
    commitAttempted = true;
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (locked?.updateTime && !commitAttempted) {
      await patchActive(path, true, locked.updateTime).catch(() => { throw Error("LEGACY_RESTORE_REQUIRED"); });
    }
    // If COMMIT lost its response, do not reopen the legacy code until the
    // final SQL state has been confirmed.
    throw error;
  }
  console.log("::notice::Um código transferido com recompensa, prazo e limite preservados.");
  return true;
}
