(function () {
  var logEl = document.getElementById("log");
  var stEl = document.getElementById("hdr-st");
  var barEl = document.getElementById("bar");
  var fillEl = document.getElementById("fill");
  var btn = document.getElementById("b");
  var resetBtn = document.getElementById("reset");
  var goldBtn = document.getElementById("btn-hen");
  var notif = document.getElementById("ios-notif");

  var lines = [];
  var LOGMAX = 400;
  var origPlog = window.plog;
  var sentDone = false;
  var started = false;

  var JB4_PHASE = {
    "X1408S-IFRAME":"IFRAME","X1408S-FONT":"IFRAME","X1408S-FACE2":"IFRAME",
    "X1408S-S1":"HIT","X1408S-HIT":"HIT","X1408S-WARM":"HIT",
    "X1408S-SCANSOCK":"SCAN","X1408S-MC-ENUM":"SCAN","X1408S-SCAN":"SCAN","X1408S-FOUND":"SCAN",
    "X1408S-RIG":"RACE","X1408S-W1-READY":"RACE","X1408S-W2-READY":"RACE","X1408S-RIG-WALK":"RACE",
    "X1408S-PARKSREADY":"PARKS","X1408S-PARKS":"PARKS",
    "X1408S-LOGSOCK":"LOGSOCK",
    "X1408S-SETUP":"SETUP",
    "X1408S-PREFILL":"PREFILL",
    "X1408S-CHAIN":"CHAIN","X1408S-DONE":"CHAIN","X1408S-WIN":"CHAIN"
  };
  var JB4_ORDER = ["IFRAME","HIT","SCAN","RACE","PARKS","LOGSOCK","SETUP","PREFILL","CHAIN"];
  var jb4PhaseIdx = -1;

  function jb4Phase(name, state) {
    var el = document.querySelector('#phases [data-phase="' + name + '"]');
    if (!el) return;
    el.classList.remove("active","done","fail");
    if (state) el.classList.add(state);
  }
  function jb4Advance(name) {
    var idx = JB4_ORDER.indexOf(name);
    if (idx < 0) return;
    for (var i = 0; i < idx; i++) jb4Phase(JB4_ORDER[i], "done");
    jb4Phase(name, "active");
    jb4PhaseIdx = idx;
  }
  function jb4Fail(name) {
    jb4Phase(name || (jb4PhaseIdx >= 0 ? JB4_ORDER[jb4PhaseIdx] : "IFRAME"), "fail");
    if (barEl) barEl.className = "";
    if (fillEl) fillEl.style.width = "0%";
    setSt("FAIL","bad");
  }
  function jb4OK() {
    for (var i = 0; i < JB4_ORDER.length; i++) jb4Phase(JB4_ORDER[i], "done");
    if (barEl) barEl.className = "ok";
    if (fillEl) fillEl.style.width = "100%";
    setSt("OK","ok");
  }

  function setSt(text, cls) {
    if (!stEl) return;
    stEl.textContent = text;
    stEl.className = "st" + (cls ? " " + cls : "");
  }
  function classFor(text) {
    if (/FAIL|ERROR|THREW|MISMATCH|WRONG|MISSING|TIMEOUT|ABORT|NOMATCH|MISS\b|SKIP|NOWIN/i.test(text)) return "bad";
    if (/RETRY|WARN|NO WIN/i.test(text)) return "warn";
    if (/DONE|OK|PROVEN|READY|PASS|HIT|WIN|FOUND/i.test(text)) return "ok";
    return "";
  }
  function addLine(text, forceCls) {
    lines.push(text);
    if (lines.length > LOGMAX) lines.shift();
    if (!logEl) return;
    var row = document.createElement("div");
    row.textContent = text;
    var cls = forceCls || classFor(text);
    if (cls) row.className = cls;
    logEl.appendChild(row);
    while (logEl.childNodes.length > LOGMAX) logEl.removeChild(logEl.firstChild);
    logEl.scrollTop = logEl.scrollHeight;
  }
  function sendTail(reason) {
    try {
      var txt = "JB4 " + reason + " attempt=" + (window.__kexAttempt || 1) + "\n" + lines.join("\n") + "\n";
      if (navigator.sendBeacon) navigator.sendBeacon("/result", txt);
    } catch (e) {}
  }
  function statusFor(tag, detail) {
    var s = tag + " " + (detail || "");
    if (tag === "X1408S-DONE") {
      setSt("DONE", "ok");
      if (barEl) barEl.className = "ok";
      if (fillEl) fillEl.style.width = "100%";
      if (goldBtn) goldBtn.textContent = "GOLDHEN // LOADED";
      addLine("JB4  GoldHEN launched", "ok");
      return;
    }
    if (/ERR|FAIL|ABORT|MISS|NOMATCH|THREW|MISMATCH/i.test(tag + " " + s)) {
      setSt(/RETRY|NOWIN/.test(tag) ? "RETRY" : "FAIL", "bad");
      if (barEl) barEl.className = "";
      return;
    }
    if (/^X1408S-(IFRAME|FONT|FACE2|S1|HIT|WARM|FREED|STR|ACC|VT|CANDS|FOUND|PRE|CF|PTR|WIN|CHAIN|BUF|OFF|PATCH1|API|TEST|JSCELL|SLOTS|VER)/.test(tag)) {
      setSt("KERNEL", "run");
    } else if (/^X1408S-(WORKER|MC|SCAN|RIG|G-T|WENTER|DCE|GOLDFETCH|PIVOT|MAIN)/.test(tag)) {
      setSt("KERNEL", "run");
    } else if (/^X1408S-/.test(tag)) {
      setSt("RUN", "run");
    }
  }

  window.plog = function (tag, detail) {
    try { if (origPlog) origPlog(tag, detail); } catch (e) {}
    var text = String(tag || "") + (detail === undefined || detail === null || detail === "" ? "" : "  " + String(detail));
    addLine(text);
    try { if (navigator.sendBeacon) navigator.sendBeacon("/result", text + "\n"); } catch (e) {}
    try { statusFor(String(tag || ""), detail); } catch (e) {}
    try {
      var ph = JB4_PHASE[String(tag || "")];
      if (ph) jb4Advance(ph);
      if (/ERR|FAIL|ABORT|MISS|NOMATCH|STOP/i.test(String(tag || ""))) jb4Fail();
      if (tag === "X1408S-RETRY" || tag === "X1408S-NOWIN") jb4Fail();
    } catch (e) {}
    if (tag === "X1408S-DONE") {
      try { jb4OK(); } catch (e) {}
    }
    if (!sentDone && String(tag || "") === "X1408S-DONE") {
      sentDone = true;
      sendTail("DONE");
    }
    if (String(tag || "") === "X1408S-RETRY") sendTail("RETRY");
  };

  try {
    window.__kexAttempt = (parseInt(sessionStorage.getItem("x1408s_try") || "0", 10) || 0) + 1;
  } catch (e) { window.__kexAttempt = 1; }

  var m = /PlayStation/.test(navigator.userAgent || "");
  setSt("READY", "");
  addLine("JB4  //  PS4 14.05  //  GoldHEN", "dim");
  addLine("JB4  app " + (m ? "PS4 browser" : navigator.userAgent || "browser") + "  //  attempt " + window.__kexAttempt, "dim");
  addLine("JB4  press START to run", "dim");

  if (btn) {
    btn.addEventListener("click", function () {
      if (started) return;
      started = true;
      setSt("RUN", "run");
      addLine("JB4  ROOT pressed - wait, do not close or reload", "warn");
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      try { sessionStorage.removeItem("x1408s_try"); } catch (e) {}
      try { localStorage.removeItem("soul_ok"); localStorage.removeItem("soul_total"); } catch (e) {}
      location.reload();
    });
  }

  function hideNotif() {
    if (!notif) return;
    notif.classList.add("hide");
    setTimeout(function () { notif.style.display = "none"; }, 420);
  }
  setTimeout(hideNotif, 4000);

  window.addEventListener("error", function (e) {
    addLine("JS-ERR  " + (e && e.message ? e.message : "error"), "bad");
    sendTail("JS-ERR");
  });
  window.addEventListener("pagehide", function () {
    sendTail("PAGEHIDE");
  });
  try {
    if (/[?&]auto=1/.test(location.search || "")) setTimeout(function () { try { if (btn) btn.click(); } catch (e) {} }, 80);
  } catch (e) {}
})();
