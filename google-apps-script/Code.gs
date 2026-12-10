/**
 * Tomato Grader — Google Sheets receiver (Google Apps Script). Same receiver as KAIMEA Collector,
 * writing to its own tab so tomato rows never mix with other data.
 *
 * Setup (once):
 *  1. Create a Google Sheet, then Extensions → Apps Script. Paste this whole file into Code.gs.
 *  2. Project Settings (gear icon) → Script properties → add two properties, each a different long random secret:
 *       TEAM_KEY   — give it only to field-team members; they type it once on their phone. Never put it in config.js.
 *       FARMER_KEY — goes into config.js. It can only add farmer rows.
 *  3. Deploy → New deployment → type "Web app"; Execute as: Me; Who has access: Anyone.
 *  4. Copy the Web app URL (ends in /exec) into config.js (SHEET_ENDPOINT) together with the FARMER_KEY.
 * After editing this script later, use Deploy → Manage deployments → Edit → New version, so the URL stays the same.
 */

var SHEET_NAME = "tomato_gradings";
var ID_COL = 1; // record_id is always column A

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: "bad JSON" });
  }
  // Two keys. TEAM_KEY (typed on team phones, never published) may send any row.
  // FARMER_KEY (in config.js, so treat it as public) may only send rows marked role = "farmer".
  // Neither key can read, edit or delete the sheet: this script only appends.
  var props = PropertiesService.getScriptProperties();
  var teamKey = props.getProperty("TEAM_KEY"), farmerKey = props.getProperty("FARMER_KEY");
  var isTeam = !!teamKey && body.key === teamKey;
  var isFarmer = !isTeam && !!farmerKey && body.key === farmerKey;
  if (!isTeam && !isFarmer) return json_({ ok: false, error: "wrong key" });

  if (body.action === "ping") return json_({ ok: true, access: isTeam ? "team" : "farmer" });
  if (body.action !== "append") return json_({ ok: false, error: "unknown action" });

  var records = body.records || [];
  var columns = body.columns || [];
  if (!records.length) return json_({ ok: true, accepted: [] });
  if (records.length > 50) return json_({ ok: false, error: "too many rows in one request" });
  if (isFarmer && records.some(function (r) { return r.role !== "farmer"; })) {
    return json_({ ok: false, error: "farmer key can only send farmer rows" });
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return json_({ ok: false, error: "busy, retry" });
  try {
    var sh = sheet_(columns);
    var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];

    // Add any new column the app sends (e.g. after an app update) without breaking old rows.
    var missing = columns.filter(function (c) { return headers.indexOf(c) < 0; });
    if (missing.length) {
      sh.getRange(1, headers.length + 1, 1, missing.length).setValues([missing]).setFontWeight("bold");
      headers = headers.concat(missing);
    }

    // Record IDs already in the sheet, so a resend never creates a duplicate row.
    var existing = {};
    var last = sh.getLastRow();
    if (last > 1) {
      sh.getRange(2, ID_COL, last - 1, 1).getValues().forEach(function (r) { existing[r[0]] = true; });
    }

    var now = new Date();
    var rows = [], accepted = [];
    records.forEach(function (rec) {
      var id = String(rec.record_id || "");
      if (!id) return;
      accepted.push(id); // already present counts as accepted
      if (existing[id]) return;
      existing[id] = true;
      rows.push(headers.map(function (h) {
        if (h === "received_at") return now;
        var v = rec[h];
        if (v === null || v === undefined) return "";
        if (typeof v === "string" && /^[=+\-@]/.test(v) && isNaN(Number(v))) return "'" + v; // block formula injection
        return v;
      }));
    });
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, headers.length).setValues(rows);
    return json_({ ok: true, accepted: accepted, added: rows.length });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return json_({ ok: true, service: "Tomato Grader receiver" });
}

function sheet_(columns) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    var headers = ["record_id", "received_at"].concat(columns.filter(function (c) { return c !== "record_id"; }));
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
