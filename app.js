(function () {
  "use strict";

  var STORAGE_KEY = "ponto_estagio_historico_v1";
  // Chave antiga: os dados salvos nela são copiados para a nova na primeira carga.
  var LEGACY_STORAGE_KEY = "rubeus_ponto_historico_v1";

  // Sequência fixa de batidas do dia (índice no array de registros do dia).
  var STEPS = [
    { label: "Início da jornada", button: "Iniciar jornada", status: "Trabalhando", csv: "Inicio jornada" },
    { label: "Pausa almoço", button: "Pausa para almoço", status: "Em almoço", csv: "Pausa almoco" },
    { label: "Retorno almoço", button: "Retorno do almoço", status: "Trabalhando", csv: "Retorno almoco" },
    { label: "Fim da jornada", button: "Encerrar jornada", status: "Jornada encerrada", csv: "Fim jornada" },
  ];

  /* [MODELO RUBEUS] formiguinha mascote desativada
  // Fala e pose da formiguinha conforme quantas batidas já foram feitas hoje.
  var MASCOT = [
    { msg: "Oi! Bora bater o ponto?", img: "img/formiga-oi.png" },
    { msg: "Bom trabalho! Foco total 💪", img: "img/formiga-foco.png" },
    { msg: "Bom almoço! Descansa um pouco 🍽️", img: "img/formiga-almoco.png" },
    { msg: "De volta! Vamos que vamos 🚀", img: "img/formiga-volta.png" },
    { msg: "Jornada encerrada! Hora de descansar 😌", img: "img/formiga-fim.png" },
  ];
  var MASCOT_VERSION = "?v=4";
  var mascotState = -1;

  // Pré-carrega as poses para a troca ser instantânea.
  MASCOT.forEach(function (m) { new Image().src = m.img + MASCOT_VERSION; });
  */

  /** @type {Object.<string, string[]>} data[dateStr] = array of ISO timestamps */
  var data = loadData();

  var els = {
    liveClock: document.getElementById("liveClock"),
    todayLabel: document.getElementById("todayLabel"),
    statusBadge: document.getElementById("statusBadge"),
    punchBtn: document.getElementById("punchBtn"),
    todaySteps: document.getElementById("todaySteps"),
    undoBtn: document.getElementById("undoBtn"),
    // [MODELO RUBEUS] mascotBubble: document.getElementById("mascotBubble"),
    // [MODELO RUBEUS] mascotImg: document.getElementById("mascotImg"),
    todayTotal: document.getElementById("todayTotal"),
    weekTotal: document.getElementById("weekTotal"),
    monthTotal: document.getElementById("monthTotal"),
    allTotal: document.getElementById("allTotal"),
    historyBody: document.getElementById("historyBody"),
    emptyMsg: document.getElementById("emptyMsg"),
    exportBtn: document.getElementById("exportBtn"),
    clearBtn: document.getElementById("clearBtn"),
  };

  function loadData() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        raw = localStorage.getItem(LEGACY_STORAGE_KEY);
        if (raw) localStorage.setItem(STORAGE_KEY, raw);
      }
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      console.error("Falha ao ler histórico salvo:", e);
      return {};
    }
  }

  function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  function todayKey() {
    return dateKey(new Date());
  }

  function dateKey(d) {
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function formatDateLabel(key) {
    var parts = key.split("-").map(Number);
    var d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  }

  function formatTime(iso) {
    var d = new Date(iso);
    return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }

  function formatDuration(ms) {
    if (ms < 0) ms = 0;
    var totalMin = Math.round(ms / 60000);
    var h = Math.floor(totalMin / 60);
    var m = totalMin % 60;
    return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
  }

  // Pairs consecutive punches: 1st=entrada/2nd=saída, 3rd=entrada/4th=saída, etc.
  // An unpaired trailing punch (still "open") counts up to now if it's today.
  function calcDayTotalMs(punches, countOpenAsOfNow) {
    var total = 0;
    for (var i = 0; i < punches.length; i += 2) {
      var start = new Date(punches[i]).getTime();
      if (punches[i + 1]) {
        var end = new Date(punches[i + 1]).getTime();
        total += Math.max(0, end - start);
      } else if (countOpenAsOfNow) {
        total += Math.max(0, Date.now() - start);
      }
    }
    return total;
  }

  function renderClock() {
    els.liveClock.textContent = new Date().toLocaleTimeString("pt-BR");
  }

  function renderToday() {
    var key = todayKey();
    var punches = data[key] || [];
    els.todayLabel.textContent = formatDateLabel(key);

    var count = punches.length;
    var finished = count >= STEPS.length;
    var working = count % 2 === 1;

    if (count === 0) {
      els.statusBadge.textContent = "Fora do expediente";
    } else {
      els.statusBadge.textContent = STEPS[Math.min(count, STEPS.length) - 1].status;
    }
    els.statusBadge.className = "status-badge" + (working ? "" : " out");

    els.punchBtn.disabled = finished;
    els.punchBtn.textContent = finished ? "Jornada encerrada" : STEPS[count].button;
    els.punchBtn.className = "punch-btn" + (working ? " out-mode" : "");

    els.undoBtn.style.display = count ? "" : "none";

    // [MODELO RUBEUS] renderMascot(Math.min(count, MASCOT.length - 1));

    els.todaySteps.innerHTML = "";
    STEPS.forEach(function (step, idx) {
      var box = document.createElement("div");
      box.className = "step" + (idx < count ? " done" : idx === count ? " next" : "");
      var label = document.createElement("span");
      label.className = "step-label";
      label.textContent = step.label;
      var time = document.createElement("span");
      time.className = "step-time";
      time.textContent = punches[idx] ? formatTime(punches[idx]) : "--:--";
      box.appendChild(label);
      box.appendChild(time);
      els.todaySteps.appendChild(box);
    });

    els.todayTotal.textContent = formatDuration(calcDayTotalMs(punches, true));
  }

  /* [MODELO RUBEUS] formiguinha mascote desativada
  // Só mexe no DOM quando a etapa muda (renderToday roda a cada segundo).
  function renderMascot(state) {
    if (state === mascotState) return;
    var first = mascotState === -1;
    mascotState = state;
    var m = MASCOT[state];
    els.mascotImg.src = m.img + MASCOT_VERSION;
    els.mascotBubble.textContent = m.msg;
    if (!first) {
      // reinicia a animação de "pulo" e do balão
      [els.mascotImg, els.mascotBubble].forEach(function (el) {
        el.classList.remove("pop");
        void el.offsetWidth;
        el.classList.add("pop");
      });
    }
  }
  */

  function isSameWeek(key, ref) {
    var d = keyToDate(key);
    var start = new Date(ref);
    var day = (start.getDay() + 6) % 7; // Monday = 0
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - day);
    var end = new Date(start);
    end.setDate(start.getDate() + 7);
    return d >= start && d < end;
  }

  function keyToDate(key) {
    var parts = key.split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function renderSummary() {
    var now = new Date();
    var weekMs = 0, monthMs = 0, allMs = 0;

    Object.keys(data).forEach(function (key) {
      var punches = data[key];
      var isToday = key === todayKey();
      var ms = calcDayTotalMs(punches, isToday);
      allMs += ms;

      var d = keyToDate(key);
      if (isSameWeek(key, now)) weekMs += ms;
      if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) {
        monthMs += ms;
      }
    });

    els.weekTotal.textContent = formatDuration(weekMs);
    els.monthTotal.textContent = formatDuration(monthMs);
    els.allTotal.textContent = formatDuration(allMs);
  }

  function renderHistory() {
    var keys = Object.keys(data).sort().reverse();
    els.historyBody.innerHTML = "";
    els.emptyMsg.style.display = keys.length ? "none" : "block";

    keys.forEach(function (key) {
      var punches = data[key];
      var isToday = key === todayKey();
      var tr = document.createElement("tr");

      var tdDate = document.createElement("td");
      tdDate.className = "row-date";
      tdDate.textContent = formatDateLabel(key);
      tr.appendChild(tdDate);

      STEPS.forEach(function (step, idx) {
        var td = document.createElement("td");
        td.textContent = punches[idx] ? formatTime(punches[idx]) : "—";
        tr.appendChild(td);
      });

      var tdTotal = document.createElement("td");
      tdTotal.className = "row-total";
      tdTotal.textContent = formatDuration(calcDayTotalMs(punches, isToday));
      tr.appendChild(tdTotal);

      var tdActions = document.createElement("td");
      tdActions.className = "row-actions";
      var delBtn = document.createElement("button");
      delBtn.textContent = "Excluir dia";
      delBtn.addEventListener("click", function () {
        if (confirm("Excluir todos os registros de " + formatDateLabel(key) + "?")) {
          delete data[key];
          saveData();
          renderAll();
        }
      });
      tdActions.appendChild(delBtn);
      tr.appendChild(tdActions);

      els.historyBody.appendChild(tr);
    });
  }

  function renderAll() {
    renderToday();
    renderSummary();
    renderHistory();
  }

  function handlePunch() {
    var key = todayKey();
    if (!data[key]) data[key] = [];
    if (data[key].length >= STEPS.length) return;
    data[key].push(new Date().toISOString());
    saveData();
    renderAll();
  }

  function undoLast() {
    var key = todayKey();
    var punches = data[key];
    if (!punches || !punches.length) return;
    var idx = punches.length - 1;
    var label = STEPS[idx] ? STEPS[idx].label : "último registro";
    if (!confirm("Remover \"" + label + "\" (" + formatTime(punches[idx]) + ")?")) return;
    punches.pop();
    if (!punches.length) delete data[key];
    saveData();
    renderAll();
  }

  function exportCSV() {
    var header = ["Data"].concat(STEPS.map(function (s) { return s.csv; }), ["Total"]);
    var rows = [header];
    Object.keys(data)
      .sort()
      .forEach(function (key) {
        var punches = data[key];
        var row = [key];
        STEPS.forEach(function (s, idx) {
          row.push(punches[idx] ? formatTime(punches[idx]) : "");
        });
        row.push(formatDuration(calcDayTotalMs(punches, false)));
        rows.push(row);
      });
    var csv = rows.map(function (r) { return r.join(";"); }).join("\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "ponto-estagio.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function clearAll() {
    if (confirm("Isso vai apagar TODO o histórico de ponto salvo neste navegador. Continuar?")) {
      data = {};
      saveData();
      renderAll();
    }
  }

  els.punchBtn.addEventListener("click", handlePunch);
  els.undoBtn.addEventListener("click", undoLast);
  els.exportBtn.addEventListener("click", exportCSV);
  els.clearBtn.addEventListener("click", clearAll);

  setInterval(function () {
    renderClock();
    renderToday();
    renderSummary();
  }, 1000);

  renderClock();
  renderAll();
})();
