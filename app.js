/* Tomato Grader — offline-first phone app, built on the KAIMEA Collector shell.
 * Photograph tomatoes; every fruit is outlined and labelled Unripe / Mid-ripe / Ripe on the phone itself
 * (no internet needed), with its USDA stage. Gradings are saved on the phone first (IndexedDB, with a
 * localStorage fallback) and sent to a Google Sheet whenever there is signal, if a sheet is configured.
 * Plain JavaScript, no framework, no build step.
 */
(function () {
  "use strict";

  var CFG = window.TG_CONFIG || {};
  var APP_VERSION = CFG.APP_VERSION || "1.0.0";
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };

  /* ---------- models (frozen v1, checked by SHA-256 when the phone allows it) ---------- */
  var MODEL_FILES = {
    m3: { file: "models/tomato_ripeness3_hgb_v1.json", sha: "12accdf43ee5e47ed7e6d19b9b069bc0954f4f1bfcf0ccd5e0fd60b0b56ec1b7", name: "three-stage v1" },
    m6: { file: "models/tomato_ripeness_hgb_v1.json", sha: "de304150f2c0fe11450090c67e2b085273360920748d020d5eb232127d4d0578", name: "USDA six-stage v1" }
  };
  var MODELS = {}, modelState = { m3: "loading", m6: "loading" };
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return (x + 256).toString(16).slice(1); }).join(""); }
  function loadModels() {
    return Promise.all(Object.keys(MODEL_FILES).map(function (k) {
      var mf = MODEL_FILES[k];
      return fetch(mf.file).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.arrayBuffer(); }).then(function (buf) {
        var check = (window.crypto && crypto.subtle) ? crypto.subtle.digest("SHA-256", buf).then(function (h) { return hex(h) === mf.sha ? "ok" : "bad"; }) : Promise.resolve("unchecked");
        return check.then(function (st) {
          modelState[k] = st;
          if (st !== "bad") MODELS[k] = JSON.parse(new TextDecoder().decode(buf));
        });
      }).catch(function () { modelState[k] = "missing"; });
    }));
  }

  /* ---------- text (Bahasa Indonesia first, as in KAIMEA) ---------- */
  var T = {
    id: {
      sub: "Penilai Kematangan", tabForm: "Nilai baru", tabList: "Data", tabSet: "Pengaturan",
      save: "Simpan", clear: "Kosongkan", saved: "Tersimpan di HP.", savedQueued: "Tersimpan di HP. Akan dikirim saat ada sinyal.",
      savedSync: "Tersimpan dan dikirim.", needReq: "Lengkapi kolom wajib yang berwarna merah.", needPhoto: "Ambil foto tomat dulu.",
      online: "Online", offline: "Offline — data aman di HP", pending: "menunggu kirim", allSent: "semua terkirim",
      localOnly: "Disimpan di HP saja (belum ada Google Sheet)",
      syncing: "Mengirim…", syncErr: "Gagal kirim, akan dicoba lagi", syncNow: "Kirim sekarang", lastSync: "Terakhir terkirim",
      fIdent: "Data batch", grader: "Nama penilai", farm: "Kebun / greenhouse", lot: "Kode batch / lot", gradedAt: "Waktu",
      gps: "Ambil lokasi GPS", gpsWait: "Mencari lokasi…", gpsNo: "Lokasi tidak tersedia", gpsAcc: "akurasi",
      required: "wajib", optional: "opsional", phone: "No. HP / WhatsApp",
      fPhoto: "Foto", take: "Ambil foto", choose: "Pilih dari galeri",
      tip: "Taruh tomat di atas latar polos terang (misalnya kertas putih), cahaya merata, tanpa flash. Tomat boleh bersentuhan, jangan bertumpuk.",
      field: "Mode lapang: latar daun (hanya buah yang mulai berwarna)",
      working: "Menganalisis foto…", noFruit: "Tidak ada tomat terdeteksi. Coba latar polos terang dan cahaya lebih terang.",
      rejected: "area berwarna tidak diberi garis karena bentuknya bukan buah.",
      cut: "terpotong tepi foto",
      s3: ["Mentah", "Setengah matang", "Matang"], s6: ["Hijau", "Breakers", "Turning", "Pink", "Merah muda", "Merah"],
      usda: "Tahap USDA", yourCall: "Penilaian Anda", yourHint: "Opsional: ketuk penilaian Anda sendiri untuk tiap buah. Ini mengukur seberapa sering model setuju dengan Anda.",
      agree: "setuju", of: "dari", tapFruit: "Ketuk buah di foto untuk menyorotnya.",
      gNotes: "Catatan", notes: "Catatan",
      listTitle: "Data tersimpan", total: "Total", pendingN: "Menunggu", sentN: "Terkirim", fruitN: "Buah",
      emptyList: "Belum ada data. Ambil foto di tab Nilai baru.",
      sPending: "Menunggu", sSynced: "Terkirim", sLocal: "Di HP", del: "Hapus", delQ: "Hapus data yang belum terkirim ini?",
      export: "Unduh CSV (per foto)", exportF: "Unduh CSV (per buah)", exported: "File CSV diunduh.",
      setTitle: "Pengaturan", models: "Model", mOk: "terverifikasi", mBad: "berkas rusak — jangan dipakai", mUnchecked: "dimuat (tidak bisa dicek di browser ini)", mMissing: "belum termuat — buka sekali dengan sinyal", mLoading: "memuat…",
      storage: "Penyimpanan HP", persisted: "Data dikunci agar tidak dihapus otomatis oleh browser.", notPersisted: "Browser bisa menghapus data jika memori HP penuh. Unduh CSV secara rutin.",
      install: "Pasang di layar utama", installHint: "Untuk memasang: buka menu browser (⋮) lalu pilih \"Tambahkan ke layar utama\" / \"Install app\".",
      version: "Versi", confirmClear: "Kosongkan formulir dan foto ini?",
      consentTitle: "Persetujuan berbagi data", consentBody: "Hasil penilaian (jumlah dan tingkat kematangan buah, waktu, lokasi jika diambil, nama dan no. HP) disimpan di HP dan, jika aplikasi terhubung ke Google Sheet, dikirim ke pemilik sheet tersebut. Foto tidak dikirim; hanya gambar kecil yang disimpan di HP ini.",
      consentAgree: "Saya setuju", consentGo: "Lanjut", consentNeed: "Centang persetujuan dulu.",
      instTitle: "Pasang Tomato Grader di HP", instBody: "Agar bisa dibuka dari layar utama seperti aplikasi biasa, dan tetap jalan tanpa sinyal.",
      instBtn: "Pasang aplikasi", instLater: "Nanti", instDone: "Aplikasi terpasang di layar utama.",
      instAndroid: "Buka menu Chrome (⋮) di kanan atas, lalu pilih \"Instal aplikasi\" atau \"Tambahkan ke layar utama\".",
      instIOS: "Ketuk tombol Bagikan (kotak dengan panah ke atas) di Safari, lalu pilih \"Tambah ke Layar Utama\".",
      accNote: "Akurasi (diuji pada 1.616 buah yang tidak dipakai melatih): 3 tahap benar 89%; tahap USDA tepat 65%, selisih paling banyak satu tahap 98%. Diuji pada foto satu set kamera; akurasi di HP Anda belum diukur."
    },
    en: {
      sub: "Ripeness Grader", tabForm: "New grading", tabList: "Records", tabSet: "Settings",
      save: "Save", clear: "Clear", saved: "Saved on the phone.", savedQueued: "Saved on the phone. It will be sent when there is signal.",
      savedSync: "Saved and sent.", needReq: "Fill in the required fields marked red.", needPhoto: "Take a photo of the tomatoes first.",
      online: "Online", offline: "Offline — data is safe on the phone", pending: "waiting to send", allSent: "all sent",
      localOnly: "Saved on this phone only (no Google Sheet set up)",
      syncing: "Sending…", syncErr: "Send failed, will retry", syncNow: "Send now", lastSync: "Last sent",
      fIdent: "Batch details", grader: "Grader name", farm: "Farm / greenhouse", lot: "Batch / lot code", gradedAt: "Time",
      gps: "Get GPS location", gpsWait: "Finding location…", gpsNo: "Location unavailable", gpsAcc: "accuracy",
      required: "required", optional: "optional", phone: "Phone / WhatsApp",
      fPhoto: "Photo", take: "Take photo", choose: "Choose from gallery",
      tip: "Put the tomatoes on a plain light background (white paper works), in even light, no flash. Fruit may touch but should not overlap.",
      field: "Field mode: leafy background (finds colouring fruit only)",
      working: "Analysing the photo…", noFruit: "No tomatoes found. Try a plain light background and more light.",
      rejected: "coloured area(s) were not outlined because the shape is not fruit-like.",
      cut: "cut by the photo edge",
      s3: ["Unripe", "Mid-ripe", "Ripe"], s6: ["Green", "Breakers", "Turning", "Pink", "Light red", "Red"],
      usda: "USDA stage", yourCall: "Your call", yourHint: "Optional: tap your own grade for each fruit. This measures how often the model agrees with you.",
      agree: "agree", of: "of", tapFruit: "Tap a fruit on the photo to highlight it.",
      gNotes: "Notes", notes: "Notes",
      listTitle: "Saved records", total: "Total", pendingN: "Waiting", sentN: "Sent", fruitN: "Fruit",
      emptyList: "No records yet. Take a photo on the New grading tab.",
      sPending: "Waiting", sSynced: "Sent", sLocal: "On phone", del: "Delete", delQ: "Delete this unsent record?",
      export: "Download CSV (per photo)", exportF: "Download CSV (per fruit)", exported: "CSV file downloaded.",
      setTitle: "Settings", models: "Models", mOk: "verified", mBad: "file damaged — do not use", mUnchecked: "loaded (this browser cannot check it)", mMissing: "not loaded yet — open once with signal", mLoading: "loading…",
      storage: "Phone storage", persisted: "Data is protected from automatic browser clean-up.", notPersisted: "The browser may clear data if the phone runs out of space. Download a CSV regularly.",
      install: "Install on home screen", installHint: "To install: open the browser menu (⋮) and choose \"Add to Home screen\" / \"Install app\".",
      version: "Version", confirmClear: "Clear this form and photo?",
      consentTitle: "Data sharing consent", consentBody: "Grading results (fruit counts and ripeness, time, location if taken, name and phone number) are saved on this phone and, if the app is connected to a Google Sheet, sent to that sheet's owner. Photos are not sent; only a small picture is kept on this phone.",
      consentAgree: "I agree", consentGo: "Continue", consentNeed: "Tick the consent box first.",
      instTitle: "Install Tomato Grader on your phone", instBody: "Open it from your home screen like a normal app, and it keeps working without signal.",
      instBtn: "Install app", instLater: "Later", instDone: "App installed on your home screen.",
      instAndroid: "Open the Chrome menu (⋮) at the top right, then choose \"Install app\" or \"Add to Home screen\".",
      instIOS: "Tap the Share button (square with an up arrow) in Safari, then choose \"Add to Home Screen\".",
      accNote: "Accuracy (tested on 1,616 fruit kept out of training): three stages right 89% of the time; exact USDA stage 65%, within one stage 98%. Tested on photos from one camera setup; accuracy on your phone has not been measured."
    }
  };
  var lang = LS.get("tg.lang", "id");
  function t(k) { return (T[lang] && T[lang][k]) || T.en[k] || k; }
  var C3 = ["#2f7d1f", "#d9860f", "#c4161c"], C6 = ["#5b9a36", "#b9b03a", "#e3a12d", "#ef8a7c", "#e2503b", "#b51d1d"];

  var COLUMNS = ["record_id", "app_version", "model3", "model6", "role", "grader", "phone", "consent_at", "device", "created_at", "updated_at", "graded_at",
    "farm", "lot_id", "lat", "lng", "gps_acc_m", "photo_name", "field_mode", "n_fruit", "n_unripe", "n_mid_ripe", "n_ripe", "n_cut_edge",
    "n_your_call", "n_agree", "fruits_json", "notes"];

  /* ---------- storage: IndexedDB with localStorage fallback (from KAIMEA Collector) ---------- */
  var store = (function () {
    var DBN = "tomato-grader", ST = "records", dbp = null;
    function idbOk() { try { return !!window.indexedDB; } catch (e) { return false; } }
    function open() {
      if (dbp) return dbp;
      dbp = new Promise(function (res, rej) {
        var r = indexedDB.open(DBN, 1);
        r.onupgradeneeded = function () { var db = r.result; if (!db.objectStoreNames.contains(ST)) db.createObjectStore(ST, { keyPath: "record_id" }); };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
        r.onblocked = function () { rej(new Error("blocked")); };
      });
      return dbp;
    }
    function tx(mode, fn) {
      return open().then(function (db) {
        return new Promise(function (res, rej) {
          var x = db.transaction(ST, mode), s = x.objectStore(ST), out;
          out = fn(s);
          x.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
          x.onerror = function () { rej(x.error); };
          x.onabort = function () { rej(x.error || new Error("abort")); };
        });
      });
    }
    var useLS = !idbOk();
    function lsAll() { return LS.get("tg.records", []); }
    function lsPut(rec) { var a = lsAll().filter(function (r) { return r.record_id !== rec.record_id; }); a.push(rec); if (!LS.set("tg.records", a)) throw new Error("storage full"); }
    function fallback(e) { console.warn("IndexedDB failed, using localStorage", e); useLS = true; }
    return {
      put: function (rec) {
        if (useLS) return Promise.resolve().then(function () { lsPut(rec); });
        return tx("readwrite", function (s) { s.put(rec); }).catch(function (e) { fallback(e); lsPut(rec); });
      },
      all: function () {
        if (useLS) return Promise.resolve(lsAll());
        return tx("readonly", function (s) { return s.getAll(); }).then(function (a) { return (a || []).concat(lsAll()); })
          .catch(function (e) { fallback(e); return lsAll(); });
      },
      del: function (id) {
        LS.set("tg.records", lsAll().filter(function (r) { return r.record_id !== id; }));
        if (useLS) return Promise.resolve();
        return tx("readwrite", function (s) { s["delete"](id); }).catch(function () {});
      }
    };
  })();

  /* ---------- helpers ---------- */
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16); (window.crypto || window.msCrypto).getRandomValues(b);
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function localDT(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function isoWithOffset(v) {
    if (!v) return "";
    var d = new Date(v); if (isNaN(d)) return v;
    var o = -d.getTimezoneOffset(), sign = o >= 0 ? "+" : "-"; o = Math.abs(o);
    return v + ":00" + sign + pad(Math.floor(o / 60)) + ":" + pad(o % 60);
  }
  function round(x, d) { var p = Math.pow(10, d); return Math.round(x * p) / p; }
  function fmtTime(iso) { try { var d = new Date(iso); return isNaN(d) ? iso : d.toLocaleString(lang === "id" ? "id-ID" : "en-GB", { dateStyle: "medium", timeStyle: "short" }); } catch (e) { return iso; } }
  var toastT;
  function toast(msg, ms) { var el = $("toast"); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, ms || 3200); }
  function settings() { return { endpoint: (CFG.SHEET_ENDPOINT || "").trim(), farmerKey: (CFG.FARMER_KEY || "").trim() }; }
  function syncOn() { var s = settings(); return !!(s.endpoint && s.farmerKey); }
  function deviceInfo() {
    var ua = navigator.userAgent || "", m = ua.match(/Android [\d.]+;?\s?([^;)]*)/);
    return (m ? "Android " + (ua.match(/Android ([\d.]+)/) || [])[1] + " " + m[1] : ua.slice(0, 60)).trim();
  }

  /* ---------- state ---------- */
  var tab = "form", records = [], syncState = "idle", lastErr = "", installEvt = null;
  var photo = null;   // {name, img: ImageData of the analysed size, res: analysis, you: [per-fruit call or null], sel: index}
  var busy = false;
  function needsConsent() { return !LS.get("tg.consent", null); }
  var form = LS.get("tg.draft", null) || blankForm();
  function blankForm() {
    var last = LS.get("tg.lastIdent", {});
    return { graded_at: localDT(new Date()), grader: last.grader || "", phone: last.phone || "", farm: last.farm || "", lot_id: "", field: false };
  }
  function saveDraft() { LS.set("tg.draft", form); }

  /* ---------- render ---------- */
  function render() {
    document.documentElement.lang = lang;
    $("lg-id").setAttribute("aria-pressed", lang === "id"); $("lg-en").setAttribute("aria-pressed", lang === "en");
    $("t-sub").textContent = t("sub");
    $("tab-form").textContent = t("tabForm");
    var pend = syncOn() ? records.filter(function (r) { return r._status !== "synced"; }).length : 0;
    $("tab-list").textContent = t("tabList") + (pend ? " (" + pend + ")" : records.length ? " (" + records.length + ")" : "");
    $("tab-set").textContent = t("tabSet");
    ["form", "list", "set"].forEach(function (k) { $("tab-" + k).setAttribute("aria-selected", tab === k); });
    var gate = tab === "form" && needsConsent();
    $("bar").hidden = tab !== "form" || gate;
    $("btn-save").textContent = t("save"); $("btn-clear").textContent = t("clear");
    renderSync();
    if (gate) renderConsent();
    else if (tab === "form") renderForm(); else if (tab === "list") renderList(); else renderSettings();
  }
  function renderSync() {
    var pend = records.filter(function (r) { return r._status !== "synced"; }).length;
    var on = navigator.onLine, txt, cls = "dot";
    if (!syncOn()) { txt = t("localOnly") + " · " + records.length + " " + t("total").toLowerCase(); $("dot").className = "dot"; $("synctxt").textContent = txt; return; }
    if (syncState === "syncing") { txt = t("syncing"); cls += " on"; }
    else if (!on) { txt = t("offline"); }
    else if (syncState === "error") { txt = t("syncErr"); cls += " err"; }
    else { txt = t("online"); cls += " on"; }
    txt += " · " + (pend ? pend + " " + t("pending") : t("allSent"));
    var last = LS.get("tg.lastSync", "");
    if (last && !pend) txt += " · " + t("lastSync") + " " + fmtTime(last);
    $("dot").className = cls; $("synctxt").textContent = txt;
  }
  function textField(k, label, req, type) {
    var v = form[k] == null ? "" : form[k];
    return '<div class="f wide"><label for="i-' + k + '">' + esc(label) + (req ? " <small>" + esc(t("required")) + "</small>" : "") + "</label>" +
      '<input id="i-' + k + '" name="' + k + '" type="' + (type || "text") + '" value="' + esc(v) + '"' + (req ? " required" : "") +
      (k === "farm" ? ' list="dl-farm"' : "") + ' autocomplete="off"></div>';
  }
  function datalists() {
    var farms = {}; records.forEach(function (r) { if (r.farm) farms[r.farm] = 1; });
    return '<datalist id="dl-farm">' + Object.keys(farms).sort().map(function (x) { return '<option value="' + esc(x) + '">'; }).join("") + "</datalist>";
  }

  function renderForm() {
    var h = installCard() + datalists() + '<form id="frm" autocomplete="off" novalidate>';
    h += "<fieldset><legend>" + esc(t("fPhoto")) + '</legend><div class="row shoot">' +
      '<label class="btnlike primary" for="cam">' + esc(t("take")) + '<input id="cam" type="file" accept="image/*" capture="environment"></label>' +
      '<label class="btnlike" for="gal">' + esc(t("choose")) + '<input id="gal" type="file" accept="image/*"></label></div>' +
      '<label class="chip" style="margin:8px 0 2px"><input type="checkbox" id="i-field"' + (form.field ? " checked" : "") + ">" + esc(t("field")) + "</label>" +
      '<p class="note">' + esc(t("tip")) + "</p>" +
      '<div id="photo"></div></fieldset>';
    h += "<fieldset><legend>" + esc(t("fIdent")) + "</legend>" +
      textField("grader", t("grader"), true) + textField("phone", t("phone") + " (" + t("optional") + ")", false, "tel") +
      textField("farm", t("farm"), true) + textField("lot_id", t("lot"), true) + textField("graded_at", t("gradedAt"), true, "datetime-local") +
      '<div class="f wide"><div class="row"><button type="button" id="btn-gps">' + esc(t("gps")) + '</button><span class="gps" id="gpsout">' +
      (form.lat != null ? esc(form.lat + ", " + form.lng + " (" + t("gpsAcc") + " ±" + form.gps_acc_m + " m)") : "") + "</span></div></div></fieldset>";
    h += "<fieldset><legend>" + esc(t("gNotes")) + '</legend><div class="f wide"><label for="i-notes">' + esc(t("notes")) +
      '</label><textarea id="i-notes" name="notes">' + esc(form.notes || "") + "</textarea></div></fieldset></form>";
    $("view").innerHTML = h;
    $("frm").addEventListener("input", onInput); $("frm").addEventListener("change", onInput);
    $("btn-gps").addEventListener("click", getGPS);
    $("cam").addEventListener("change", onFile); $("gal").addEventListener("change", onFile);
    var ib = $("inst-go"); if (ib) ib.onclick = doInstall;
    var il = $("inst-later"); if (il) il.onclick = function () { LS.set("tg.instLater", Date.now()); render(); };
    renderPhoto();
  }

  /* ---------- photo: analyse, draw outlines, list fruit ---------- */
  function onFile(e) {
    var f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return;
    var url = URL.createObjectURL(f), im = new Image();
    busy = true; renderPhoto();
    im.onload = function () {
      var k = Math.min(1, 720 / Math.max(im.naturalWidth, im.naturalHeight)), W = Math.max(1, Math.round(im.naturalWidth * k)), H = Math.max(1, Math.round(im.naturalHeight * k));
      var c = document.createElement("canvas"); c.width = W; c.height = H; var g = c.getContext("2d"); g.drawImage(im, 0, 0, W, H);
      URL.revokeObjectURL(url);
      photo = { name: f.name || "photo.jpg", img: g.getImageData(0, 0, W, H), res: null, you: [], sel: -1 };
      setTimeout(analyse, 30);
    };
    im.onerror = function () { URL.revokeObjectURL(url); busy = false; toast("Could not read that image. Try a JPEG or PNG.", 5000); renderPhoto(); };
    im.src = url;
  }
  function analyse() {
    if (!photo) return;
    busy = true;
    try { photo.res = TG.analyze(photo.img, { field: !!form.field }, MODELS); }
    catch (err) { photo.res = { W: photo.img.width, H: photo.img.height, fruits: [], rejected: 0 }; toast("Error: " + (err && err.message || err), 6000); }
    photo.you = photo.res.fruits.map(function () { return null; }); photo.sel = -1;
    busy = false; renderPhoto();
  }
  function drawPhoto(cv, small) {
    var r = photo.res, W = photo.img.width, H = photo.img.height, ctx = cv.getContext("2d");
    cv.width = W; cv.height = H; ctx.putImageData(photo.img, 0, 0);
    if (!r) return;
    // size labels for the screen they are shown on: about 13 px of text and 2.5 px lines at the displayed width
    var shown = cv.clientWidth || 0, k = shown ? W / shown : Math.max(W, H) / 540;
    var lw = Math.max(2, Math.round(2.5 * k)), fs = Math.max(11, Math.round(13 * k));
    ctx.font = "600 " + fs + "px system-ui,sans-serif"; ctx.lineJoin = "round";
    var placed = [];   // label boxes already drawn, so labels never cover each other
    r.fruits.forEach(function (f, i) {
      var col = f.k3 >= 0 ? C3[f.k3] : "#555", sel = i === photo.sel;
      ctx.beginPath(); f.hull.forEach(function (p, j) { if (j) ctx.lineTo(p[0] + .5, p[1] + .5); else ctx.moveTo(p[0] + .5, p[1] + .5); }); ctx.closePath();
      ctx.fillStyle = col + (sel ? "44" : "22"); ctx.fill(); ctx.lineWidth = sel ? lw * 2 : lw; ctx.strokeStyle = col; ctx.stroke();
    });
    r.fruits.forEach(function (f) {   // labels after all outlines, so no outline is drawn over a label
      var col = f.k3 >= 0 ? C3[f.k3] : "#555";
      var txt = f.i + " " + (f.k3 >= 0 ? t("s3")[f.k3] + " " + Math.round(100 * f.p3[f.k3]) + "%" : "?"), tw = ctx.measureText(txt).width + 12, th = fs + 8;
      var lx = Math.min(Math.max(0, f.x0), W - tw), ly = f.y0 - th - 3; if (ly < 0) ly = Math.min(H - th, f.y0 + 3);
      for (var tries = 0; tries < 12; tries++) {
        var hit = null; placed.forEach(function (q) { if (lx < q[0] + q[2] && lx + tw > q[0] && ly < q[1] + q[3] && ly + th > q[1]) hit = q; });
        if (!hit) break; ly = hit[1] + hit[3] + 2; if (ly + th > H) { ly = Math.max(0, hit[1] - th - 2); lx = Math.min(W - tw, hit[0] + hit[2] + 2); }
      }
      placed.push([lx, ly, tw, th]);
      ctx.fillStyle = col; ctx.fillRect(lx, ly, tw, th); ctx.fillStyle = "#fff"; ctx.fillText(txt, lx + 6, ly + fs + 1);
    });
  }
  function counts(fr) { var n = [0, 0, 0]; fr.forEach(function (f) { if (f.k3 >= 0) n[f.k3]++; }); return n; }
  function renderPhoto() {
    var box = $("photo"); if (!box) return;
    if (busy) { box.innerHTML = '<p class="note working">' + esc(t("working")) + "</p>"; return; }
    if (!photo) { box.innerHTML = ""; return; }
    var r = photo.res, h = '<canvas id="cv" class="pv" aria-label="Photo with outlined fruit"></canvas>';
    if (!r || !r.fruits.length) h += '<div class="banner warn">' + esc(t("noFruit")) + "</div>";
    else {
      var n = counts(r.fruits);
      h += '<div class="cnt">' + [0, 1, 2].map(function (k) { return '<div><i style="background:' + C3[k] + '"></i><b>' + n[k] + "</b><span>" + esc(t("s3")[k]) + "</span></div>"; }).join("") + "</div>";
      var yc = photo.you.filter(function (v) { return v != null; }).length, ag = photo.you.filter(function (v, i) { return v != null && v === r.fruits[i].k3; }).length;
      h += '<p class="note">' + esc(t("tapFruit")) + " " + esc(t("yourHint")) + (yc ? " <b>" + ag + " " + esc(t("of")) + " " + yc + " " + esc(t("agree")) + "</b>" : "") + "</p>";
      h += '<div class="fl">' + r.fruits.map(function (f, i) {
        var k = f.k3, k6 = f.k6;
        return '<div class="fr' + (i === photo.sel ? " sel" : "") + '" data-i="' + i + '"><div class="frh"><span class="num" style="background:' + (k >= 0 ? C3[k] : "#777") + '">' + f.i + "</span><b>" +
          esc(k >= 0 ? t("s3")[k] : "?") + "</b><span class=\"pc\">" + (k >= 0 ? Math.round(100 * f.p3[k]) + "%" : "") + "</span>" +
          (k6 >= 0 ? '<span class="u6">' + esc(t("usda")) + ': <b style="color:' + C6[k6] + '">' + esc(t("s6")[k6]) + "</b> " + Math.round(100 * f.p6[k6]) + "%</span>" : "") +
          (f.touch ? '<span class="u6">· ' + esc(t("cut")) + "</span>" : "") + "</div>" +
          '<div class="yc"><span>' + esc(t("yourCall")) + "</span>" + [0, 1, 2].map(function (c) {
            return '<button type="button" data-you="' + i + ":" + c + '" aria-pressed="' + (photo.you[i] === c) + '"' + (photo.you[i] === c ? ' style="background:' + C3[c] + ";border-color:" + C3[c] + ';color:#fff"' : "") + ">" + esc(t("s3")[c]) + "</button>";
          }).join("") + "</div></div>";
      }).join("") + "</div>";
    }
    if (r && r.rejected) h += '<p class="note">' + r.rejected + " " + esc(t("rejected")) + "</p>";
    h += '<p class="note">' + esc(t("accNote")) + "</p>";
    box.innerHTML = h;
    var cv = $("cv"); drawPhoto(cv);
    cv.onclick = function (e) {
      if (!photo.res) return;
      var b = cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * cv.width, y = (e.clientY - b.top) / b.height * cv.height, best = -1, bd = 1e9;
      photo.res.fruits.forEach(function (f, i) { if (x >= f.x0 && x <= f.x1 && y >= f.y0 && y <= f.y1) { var d = Math.pow(x - (f.x0 + f.x1) / 2, 2) + Math.pow(y - (f.y0 + f.y1) / 2, 2); if (d < bd) { bd = d; best = i; } } });
      photo.sel = best; renderPhoto();
      if (best >= 0) { var el = document.querySelector('.fr[data-i="' + best + '"]'); if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    };
    box.onclick = function (e) {
      var y = e.target.getAttribute && e.target.getAttribute("data-you");
      if (y) { var p = y.split(":"), i = +p[0], c = +p[1]; photo.you[i] = photo.you[i] === c ? null : c; photo.sel = i; renderPhoto(); return; }
      var fr = e.target.closest && e.target.closest(".fr"); if (fr) { photo.sel = +fr.getAttribute("data-i"); renderPhoto(); }
    };
  }

  /* ---------- install card, consent (from KAIMEA Collector) ---------- */
  function isInstalled() {
    var standalone = false;
    try { standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true; } catch (e) {}
    if (standalone) LS.set("tg.installed", true);
    return standalone || LS.get("tg.installed", false) === true;
  }
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent || ""); }
  function installCard() {
    if (isInstalled() || Date.now() - LS.get("tg.instLater", 0) < 3 * 864e5) return "";
    var how = installEvt ? '<button type="button" class="primary" id="inst-go">' + esc(t("instBtn")) + "</button>" :
      '<p class="note" style="margin:0">' + esc(t(isIOS() ? "instIOS" : "instAndroid")) + "</p>";
    return '<div class="inst"><img src="icons/icon-192.png" alt="" width="48" height="48"><div class="inst-b"><b>' + esc(t("instTitle")) +
      "</b><span>" + esc(t("instBody")) + '</span><div class="row" style="margin-top:10px">' + how +
      '<button type="button" id="inst-later">' + esc(t("instLater")) + "</button></div></div></div>";
  }
  function doInstall() {
    if (!installEvt) return;
    installEvt.prompt();
    installEvt.userChoice.then(function (c) { installEvt = null; if (c && c.outcome === "accepted") LS.set("tg.installed", true); render(); });
  }
  function renderConsent() {
    $("view").innerHTML = "<fieldset><legend>" + esc(t("consentTitle")) + '</legend><p style="margin:6px 0 12px">' + esc(t("consentBody")) + "</p>" +
      '<label class="chip" style="border-radius:6px"><input type="checkbox" id="c-ok">' + esc(t("consentAgree")) + "</label>" +
      '<div style="padding-top:12px"><button type="button" class="primary" id="c-go" style="width:100%">' + esc(t("consentGo")) + "</button></div></fieldset>";
    $("c-go").onclick = function () {
      if (!$("c-ok").checked) { toast(t("consentNeed")); return; }
      LS.set("tg.consent", new Date().toISOString()); render();
    };
  }
  function onInput(e) {
    var el = e.target;
    if (el.id === "i-field") { form.field = el.checked; saveDraft(); if (photo && e.type === "change") analyse(); return; }
    if (el.type === "file") return;
    if (el.name) { form[el.name] = el.value; el.classList.remove("req-miss"); }
    saveDraft();
  }
  function getGPS() {
    var out = $("gpsout");
    if (!navigator.geolocation) { out.textContent = t("gpsNo"); return; }
    out.textContent = t("gpsWait");
    navigator.geolocation.getCurrentPosition(function (p) {
      form.lat = round(p.coords.latitude, 6); form.lng = round(p.coords.longitude, 6); form.gps_acc_m = Math.round(p.coords.accuracy);
      saveDraft(); out.textContent = form.lat + ", " + form.lng + " (" + t("gpsAcc") + " ±" + form.gps_acc_m + " m)";
    }, function () { out.textContent = t("gpsNo"); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
  }

  /* ---------- save ---------- */
  function thumb() {
    var c = document.createElement("canvas"); drawPhoto(c);
    var k = Math.min(1, 480 / Math.max(c.width, c.height)), s = document.createElement("canvas");
    s.width = Math.round(c.width * k); s.height = Math.round(c.height * k); s.getContext("2d").drawImage(c, 0, 0, s.width, s.height);
    try { return s.toDataURL("image/jpeg", 0.72); } catch (e) { return ""; }
  }
  function buildRecord() {
    var now = new Date().toISOString(), r = photo.res, n = counts(r.fruits);
    var fr = r.fruits.map(function (f, i) {
      return { i: f.i, label: f.k3 >= 0 ? T.en.s3[f.k3] : "", p: f.p3 ? f.p3.map(function (v) { return round(v, 3); }) : null,
        usda: f.k6 >= 0 ? T.en.s6[f.k6] : "", usda_p: f.p6 ? round(f.p6[f.k6], 3) : null,
        you: photo.you[i] == null ? "" : T.en.s3[photo.you[i]], box: [f.x0, f.y0, f.x1, f.y1], cut: f.touch ? 1 : 0 };
    });
    var yc = photo.you.filter(function (v) { return v != null; }).length, ag = photo.you.filter(function (v, i) { return v != null && v === r.fruits[i].k3; }).length;
    return {
      record_id: uuid(), app_version: APP_VERSION, model3: MODEL_FILES.m3.name + " " + MODEL_FILES.m3.sha.slice(0, 12), model6: MODEL_FILES.m6.name + " " + MODEL_FILES.m6.sha.slice(0, 12),
      role: "farmer", grader: (form.grader || "").trim(), phone: (form.phone || "").trim(), consent_at: LS.get("tg.consent", ""), device: deviceInfo(),
      created_at: now, updated_at: now, graded_at: isoWithOffset(form.graded_at), _graded_local: form.graded_at,
      farm: (form.farm || "").trim(), lot_id: (form.lot_id || "").trim().toUpperCase(),
      lat: form.lat == null ? null : form.lat, lng: form.lng == null ? null : form.lng, gps_acc_m: form.gps_acc_m == null ? null : form.gps_acc_m,
      photo_name: photo.name, field_mode: form.field ? 1 : 0, n_fruit: r.fruits.length, n_unripe: n[0], n_mid_ripe: n[1], n_ripe: n[2],
      n_cut_edge: r.fruits.filter(function (f) { return f.touch; }).length, n_your_call: yc, n_agree: ag,
      fruits_json: JSON.stringify(fr), notes: (form.notes || "").trim(), _thumb: thumb(), _status: syncOn() ? "pending" : "local"
    };
  }
  function onSave() {
    var req = ["grader", "farm", "lot_id", "graded_at"], miss = req.filter(function (k) { return !String(form[k] || "").trim(); });
    if (!photo || !photo.res) { toast(t("needPhoto")); return; }
    if (miss.length) {
      miss.forEach(function (k) { var el = $("i-" + k); if (el) el.classList.add("req-miss"); });
      var first = $("i-" + miss[0]); if (first) first.focus();
      toast(t("needReq")); return;
    }
    var rec = buildRecord();
    $("btn-save").disabled = true;
    store.put(rec).then(function () {
      LS.set("tg.lastIdent", { grader: rec.grader, farm: rec.farm, phone: rec.phone });
      var keep = { grader: form.grader, phone: form.phone, farm: form.farm, field: form.field };
      form = blankForm(); Object.assign(form, keep); saveDraft(); photo = null;
      return reload();
    }).then(function () {
      toast(syncOn() ? t("savedQueued") : t("saved")); window.scrollTo(0, 0); render(); sync();
    }).catch(function (e) { toast("Error: " + (e && e.message || e), 6000); })
      .then(function () { $("btn-save").disabled = false; });
  }
  function onClear() {
    if (!confirm(t("confirmClear"))) return;
    var keep = { grader: form.grader, phone: form.phone, farm: form.farm, field: form.field };
    form = blankForm(); Object.assign(form, keep); saveDraft(); photo = null; render();
  }

  /* ---------- records ---------- */
  function renderList() {
    var pend = records.filter(function (r) { return r._status === "pending"; });
    var nf = records.reduce(function (s, r) { return s + (r.n_fruit || 0); }, 0);
    var h = '<div class="stats"><div><span>' + esc(t("total")) + "</span><b>" + records.length + "</b></div><div><span>" + esc(t("fruitN")) +
      "</span><b>" + nf + "</b></div><div><span>" + esc(syncOn() ? t("pendingN") : t("sLocal")) + "</span><b>" + (syncOn() ? pend.length : records.length) + "</b></div></div>";
    if (syncState === "error" && lastErr) h += '<div class="banner bad">' + esc(t("syncErr")) + ": " + esc(lastErr) + "</div>";
    h += '<div class="row" style="margin-bottom:12px">' + (syncOn() ? '<button type="button" class="primary" id="btn-sync"' + (pend.length ? "" : " disabled") + ">" + esc(t("syncNow")) + "</button>" : "") +
      '<button type="button" id="btn-csv"' + (records.length ? "" : " disabled") + ">" + esc(t("export")) + '</button><button type="button" id="btn-csvf"' + (records.length ? "" : " disabled") + ">" + esc(t("exportF")) + "</button></div>";
    if (!records.length) h += '<div class="empty">' + esc(t("emptyList")) + "</div>";
    else {
      h += '<div class="list">' + records.slice(0, 300).map(function (r) {
        var syn = r._status === "synced";
        return '<div class="rec' + (syn ? " synced" : "") + '">' + (r._thumb ? '<img class="th" src="' + esc(r._thumb) + '" alt="">' : "") + '<div class="rb"><div class="t"><span>' + esc(r.farm) + " · " + esc(r.lot_id) +
          '</span><span class="pill ' + (syn ? "s" : "p") + '">' + esc(syn ? t("sSynced") : r._status === "local" ? t("sLocal") : t("sPending")) + '</span></div><div class="m">' +
          esc(fmtTime(r._graded_local || r.graded_at)) + " · " + esc(r.grader) + '</div><div class="m cntm">' +
          [["n_unripe", 0], ["n_mid_ripe", 1], ["n_ripe", 2]].map(function (x) { return '<span><i style="background:' + C3[x[1]] + '"></i>' + (r[x[0]] || 0) + " " + esc(t("s3")[x[1]]) + "</span>"; }).join("") + "</div>" +
          (r.n_your_call ? '<div class="m">' + esc(t("yourCall")) + ": " + r.n_agree + " " + esc(t("of")) + " " + r.n_your_call + " " + esc(t("agree")) + "</div>" : "") +
          (syn ? "" : '<div class="row" style="margin-top:8px"><button type="button" class="danger" data-del="' + esc(r.record_id) + '">' + esc(t("del")) + "</button></div>") + "</div></div>";
      }).join("") + "</div>";
    }
    $("view").innerHTML = h;
    var bs = $("btn-sync"); if (bs) bs.onclick = function () { sync(true); };
    $("btn-csv").onclick = function () { exportCSV(false); }; $("btn-csvf").onclick = function () { exportCSV(true); };
    $("view").onclick = function (e) {
      var id = e.target.getAttribute("data-del");
      if (id && confirm(t("delQ"))) store.del(id).then(reload).then(render);
    };
  }
  function exportCSV(perFruit) {
    var q = function (v) { v = v == null ? "" : String(v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }, rows, cols;
    if (!perFruit) { cols = COLUMNS.concat(["_status", "_synced_at"]); rows = records.map(function (r) { return cols.map(function (c) { return q(r[c]); }).join(","); }); }
    else {
      cols = ["record_id", "graded_at", "farm", "lot_id", "grader", "fruit", "label", "p_unripe", "p_mid_ripe", "p_ripe", "usda_stage", "usda_p", "your_call", "x0", "y0", "x1", "y1", "cut_by_edge"];
      rows = [];
      records.forEach(function (r) {
        var fr = []; try { fr = JSON.parse(r.fruits_json || "[]"); } catch (e) {}
        fr.forEach(function (f) { var p = f.p || ["", "", ""]; rows.push([r.record_id, r.graded_at, r.farm, r.lot_id, r.grader, f.i, f.label, p[0], p[1], p[2], f.usda, f.usda_p, f.you].concat(f.box, [f.cut]).map(q).join(",")); });
      });
    }
    var csv = "﻿" + cols.join(",") + "\n" + rows.join("\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "tomato-" + (perFruit ? "fruit" : "photos") + "-" + localDT(new Date()).replace(/[:T]/g, "-") + ".csv";
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast(t("exported"));
  }

  var persisted = null;
  function renderSettings() {
    var h = "";
    if (!isInstalled()) h += "<fieldset><legend>" + esc(t("install")) + "</legend>" + (installEvt ? '<button type="button" class="primary" id="s-inst">' + esc(t("install")) + "</button>" :
      '<p class="note">' + esc(t("installHint")) + "</p>") + "</fieldset>";
    h += "<fieldset><legend>" + esc(t("models")) + "</legend>" + Object.keys(MODEL_FILES).map(function (k) {
      var st = modelState[k], lbl = { ok: t("mOk"), bad: t("mBad"), unchecked: t("mUnchecked"), missing: t("mMissing"), loading: t("mLoading") }[st];
      return '<p class="note"><b>' + esc(MODEL_FILES[k].name) + "</b> · " + esc(lbl) + "<br><code>" + esc(MODEL_FILES[k].sha.slice(0, 16)) + "…</code></p>";
    }).join("") + '<p class="note">' + esc(t("accNote")) + "</p></fieldset>";
    h += "<fieldset><legend>" + esc(t("storage")) + '</legend><p class="note">' + esc(persisted ? t("persisted") : t("notPersisted")) + '</p><p class="note">' +
      esc(t("version")) + " " + esc(APP_VERSION) + " · " + esc(deviceInfo()) + "</p></fieldset>";
    $("view").innerHTML = h;
    var si = $("s-inst"); if (si) si.onclick = doInstall;
  }

  /* ---------- sync to Google Sheets (from KAIMEA Collector) ---------- */
  function post(body, ms) {
    var s = settings(), ctl = window.AbortController ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, ms || 30000) : null;
    return fetch(s.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body), redirect: "follow", signal: ctl ? ctl.signal : undefined })
      .then(function (res) { return res.text().then(function (txt) { var j; try { j = JSON.parse(txt); } catch (e) { throw new Error("HTTP " + res.status + " (not JSON — check the URL and that access is 'Anyone')"); } return j; }); })
      .then(function (j) { if (timer) clearTimeout(timer); if (!j.ok) throw new Error(j.error || "rejected"); return j; },
        function (e) { if (timer) clearTimeout(timer); throw e.name === "AbortError" ? new Error("timeout") : e; });
  }
  var backoff = 0, nextTry = 0;
  function sync(manual) {
    var s = settings();
    if (syncState === "syncing" || !syncOn()) { renderSync(); return Promise.resolve(); }
    if (!manual && (!navigator.onLine || Date.now() < nextTry)) { renderSync(); return Promise.resolve(); }
    var pend = records.filter(function (r) { return r._status === "pending" || r._status === "local"; });
    if (!pend.length) { syncState = "idle"; renderSync(); return Promise.resolve(); }
    syncState = "syncing"; renderSync();
    var chunks = []; for (var i = 0; i < pend.length; i += 20) chunks.push(pend.slice(i, i + 20));
    var sent = 0;
    return chunks.reduce(function (p, chunk) {
      return p.then(function () {
        var payload = chunk.map(function (r) { var o = {}; COLUMNS.forEach(function (c) { o[c] = r[c] == null ? "" : r[c]; }); return o; });
        return post({ key: s.farmerKey, action: "append", columns: COLUMNS, records: payload }).then(function (j) {
          var ok = {}; (j.accepted || []).forEach(function (id) { ok[id] = 1; });
          var at = new Date().toISOString();
          return Promise.all(chunk.filter(function (r) { return ok[r.record_id]; }).map(function (r) { r._status = "synced"; r._synced_at = at; sent++; return store.put(r); }));
        });
      });
    }, Promise.resolve()).then(function () {
      syncState = "idle"; lastErr = ""; backoff = 0; nextTry = 0; LS.set("tg.lastSync", new Date().toISOString());
      if (manual && sent) toast(t("savedSync"));
    }, function (e) {
      syncState = "error"; lastErr = e && e.message || String(e);
      backoff = Math.min(backoff ? backoff * 2 : 30000, 15 * 60000); nextTry = Date.now() + backoff;
      if (manual) toast(t("syncErr") + ": " + lastErr, 6000);
    }).then(reload).then(function () { if (tab !== "form") render(); else renderSync(); });
  }
  function reload() {
    return store.all().then(function (a) {
      var seen = {}; records = [];
      a.forEach(function (r) { if (!seen[r.record_id]) { seen[r.record_id] = 1; records.push(r); } });
      records.sort(function (x, y) { return String(y.graded_at).localeCompare(String(x.graded_at)); });
    });
  }

  /* ---------- wiring ---------- */
  $("lg-id").onclick = function () { lang = "id"; LS.set("tg.lang", lang); render(); };
  $("lg-en").onclick = function () { lang = "en"; LS.set("tg.lang", lang); render(); };
  ["form", "list", "set"].forEach(function (k) { $("tab-" + k).onclick = function () { tab = k; render(); window.scrollTo(0, 0); }; });
  $("btn-save").onclick = onSave; $("btn-clear").onclick = onClear;
  window.addEventListener("online", function () { nextTry = 0; sync(); });
  window.addEventListener("offline", renderSync);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") sync(); });
  setInterval(function () { sync(); }, 60000);
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); installEvt = e; LS.set("tg.installed", false);
    var typing = document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    if (!typing && tab === "form" && !photo) render();
  });
  window.addEventListener("appinstalled", function () { installEvt = null; LS.set("tg.installed", true); toast(t("instDone")); render(); });
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persisted().then(function (p) { return p || navigator.storage.persist(); }).then(function (p) { persisted = p; }).catch(function () {});
  }
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    var hadController = !!navigator.serviceWorker.controller, reloading = false;
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (reg) { reg.update(); }).catch(function (e) { console.warn("SW", e); });
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!hadController || reloading || photo) return;   // never reload away a photo that is being graded
      reloading = true; saveDraft(); location.reload();
    });
  }
  Promise.all([loadModels(), reload()]).then(function () { render(); sync(); if (photo && photo.res) analyse(); });
  render();
  /* test hook: grade an ImageData exactly as a photo would be graded */
  window.__tomato = { models: function () { return MODELS; }, modelState: function () { return modelState; }, records: function () { return records; },
    gradeImageData: function (img, name) { photo = { name: name || "test.png", img: img, res: null, you: [], sel: -1 }; if (tab !== "form") { tab = "form"; render(); } analyse(); return photo.res; },
    setYou: function (i, c) { if (photo) { photo.you[i] = c; renderPhoto(); } } };
})();
