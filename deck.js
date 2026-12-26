/* deck.js — 互動殼：換頁、縮放、總覽、計時、待補開關、各頁互動。
 * 頁面上的字都在 deck.html；這支只管行為。
 * 快捷鍵：← → 空白鍵 PageUp PageDown 換頁、Home／End、G 總覽、F 全螢幕、T 計時、P 藏待補、Esc 關掉放大層、V 播期末影片。
 * 影片播放中：空白鍵暫停（播完再按＝下一頁）、← → 跳上一件／下一件、↑ ↓ 音量、PageUp PageDown（簡報筆）照樣換頁、Esc 關掉。
 * 網址參數：?print=1 全部頁直向排開（截圖用）；?print=1&open=1 另把各頁的互動層攤開（只給檢查用）；
 *   ?pdf=1 給 PDF 用：點開才看得到的內容全部攤在頁上、按鈕收起、多出作品介紹與問卷明細頁（由 build_pdf.py 印）。
 */
(function () {
  "use strict";
  var params = new URLSearchParams(location.search);
  var PDF = params.get("pdf") === "1";
  var PRINT = PDF || params.get("print") === "1";
  var OPEN = params.get("open") === "1";
  var stage = document.getElementById("stage");
  var slides = Array.prototype.slice.call(document.querySelectorAll("#stage > .slide"));
  var N = slides.length;
  var PART_COLOR = { "1": "#0E7C7B", "2": "#B07A1E", "3": "#A9503B" };
  var cur = 0;
  var view = { s: 1, ox: 0, oy: 0 };
  var zoomed = null;

  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ── 縮放：舞台 1280×720 等比塞進視窗 ── */
  function fit() {
    if (PRINT) return;
    var w = window.innerWidth, h = window.innerHeight;
    var s = Math.min(w / 1280, h / 720);
    view.s = s; view.ox = (w - 1280 * s) / 2; view.oy = (h - 720 * s) / 2;
    stage.style.transform = "translate(" + view.ox + "px," + view.oy + "px) scale(" + s + ")";
    if (zoomed) placeZoom(zoomed);
  }

  /* ── 內嵌頁：翻到那一頁才載入；載入後留著（IDE 連著板子時換頁不會斷） ── */
  function loadFrames(slide) {
    $$("iframe[data-src]", slide).forEach(function (f) {
      if (f.getAttribute("src")) return;
      f.setAttribute("src", f.getAttribute("data-src"));
      f.hidden = false;
      var wait = f.parentNode.querySelector(".wait");
      if (wait) wait.hidden = true;
    });
  }

  /* ── 放大：position:fixed 在有 transform 的舞台裡會以舞台為準，
         所以用舞台座標蓋滿整個視窗，iframe 再照倍率縮放 ── */
  function placeZoom(el) {
    var s = view.s, W = window.innerWidth, H = window.innerHeight;
    el.style.left = (-view.ox / s) + "px";
    el.style.top = (-view.oy / s) + "px";
    el.style.width = (W / s) + "px";
    el.style.height = (H / s) + "px";
    var f = el.querySelector("iframe");
    var z = Math.max(1, s) * (parseFloat(el.getAttribute("data-k2")) || 1);   /* 大螢幕上跟著投影片一起放大，字不會反而變小 */
    if (f) { f.style.width = (W / z) + "px"; f.style.height = (H / z) + "px"; f.style.transform = "scale(" + (z / s) + ")"; }
  }
  function zoom(id) {
    var el = document.getElementById(id);
    if (!el || PRINT || zoomed) return;
    loadFrames(el.closest(".slide"));
    el._style0 = el.getAttribute("style") || "";   /* 記住原本寫在 HTML 上的高度，關掉放大時還原 */
    el.classList.add("zoomed");
    el.style.position = "fixed";
    document.body.classList.add("zooming");
    zoomed = el;
    placeZoom(el);
  }
  function unzoom() {
    if (!zoomed) return false;
    var el = zoomed;
    el.classList.remove("zoomed");
    el.setAttribute("style", el._style0 || "");
    var f = el.querySelector("iframe");
    if (f) { f.style.width = ""; f.style.height = ""; f.style.transform = ""; }
    document.body.classList.remove("zooming");
    zoomed = null;
    return true;
  }

  /* ── 換頁 ── */
  function go(i) {
    i = Math.max(0, Math.min(N - 1, i));
    unzoom();
    closeLayers();
    slides[cur].classList.remove("active");
    cur = i;
    slides[cur].classList.add("active");
    loadFrames(slides[cur]);
    if (location.hash !== "#/" + (cur + 1)) history.replaceState(null, "", "#/" + (cur + 1));
    document.getElementById("pageNo").textContent = (cur + 1) + " / " + N;
    paintProgress();
    $$("#ovGrid button").forEach(function (b, k) { b.classList.toggle("cur", k === cur); });
  }
  function fromHash() {
    var m = /^#\/(\d+)/.exec(location.hash);
    return m ? parseInt(m[1], 10) - 1 : 0;
  }

  /* ── 進度條：三段，對應三個部分 ── */
  var parts = { "1": [], "2": [], "3": [] };
  slides.forEach(function (s, i) { var p = s.getAttribute("data-part"); if (parts[p]) parts[p].push(i); });
  var prog = document.getElementById("progress");
  ["1", "2", "3"].forEach(function (p) {
    var d = document.createElement("div");
    d.className = "ps"; d.style.flex = String(parts[p].length || 1);
    d.style.setProperty("--c", PART_COLOR[p]);
    d.innerHTML = "<i></i>";
    prog.appendChild(d);
  });
  function paintProgress() {
    var segs = prog.querySelectorAll(".ps i");
    ["1", "2", "3"].forEach(function (p, k) {
      var idx = parts[p], done = idx.filter(function (i) { return i <= cur; }).length;
      segs[k].style.width = (idx.length ? done / idx.length * 100 : 0) + "%";
    });
    prog.classList.toggle("ondark", slides[cur].classList.contains("dark"));
  }

  /* ── 總覽格子（G） ── */
  var ov = document.getElementById("overview");
  slides.forEach(function (s, i) {
    var b = document.createElement("button");
    var p = s.getAttribute("data-part");
    if (p) b.style.setProperty("--c", PART_COLOR[p]);
    var num = document.createElement("span");
    num.textContent = "S" + String(i + 1).padStart(2, "0");
    b.appendChild(num);
    b.appendChild(document.createTextNode(s.getAttribute("data-title") || ""));
    b.addEventListener("click", function () { toggleOverview(false); go(i); });
    document.getElementById("ovGrid").appendChild(b);
  });
  function toggleOverview(force) {
    var open = typeof force === "boolean" ? force : !ov.classList.contains("open");
    ov.classList.toggle("open", open);
  }
  document.getElementById("ovClose").addEventListener("click", function () { toggleOverview(false); });

  /* ── 計時器（T）：12:00 變色、15:00 再變色 ── */
  var tEl = document.getElementById("timer"), tTxt = document.getElementById("timerTxt");
  var tPause = document.getElementById("timerPause");
  /* 每頁秒數（15 分鐘版，合計 855 秒，S14 含 170 秒的影片）；正本＝內容規格.md §三。計時器旁顯示「這頁講完」的時間點 */
  var PLAN = [15, 45, 25, 35, 40, 50, 65, 30, 35, 50, 110, 35, 15, 190, 45, 40, 30];
  function goalText() {
    var s = 0; for (var i = 0; i <= cur; i++) s += PLAN[i] || 0;
    return "這頁到 " + String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  }
  var tRun = false, tStart = 0, tAcc = 0, tTick = null;
  function tNow() { return tAcc + (tRun ? Date.now() - tStart : 0); }
  function tPaint() {
    var sec = Math.floor(tNow() / 1000);
    tTxt.textContent = String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0");
    document.getElementById("timerGoal").textContent = goalText();
    tEl.classList.toggle("warn", sec >= 720 && sec < 900);
    tEl.classList.toggle("over", sec >= 900);
    tPause.textContent = tRun ? "暫停" : "繼續";
  }
  function tToggle() {
    tEl.classList.add("show");
    if (tRun) { tAcc = tNow(); tRun = false; } else { tStart = Date.now(); tRun = true; }
    if (!tTick) tTick = setInterval(tPaint, 250);
    tPaint();
  }
  tPause.addEventListener("click", tToggle);
  document.getElementById("timerReset").addEventListener("click", function () { tRun = false; tAcc = 0; tPaint(); tEl.classList.remove("show"); });   /* 歸零＝順便收起來 */

  /* ── 互動層 ── */
  function closeLayers() {
    var any = false;
    $$(".layer.open").forEach(function (l) { l.classList.remove("open"); any = true; });
    var pl = document.getElementById("wkPlayer");
    if (pl) pl.innerHTML = "";
    if (closeFilm()) any = true;
    return any;
  }

  /* S14：三分鐘影片（按鈕或 V 鍵）。蓋滿整頁、有聲音；換頁或按 Esc 就停 */
  var film = document.getElementById("film"), filmLayer = document.getElementById("filmLayer");
  var filmErr = document.getElementById("filmErr"), filmIdx = slides.indexOf(document.getElementById("s14"));
  var filmCh = (filmLayer.getAttribute("data-ch") || "0").split(",").map(Number), filmHide = null;
  function filmOn() { return !filmLayer.hidden; }
  function playFilm() {   /* 剛按播放就按停，瀏覽器會回一個錯；接住就好 */
    var p = film.play();
    if (p && p.catch) p.catch(function () { filmErr.hidden = !film.error; });
  }
  function openFilm() {
    if (PRINT || (filmOn() && !film.ended)) return;   /* 播到一半多按一次 V，不從頭來 */
    toggleOverview(false);
    if (cur !== filmIdx) go(filmIdx); else { unzoom(); closeLayers(); }
    filmLayer.hidden = false;
    document.body.classList.add("filming");
    filmErr.hidden = !film.error;
    film.muted = false;
    if (film.readyState > 0) film.currentTime = 0;
    playFilm();
    film.style.pointerEvents = "none"; setTimeout(function () { film.style.pointerEvents = ""; }, 600);   /* 連點兩下「播影片」，第二下不要變成暫停 */
  }
  function closeFilm() {
    if (!filmOn()) return false;
    film.pause();
    filmLayer.hidden = true;
    document.body.classList.remove("filming");
    return true;
  }
  function filmJump(d) {   /* 跳到上一件／下一件；最後一段再往後＝換下一頁 */
    var t = film.currentTime, k = 0;
    filmCh.forEach(function (s, i) { if (t >= s - 0.05) k = i; });
    if (d < 0 && t - filmCh[k] > 2) d = 0;   /* 播了兩秒以上按 ←，先回到這件開頭 */
    if (k + d >= filmCh.length) { go(cur + 1); return; }
    film.currentTime = filmCh[Math.max(0, k + d)];
    if (film.paused) playFilm();
  }
  document.getElementById("filmOpen").addEventListener("click", function (e) { e.currentTarget.blur(); openFilm(); });
  document.getElementById("filmClose").addEventListener("click", closeFilm);
  film.addEventListener("focus", function () { film.blur(); });   /* 滑鼠點過影片後，空白鍵仍由簡報管 */
  film.addEventListener("error", function () { filmErr.hidden = false; });
  film.addEventListener("ended", closeFilm);   /* 播完自動回作品牆，不停在黑畫面 */
  filmLayer.addEventListener("mousemove", function () {   /* 滑鼠動了才露出關閉鈕，免得擋畫面 */
    filmLayer.classList.add("moving");
    clearTimeout(filmHide);
    filmHide = setTimeout(function () { filmLayer.classList.remove("moving"); }, 2500);
  });
  $$("[data-open]").forEach(function (b) {
    b.addEventListener("click", function () { document.getElementById(b.getAttribute("data-open")).classList.add("open"); });
  });
  document.addEventListener("click", function (e) {
    var x = e.target.closest("[data-close]");
    if (x) closeLayers();
  });

  /* 一頁一組「點一個、看一段」：按鈕帶 data-k，說明帶 data-d（S05、S06、S07、S12、S16） */
  function pickIn(slide, k) {
    $$("[data-k]", slide).forEach(function (b) {
      var on = b.getAttribute("data-k") === k;
      b.classList.toggle("on", on);
      if (b.getAttribute("role") === "tab") b.setAttribute("aria-selected", on ? "true" : "false");
      else b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    $$("[data-d]", slide).forEach(function (d) { d.hidden = d.getAttribute("data-d") !== k; });
  }
  slides.forEach(function (slide) {
    $$("[data-k]", slide).forEach(function (b) {
      b.addEventListener("click", function () { pickIn(slide, b.getAttribute("data-k")); });
    });
  });

  /* S02：114-2／115-1 切換 */
  var s02 = document.getElementById("s02");
  function sem(k) {
    $$("button[data-sem]", s02).forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-sem") === k ? "true" : "false"); });
    $$("div.sem", s02).forEach(function (d) { d.hidden = d.getAttribute("data-sem") !== k; });
  }
  $$("button[data-sem]", s02).forEach(function (b) { b.addEventListener("click", function () { sem(b.getAttribute("data-sem")); }); });

  /* S04：翻卡 */
  $$(".flip").forEach(function (c) {
    c.addEventListener("click", function () {
      var on = !c.classList.contains("on");
      c.classList.toggle("on", on);
      c.setAttribute("aria-pressed", on ? "true" : "false");
    });
  });

  /* S10：腳位三按鈕 */
  var PIN_TEXT = {
    "2": "ESP32 本體小燈在閃，擴充板的紅燈不亮",
    "4": "這支腳沒接東西，什麼都不亮",
    "16": "擴充板的紅燈在閃"
  };
  function pin(k) {
    var s10 = document.getElementById("s10");
    $$("button[data-pin]", s10).forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-pin") === k ? "true" : "false"); });
    document.getElementById("ledOnboard").classList.toggle("lit", k === "2");
    document.getElementById("pin4").classList.toggle("lit", k === "4");
    document.getElementById("ledRed").classList.toggle("lit", k === "16");
    document.getElementById("pinResult").textContent = "Pin(" + k + ")：" + PIN_TEXT[k];
  }
  $$("#s10 button[data-pin]").forEach(function (b) { b.addEventListener("click", function () { pin(b.getAttribute("data-pin")); }); });

  /* 放大鈕 */
  $$("[data-zoom]").forEach(function (b) { b.addEventListener("click", function () { zoom(b.getAttribute("data-zoom")); }); });
  document.getElementById("zoomClose").addEventListener("click", unzoom);

  /* S14：作品牆（先用 works.sample.js，works.js 有資料就蓋過去） */
  var works = (Array.isArray(window.WORKS) && window.WORKS.length) ? window.WORKS : (window.WORKS_SAMPLE || []);
  var grid = document.getElementById("worksGrid");
  function boardSvg() {
    return '<svg viewBox="0 0 360 210" aria-hidden="true"><rect width="360" height="210" fill="#E9EEEC"/>' +
      '<rect x="70" y="45" width="220" height="120" rx="10" fill="none" stroke="#9FB2B0" stroke-width="3"/>' +
      '<circle cx="120" cy="140" r="9" fill="#C9D3D1"/><circle cx="150" cy="140" r="9" fill="#C9D3D1"/><circle cx="180" cy="140" r="9" fill="#C9D3D1"/>' +
      '<rect x="205" y="65" width="65" height="40" rx="4" fill="#C9D3D1"/></svg>';
  }
  var wkCur = 0;
  function openWork(w) {
    wkCur = works.indexOf(w);
    var $id = function (x) { return document.getElementById(x); };
    $id("wkTitle").textContent = w.title || "";
    $id("wkOne").textContent = w.oneLine || "";
    $id("wkHow").textContent = w.how || "";
    $id("wkVer").textContent = w.studentVerified || "";
    $id("wkAi").textContent = w.aiHelped || "";
    $id("wkAi").hidden = $id("wkAiT").hidden = !w.aiHelped;   /* 同學沒寫就不顯示，不代答 */
    var pl = $id("wkPlayer"); pl.innerHTML = "";
    if (w.video && /^https?:/i.test(w.video)) {
      var a = document.createElement("a");
      a.className = "btn"; a.href = w.video; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = "看 demo 影片（新分頁）";
      pl.appendChild(a);
    } else if (w.video) {
      var v = document.createElement("video");
      v.src = w.video; v.poster = w.thumb || ""; v.controls = true; v.autoplay = !PRINT; v.muted = true; v.loop = true; v.playsInline = true;
      pl.appendChild(v);
      if (w.note) { var n = document.createElement("span"); n.className = "sample-tag"; n.textContent = w.note; pl.appendChild(n); }
    } else pl.innerHTML = boardSvg();
    var rb = $id("wkRepo"); rb.hidden = !w.repo;
    if (w.repo) rb.href = w.repo; else rb.removeAttribute("href");
    $id("workLayer").classList.add("open");
  }
  document.getElementById("wkPrev").addEventListener("click", function () { openWork(works[(wkCur + works.length - 1) % works.length]); });
  document.getElementById("wkNext").addEventListener("click", function () { openWork(works[(wkCur + 1) % works.length]); });
  works.forEach(function (w) {
    var b = document.createElement("button");
    b.className = "work";
    var th = document.createElement("div");
    th.className = "thumb";
    if (w.thumb) { var im = document.createElement("img"); im.src = w.thumb; im.alt = ""; th.appendChild(im); }
    else th.innerHTML = boardSvg();
    if (w.placeholder) {
      var tag = document.createElement("span");
      tag.className = "sample-tag"; tag.textContent = "示意，12/22 後換成真作品";
      th.appendChild(tag);
    }
    var meta = document.createElement("div"); meta.className = "meta";
    var h = document.createElement("h3"); h.textContent = w.title || "";
    var p = document.createElement("p"); p.textContent = w.oneLine || "";
    meta.appendChild(h); meta.appendChild(p);
    b.appendChild(th); b.appendChild(meta);
    b.addEventListener("click", function () { openWork(w); });
    grid.appendChild(b);
  });
  if (works.length > 3) grid.classList.add("many");

  /* ── 鍵盤 ── */
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    var k = e.key;
    if (filmOn() && !PRINT) {
      if (k === "ArrowRight" || k === "ArrowLeft") { e.preventDefault(); filmJump(k === "ArrowRight" ? 1 : -1); return; }
      if (k === " ") { e.preventDefault(); if (film.ended) { go(cur + 1); return; } if (film.paused) playFilm(); else film.pause(); return; }
      if (k === "ArrowUp" || k === "ArrowDown") { e.preventDefault(); film.volume = Math.max(0, Math.min(1, film.volume + (k === "ArrowUp" ? 0.1 : -0.1))); return; }
    }
    if (k === "Escape") {
      if (closeFilm()) return;
      if (unzoom()) return;
      if (ov.classList.contains("open")) { toggleOverview(false); return; }
      closeLayers(); return;
    }
    if (PRINT) return;
    if (k === "ArrowRight" || k === "PageDown" || k === " " || k === "ArrowDown") { e.preventDefault(); go(cur + 1); }
    else if (k === "ArrowLeft" || k === "PageUp" || k === "ArrowUp") { e.preventDefault(); go(cur - 1); }
    else if (k === "Home") { e.preventDefault(); go(0); }
    else if (k === "End") { e.preventDefault(); go(N - 1); }
    else if (k === "g" || k === "G") toggleOverview();
    else if (k === "f" || k === "F") {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().then(function () { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(["Escape"]); });   /* 全螢幕時 Esc 先關影片，不先掉出全螢幕 */
    }
    else if (k === "t" || k === "T") tToggle();
    else if (k === "v" || k === "V") openFilm();
    else if (k === "p" || k === "P") document.body.classList.toggle("hide-todo");
  });
  document.getElementById("prevBtn").addEventListener("click", function () { go(cur - 1); });
  document.getElementById("nextBtn").addEventListener("click", function () { go(cur + 1); });
  window.addEventListener("hashchange", function () { var i = fromHash(); if (i !== cur) go(i); });
  window.addEventListener("resize", fit);
  /* 滑鼠點進內嵌頁之後，Esc 與簡報筆由內嵌頁轉回來（那一小段程式是 sync_demos.py 加的） */
  window.addEventListener("message", function (e) {
    var k = e.data && e.data.deckKey;
    if (k !== "Escape" && k !== "PageDown" && k !== "PageUp") return;
    if (document.activeElement) document.activeElement.blur();
    window.focus();
    if (k === "Escape") unzoom(); else go(cur + (k === "PageDown" ? 1 : -1));
  });

  /* ── PDF 版面（?pdf=1）：把點開才看得到的內容攤在頁上。字都從頁面與 works.js 搬，不在這裡另寫 ── */
  function mk(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function extraPage(after, title, src) {   /* 多出來的頁：沿用同一部分的眉標與色帶 */
    var s = mk("section", "slide active");
    s.setAttribute("data-part", after.getAttribute("data-part"));
    s.appendChild(after.querySelector(".kicker").cloneNode(true));
    s.appendChild(mk("h2", "title", title));
    s.appendChild(mk("hr", "rule"));
    var b = mk("div", "body");
    s.appendChild(b);
    s.appendChild(mk("span", "src", src));
    after.parentNode.insertBefore(s, after.nextSibling);
    s._body = b;
    return s;
  }
  function forPdf() {
    var byId = function (x) { return document.getElementById(x); };
    document.body.classList.add("pdf");
    slides.forEach(function (s) {
      $$("[data-d]", s).forEach(function (d) { d.hidden = false; });
      $$("[data-k].on", s).forEach(function (b) { b.classList.remove("on"); });
    });
    $$("div.sem", s02).forEach(function (d) { d.hidden = false; });
    /* S06、S16：說明搬到各自那一條旁邊 */
    ["s06", "s16"].forEach(function (id) {
      var s = byId(id);
      $$(".pick", s).forEach(function (b) {
        b.parentNode.appendChild(s.querySelector('[data-d="' + b.getAttribute("data-k") + '"]'));
      });
    });
    /* S07：四個單元排成一張表 */
    var s07 = byId("s07"), tb = mk("table", "units"), hr = mk("tr"), dls = $$("dl.rows", s07);
    hr.appendChild(mk("th"));
    $$(".tab", s07).forEach(function (u) { hr.appendChild(mk("th", "", u.textContent)); });
    tb.appendChild(hr);
    $$("dt", dls[0]).forEach(function (dt, i) {
      var tr = mk("tr");
      tr.appendChild(mk("th", "", dt.textContent));
      dls.forEach(function (dl) { tr.appendChild(mk("td", "", $$("dd", dl)[i].textContent)); });
      tb.appendChild(tr);
    });
    s07.querySelector(".body").appendChild(tb);
    /* S10：三種寫法的結果一次列出 */
    pin("16");
    var ul = mk("ul", "pinlist");
    ["2", "4", "16"].forEach(function (k) {
      var li = mk("li");
      li.appendChild(mk("b", "mono", "Pin(" + k + ")"));
      li.appendChild(mk("span", "", PIN_TEXT[k]));
      ul.appendChild(li);
    });
    var ne = byId("s10").querySelector(".noerr");
    ne.parentNode.insertBefore(ul, ne);
    /* S14：八件作品，兩件一頁 */
    var at = byId("s14"), pages = Math.ceil(works.length / 2);
    for (var i = 0; i < works.length; i += 2) {
      at = extraPage(at, "期末作品介紹（" + (i / 2 + 1) + "／" + pages + "）", "出處：同學的期末簡報、公開程式庫、影片");
      at._body.classList.add("wkpair");
      works.slice(i, i + 2).forEach(function (w) {
        var a = mk("article"), dl = mk("dl");
        if (w.thumb) { var im = mk("img"); im.src = w.thumb; im.alt = ""; a.appendChild(im); }
        a.appendChild(mk("h3", "", w.title));
        a.appendChild(mk("p", "", w.oneLine));
        [["裝置怎麼運作", w.how], ["卡過什麼、怎麼解", w.studentVerified], ["AI 幫了什麼", w.aiHelped]].forEach(function (x) {
          if (x[1]) { dl.appendChild(mk("dt", "", x[0])); dl.appendChild(mk("dd", "", x[1])); }
        });
        a.appendChild(dl);
        at._body.appendChild(a);
      });
    }
    /* S15：五個構面最高、最低的題目，另加更多原話 */
    var svy = byId("svy"), s15 = svy.closest(".slide");
    var q = extraPage(s15, "問卷：各構面最高與最低的題目", "出處：教學卓越中心課程滿意度問卷分析報告（12/11），滿分 5");
    var t2 = mk("table", "units svytab"), h2 = mk("tr");
    ["構面", "平均", "最高的題目", "最低的題目"].forEach(function (x) { h2.appendChild(mk("th", "", x)); });
    t2.appendChild(h2);
    $$(".fbar", svy).forEach(function (b) {
      var tr = mk("tr"), d = svy.querySelector('[data-d="' + b.getAttribute("data-k") + '"]');
      tr.appendChild(mk("th", "", b.querySelector(".fl").textContent));
      tr.appendChild(mk("td", "", b.querySelector(".fv").textContent));
      d.innerHTML.split("<br>").forEach(function (x) {
        var td = mk("td");
        td.innerHTML = x.trim().replace(/^最(高|低)/, "").trim();
        tr.appendChild(td);
      });
      t2.appendChild(tr);
    });
    q._body.appendChild(t2);
    var v = extraPage(q, "更多學生原話", "出處：教學卓越中心課程滿意度問卷，開放題，未具名，照原文；連第 19 頁共 8 段，出自 3 位同學");
    $$("#voiceLayer h4, #voiceLayer ul").forEach(function (n) { v._body.appendChild(n); });
    v._body.classList.add("voicepage");
    /* 頁碼 */
    var all = $$("#stage > .slide");
    all.forEach(function (s, k) { s.appendChild(mk("span", "pdfno", (k + 1) + " / " + all.length)); });
    document.body.setAttribute("data-ready", String(all.length));
  }

  /* ── 開場 ── */
  if (PRINT) {
    document.documentElement.classList.add("print");
    document.body.classList.add("print");
    slides.forEach(function (s) { s.classList.add("active"); loadFrames(s); });
    if (PDF) { forPdf(); return; }
    if (OPEN) {
      sem("1151");
      $$(".flip").forEach(function (c) { c.classList.add("on"); });
      pickIn(document.getElementById("s05"), "w15");
      pickIn(document.getElementById("s06"), "r2");
      pickIn(document.getElementById("s07"), "w13");
      document.getElementById("installLayer").classList.add("open");
      pin("2");
      pickIn(document.getElementById("s16"), "a2");
      if (works[0]) openWork(works[0]);
    }
    return;
  }
  fit();
  cur = Math.max(0, Math.min(N - 1, fromHash()));
  slides[cur].classList.add("active");
  go(cur);
})();
