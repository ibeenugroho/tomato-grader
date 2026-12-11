/* Tomato Grader: fruit outliner (YOLO11n-seg fine-tuned on Laboro Tomato, run on the phone with onnxruntime-web).
 * The network only finds and outlines fruit. Each outline is then graded by the unchanged frozen colour models
 * (grader.js), so the ripeness numbers mean the same as before.
 * SEG.load(url, sha) -> Promise<state>; SEG.detect(ImageData) -> Promise<{dets:[{score,box,own}], own:Int32Array, W, H}>
 */
var SEG = (function () {
  "use strict";
  var S = 512, CONF = 0.35, IOU = 0.5, MASK_T = 0.5, MAXDET = 100;
  var session = null, state = "off";

  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return (x + 256).toString(16).slice(1); }).join(""); }

  function load(url, sha) {
    if (!window.ort) { state = "missing"; return Promise.resolve(state); }
    state = "loading";
    try {
      ort.env.wasm.wasmPaths = new URL("vendor/ort/", location.href).href;
      ort.env.wasm.numThreads = (self.crossOriginIsolated && navigator.hardwareConcurrency > 1) ? Math.min(4, navigator.hardwareConcurrency) : 1;
    } catch (e) {}
    return fetch(url).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.arrayBuffer(); }).then(function (buf) {
      var check = (window.crypto && crypto.subtle) ? crypto.subtle.digest("SHA-256", buf).then(function (h) { return hex(h) === sha ? "ok" : "bad"; }) : Promise.resolve("unchecked");
      return check.then(function (st) {
        if (st === "bad") { state = "bad"; return state; }
        return ort.InferenceSession.create(buf, { executionProviders: ["wasm"], graphOptimizationLevel: "all" }).then(function (s) {
          session = s; state = st; return state;
        });
      });
    }).catch(function (e) { state = "missing"; console.warn("outliner", e); return state; });
  }

  /* letterbox to 512x512 like Ultralytics (centred, grey 114 padding) */
  function prep(img) {
    var W = img.width, H = img.height, r = Math.min(S / W, S / H), nw = Math.round(W * r), nh = Math.round(H * r);
    var px = Math.round((S - nw) / 2 - 0.1), py = Math.round((S - nh) / 2 - 0.1);
    var src = document.createElement("canvas"); src.width = W; src.height = H; src.getContext("2d").putImageData(img, 0, 0);
    var c = document.createElement("canvas"); c.width = S; c.height = S; var g = c.getContext("2d");
    g.fillStyle = "rgb(114,114,114)"; g.fillRect(0, 0, S, S); g.imageSmoothingQuality = "high"; g.drawImage(src, px, py, nw, nh);
    var d = g.getImageData(0, 0, S, S).data, t = new Float32Array(3 * S * S), A = S * S;
    for (var i = 0; i < A; i++) { t[i] = d[4 * i] / 255; t[A + i] = d[4 * i + 1] / 255; t[2 * A + i] = d[4 * i + 2] / 255; }
    return { t: t, r: r, px: px, py: py };
  }

  function iou(a, b) {
    var x0 = Math.max(a[0], b[0]), y0 = Math.max(a[1], b[1]), x1 = Math.min(a[2], b[2]), y1 = Math.min(a[3], b[3]);
    var i = Math.max(0, x1 - x0) * Math.max(0, y1 - y0); return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i + 1e-9);
  }

  function detect(img) {
    if (!session) return Promise.reject(new Error("outliner not loaded"));
    var W = img.width, H = img.height, P = prep(img);
    var feeds = {}; feeds[session.inputNames[0]] = new ort.Tensor("float32", P.t, [1, 3, S, S]);
    return session.run(feeds).then(function (out) {
      var o0 = out[session.outputNames[0]], o1 = out[session.outputNames[1]];
      var pred = o0.data, C = o0.dims[1], N = o0.dims[2], proto = o1.data, PM = o1.dims[1], PH = o1.dims[2], PW = o1.dims[3];
      var nm = C - 5, cand = [];
      for (var j = 0; j < N; j++) {
        var sc = pred[4 * N + j]; if (sc < CONF) continue;
        var cx = pred[j], cy = pred[N + j], w = pred[2 * N + j], h = pred[3 * N + j];
        cand.push({ score: sc, b: [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], j: j });
      }
      cand.sort(function (a, b) { return b.score - a.score; });
      var keep = [];
      for (var k = 0; k < cand.length && keep.length < MAXDET; k++) {
        var ok = true; for (var m = 0; m < keep.length; m++) if (iou(cand[k].b, keep[m].b) > IOU) { ok = false; break; }
        if (ok) keep.push(cand[k]);
      }
      /* each fruit's mask logits on the prototype grid, sampled bilinearly at image pixels; a pixel belongs to the
       * most confident fruit whose mask covers it, so outlines of touching fruit never overlap */
      var own = new Int32Array(W * H), best = new Float32Array(W * H), sx = S / PW, sy = S / PH, dets = [];
      keep.forEach(function (d, n) {
        var co = new Float32Array(nm); for (var q = 0; q < nm; q++) co[q] = pred[(5 + q) * N + d.j];
        // box in letterbox pixels -> prototype cells (with a 1-cell margin) and image pixels
        var gx0 = Math.max(0, Math.floor(d.b[0] / sx) - 1), gy0 = Math.max(0, Math.floor(d.b[1] / sy) - 1);
        var gx1 = Math.min(PW - 1, Math.ceil(d.b[2] / sx) + 1), gy1 = Math.min(PH - 1, Math.ceil(d.b[3] / sy) + 1);
        var gw = gx1 - gx0 + 1, gh = gy1 - gy0 + 1, lg = new Float32Array(gw * gh);
        for (var y = 0; y < gh; y++) for (var x = 0; x < gw; x++) {
          var v = 0, base = (gy0 + y) * PW + gx0 + x; for (var q2 = 0; q2 < PM; q2++) v += co[q2] * proto[q2 * PH * PW + base];
          lg[y * gw + x] = v;
        }
        var ix0 = Math.max(0, Math.floor((d.b[0] - P.px) / P.r)), iy0 = Math.max(0, Math.floor((d.b[1] - P.py) / P.r));
        var ix1 = Math.min(W - 1, Math.ceil((d.b[2] - P.px) / P.r)), iy1 = Math.min(H - 1, Math.ceil((d.b[3] - P.py) / P.r));
        var cnt = 0, id = n + 1;
        for (var yy = iy0; yy <= iy1; yy++) for (var xx = ix0; xx <= ix1; xx++) {
          var lx = ((xx + 0.5) * P.r + P.px) / sx - 0.5 - gx0, ly = ((yy + 0.5) * P.r + P.py) / sy - 0.5 - gy0;
          var x0 = Math.max(0, Math.min(gw - 1, Math.floor(lx))), y0 = Math.max(0, Math.min(gh - 1, Math.floor(ly)));
          var x1 = Math.min(gw - 1, x0 + 1), y1 = Math.min(gh - 1, y0 + 1), fx = Math.max(0, Math.min(1, lx - x0)), fy = Math.max(0, Math.min(1, ly - y0));
          var vv = (lg[y0 * gw + x0] * (1 - fx) + lg[y0 * gw + x1] * fx) * (1 - fy) + (lg[y1 * gw + x0] * (1 - fx) + lg[y1 * gw + x1] * fx) * fy;
          var p = 1 / (1 + Math.exp(-vv)); if (p < MASK_T) continue;
          var i = yy * W + xx; if (!own[i] || d.score > best[i]) { own[i] = id; best[i] = d.score; cnt++; }
        }
        dets.push({ id: id, score: d.score, box: [ix0, iy0, ix1, iy1] });
      });
      return { dets: dets, own: own, W: W, H: H };
    });
  }

  return { load: load, detect: detect, state: function () { return state; }, ready: function () { return !!session; } };
})();
