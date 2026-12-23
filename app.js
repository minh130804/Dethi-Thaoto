(() => {
  "use strict";

  const LETTERS = ["A", "B", "C", "D"];
  const STORE_PREFIX = "qlrr_tmqt_2026_v1";
  const THEME_KEY = `${STORE_PREFIX}_theme`;
  const EXAMS = window.QUIZ_EXAMS || [];
  const META = window.QUIZ_META || { bankTotal: 296, pointsPerQuestion: 1 };

  const state = {
    screen: "home", // "home" | "exam" | "review"
    examId: null,
    viewMode: "single", // "single" | "list"
    currentIndex: 0,
    answers: {}, // { [questionIndex]: 0..3 }
    flags: {}, // { [questionIndex]: true }
    elapsedSec: 0,
    timerId: null,
    navFilter: "all", // exam: all|unanswered|answered|flagged; review: all|incorrect|wrong|blank|correct
    reviewFilter: "incorrect",
    reviewSearch: "",
    confirmCallback: null,
    toastTimer: null,
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  const el = {
    btnHome: $("btn-home"),
    brandHome: $("brand-home"),
    subtitle: $("topbar-subtitle"),
    topbarExamStatus: $("topbar-exam-status"),
    progressLabel: $("progress-label"),
    progressFill: $("progress-fill"),
    timerText: $("timer-text"),
    viewModeSwitch: $("view-mode-switch"),
    btnNavDrawer: $("btn-nav-drawer"),
    btnTheme: $("btn-theme"),
    iconMoon: $("icon-moon"),
    iconSun: $("icon-sun"),
    btnSubmitTop: $("btn-submit-top"),

    viewHome: $("view-home"),
    examGridFull: $("exam-grid-full"),
    examGridShort: $("exam-grid-short"),
    statBestOverall: $("stat-best-overall"),

    viewWorkspace: $("view-workspace"),
    resultPanel: $("result-panel"),
    scoreRingFg: $("score-ring-fg"),
    resScore: $("res-score"),
    resScoreTotal: $("res-score-total"),
    resExamLabel: $("res-exam-label"),
    resGradeTitle: $("res-grade-title"),
    resScale10: $("res-scale10"),
    resPercent: $("res-percent"),
    resCorrect: $("res-correct"),
    resWrong: $("res-wrong"),
    resBlank: $("res-blank"),
    resTime: $("res-time"),
    btnRetryExam: $("btn-retry-exam"),
    btnNextExam: $("btn-next-exam"),
    btnBackHomeRes: $("btn-back-home-res"),
    reviewTabs: $("review-tabs"),
    reviewSearch: $("review-search"),
    cntIncorrect: $("cnt-incorrect"),
    cntWrong: $("cnt-wrong"),
    cntBlank: $("cnt-blank"),
    cntCorrect: $("cnt-correct"),
    cntAll: $("cnt-all"),

    singleContainer: $("single-container"),
    listContainer: $("list-container"),
    emptyState: $("empty-state"),
    emptyTitle: $("empty-title"),
    emptyDesc: $("empty-desc"),

    navSidebar: $("nav-sidebar"),
    navSummary: $("nav-summary"),
    btnNavClose: $("btn-nav-close"),
    jumpInput: $("jump-input"),
    btnJump: $("btn-jump"),
    navFilters: $("nav-filters"),
    navGrid: $("nav-grid"),
    navLegend: $("nav-legend"),
    navFootExam: $("nav-foot-exam"),
    btnSubmitSide: $("btn-submit-side"),
    btnResetProgress: $("btn-reset-progress"),
    drawerBackdrop: $("drawer-backdrop"),

    modalSubmit: $("modal-submit"),
    modalClose: $("modal-close"),
    mAnswered: $("m-answered"),
    mUnanswered: $("m-unanswered"),
    mFlagged: $("m-flagged"),
    modalWarnText: $("modal-warn-text"),
    btnGotoUnanswered: $("btn-goto-unanswered"),
    btnCancelSubmit: $("btn-cancel-submit"),
    btnConfirmSubmit: $("btn-confirm-submit"),

    modalConfirm: $("modal-confirm"),
    modalConfirmTitle: $("modal-confirm-title"),
    modalConfirmMsg: $("modal-confirm-msg"),
    modalConfirmClose: $("modal-confirm-close"),
    btnConfirmNo: $("btn-confirm-no"),
    btnConfirmYes: $("btn-confirm-yes"),

    toast: $("toast"),
  };

  function getExam(examId = state.examId) {
    return EXAMS.find((e) => e.id === examId) || null;
  }

  function storageKey(examId) {
    return `${STORE_PREFIX}_exam_${examId}`;
  }

  function loadRecord(examId) {
    try {
      const raw = localStorage.getItem(storageKey(examId));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveRecord(examId, record) {
    try {
      localStorage.setItem(storageKey(examId), JSON.stringify(record));
    } catch {
      // ignore quota issues
    }
  }

  function persistCurrentProgress() {
    if (!state.examId || state.screen !== "exam") return;
    const prev = loadRecord(state.examId) || {};
    saveRecord(state.examId, {
      ...prev,
      inProgress: {
        answers: state.answers,
        flags: state.flags,
        elapsedSec: state.elapsedSec,
        currentIndex: state.currentIndex,
        viewMode: state.viewMode,
        updatedAt: Date.now(),
      },
    });
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(rem)}` : `${pad(mins)}:${pad(rem)}`;
  }

  function formatDate(ts) {
    if (!ts) return "";
    try {
      return new Intl.DateTimeFormat("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(ts));
    } catch {
      return "";
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    clearTimeout(state.toastTimer);
    el.toast.textContent = msg;
    el.toast.hidden = false;
    state.toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 2300);
  }

  function openConfirm(title, message, onYes) {
    el.modalConfirmTitle.textContent = title;
    el.modalConfirmMsg.textContent = message;
    state.confirmCallback = onYes;
    el.modalConfirm.hidden = false;
  }

  function closeConfirm() {
    el.modalConfirm.hidden = true;
    state.confirmCallback = null;
  }

  // ========== Theme ==========
  function applyTheme(theme) {
    const t = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
    el.iconMoon.hidden = t === "dark";
    el.iconSun.hidden = t === "light";
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {}
  }

  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch {}
    if (!saved && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      saved = "dark";
    }
    applyTheme(saved || "light");
  }

  // ========== Timer ==========
  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    el.timerText.textContent = formatTime(state.elapsedSec);
    state.timerId = setInterval(() => {
      state.elapsedSec += 1;
      el.timerText.textContent = formatTime(state.elapsedSec);
      if (state.elapsedSec % 15 === 0) persistCurrentProgress();
    }, 1000);
  }

  // ========== Topbar Sync ==========
  function syncTopbar() {
    const exam = getExam();
    const isHome = state.screen === "home";
    const isExam = state.screen === "exam";
    const isReview = state.screen === "review";

    el.btnHome.hidden = isHome;
    el.topbarExamStatus.hidden = !isExam;
    el.viewModeSwitch.hidden = !isExam;
    el.btnNavDrawer.hidden = isHome;
    el.btnSubmitTop.hidden = !isExam;

    if (isHome) {
      el.subtitle.textContent = "6 bộ đề trắc nghiệm (296 & 120 câu)";
    } else if (isExam && exam) {
      el.subtitle.textContent = `${exam.title} · Mã ${exam.code} · ${exam.questions.length} câu`;
    } else if (isReview && exam) {
      el.subtitle.textContent = `Chấm điểm ${exam.title} · Mã ${exam.code}`;
    }

    el.viewModeSwitch.querySelectorAll(".mode-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === state.viewMode);
    });
  }

  function updateProgressUI() {
    const exam = getExam();
    if (!exam) return;
    const total = exam.questions.length;
    const answeredCount = Object.keys(state.answers).length;
    const pct = total ? Math.round((answeredCount / total) * 100) : 0;
    el.progressLabel.textContent = `Đã làm ${answeredCount}/${total}`;
    el.progressFill.style.width = `${pct}%`;
    el.navSummary.textContent =
      state.screen === "exam"
        ? `${answeredCount} / ${total} đã trả lời`
        : `${computeStats(exam).correct} / ${total} câu đúng`;
  }

  // ========== Grading Helper ==========
  function computeStats(exam) {
    let correct = 0;
    let wrong = 0;
    let blank = 0;
    exam.questions.forEach((q, idx) => {
      const picked = state.answers[idx];
      if (picked === undefined || picked === null) {
        blank += 1;
      } else if (picked === q.answer) {
        correct += 1;
      } else {
        wrong += 1;
      }
    });
    const total = exam.questions.length;
    return {
      total,
      correct,
      wrong,
      blank,
      incorrect: wrong + blank,
      score: correct * (exam.pointsPerQuestion || 1),
      percent: total ? (correct / total) * 100 : 0,
      scale10: total ? (correct / total) * 10 : 0,
    };
  }

  // ========== Home Screen ==========
  function renderExamCard(exam, idx) {
    const total = exam.questions.length;
    const rec = loadRecord(exam.id);
    const inProg = rec && rec.inProgress;
    const last = rec && rec.lastResult;
    const best = rec && typeof rec.bestScore === "number" ? rec.bestScore : null;

    const progCount = inProg ? Object.keys(inProg.answers || {}).length : 0;
    let statusHtml = `<div class="exam-status-box">Chưa có bài làm đã lưu. Sẵn sàng bắt đầu ${total} câu.</div>`;
    if (inProg && progCount > 0) {
      statusHtml = `<div class="exam-status-box in-progress"><strong>Đang làm dở:</strong> ${progCount}/${total} câu · ${formatTime(inProg.elapsedSec || 0)}</div>`;
    } else if (last) {
      statusHtml = `<div class="exam-status-box done"><strong>Lần gần nhất:</strong> ${last.score}/${total} điểm${best !== null && best !== last.score ? ` · Cao nhất: ${best}/${total}` : ""} (${formatDate(last.submittedAt)})</div>`;
    }

    const d = exam.answerDistribution || {};
    const distHtml = LETTERS.map((L) => `<span class="dist-chip">${L}: ${d[L] ?? 0}</span>`).join("");

    const primaryLabel = inProg && progCount > 0 ? "Tiếp tục làm bài" : "Bắt đầu làm bài";
    const subBtns = [];
    if (last) {
      subBtns.push(`<button class="btn btn-secondary btn-sm" data-action="view-last" data-exam="${exam.id}">Xem lại bài cũ</button>`);
    }
    if (inProg && progCount > 0) {
      subBtns.push(`<button class="btn btn-ghost btn-sm" data-action="restart" data-exam="${exam.id}">Làm lại từ đầu</button>`);
    }

    return `
      <article class="exam-card" data-idx="${idx}">
        <div class="exam-card-top">
          <div class="exam-num-badge">${idx + 1}</div>
          <span class="exam-code">Mã ${escapeHtml(exam.code)}</span>
        </div>
        <div>
          <h2>${escapeHtml(exam.title)}</h2>
          <p class="exam-desc">${escapeHtml(exam.description)}</p>
        </div>
        <div class="exam-meta-pills">
          <span class="pill">${total} câu hỏi</span>
          <span class="pill">1 điểm / câu</span>
          <span class="pill">Tổng ${total} điểm</span>
        </div>
        <div class="dist-bar-wrap">
          <span class="dist-label">Phân bố đáp án đúng sau khi trộn</span>
          <div class="dist-chips">${distHtml}</div>
        </div>
        ${statusHtml}
        <div class="exam-card-actions">
          <button class="btn btn-primary btn-block" data-action="start" data-exam="${exam.id}">${primaryLabel}</button>
          ${subBtns.length ? `<div class="exam-card-subactions">${subBtns.join("")}</div>` : ""}
        </div>
      </article>
    `;
  }

  function renderHome() {
    stopTimer();
    closeDrawer();
    state.screen = "home";
    state.examId = null;
    el.viewHome.hidden = false;
    el.viewWorkspace.hidden = true;
    syncTopbar();

    let bestPct = null;
    const fullCards = [];
    const shortCards = [];
    EXAMS.forEach((exam, idx) => {
      const rec = loadRecord(exam.id);
      const best = rec && typeof rec.bestScore === "number" ? rec.bestScore : null;
      if (best !== null && exam.questions.length > 0) {
        const pct = (best / exam.questions.length) * 100;
        if (bestPct === null || pct > bestPct) bestPct = pct;
      }
      const html = renderExamCard(exam, idx);
      if (exam.group === "short") shortCards.push(html);
      else fullCards.push(html);
    });

    el.examGridFull.innerHTML = fullCards.join("");
    el.examGridShort.innerHTML = shortCards.join("");
    el.statBestOverall.textContent = bestPct !== null ? `${bestPct.toFixed(1)}%` : "—";
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // ========== Start / Resume Exam ==========
  function startExam(examId, forceFresh = false) {
    const exam = getExam(examId);
    if (!exam) return;
    state.examId = examId;
    state.screen = "exam";
    state.navFilter = "all";

    const rec = loadRecord(examId);
    if (!forceFresh && rec && rec.inProgress) {
      state.answers = { ...(rec.inProgress.answers || {}) };
      state.flags = { ...(rec.inProgress.flags || {}) };
      state.elapsedSec = rec.inProgress.elapsedSec || 0;
      state.currentIndex = Math.min(Math.max(0, rec.inProgress.currentIndex || 0), exam.questions.length - 1);
      state.viewMode = rec.inProgress.viewMode === "list" ? "list" : "single";
    } else {
      state.answers = {};
      state.flags = {};
      state.elapsedSec = 0;
      state.currentIndex = 0;
      state.viewMode = "single";
      if (forceFresh) {
        const prev = rec || {};
        delete prev.inProgress;
        saveRecord(examId, prev);
      }
    }

    el.viewHome.hidden = true;
    el.viewWorkspace.hidden = false;
    el.resultPanel.hidden = true;
    el.emptyState.hidden = true;
    el.navFootExam.hidden = false;
    el.jumpInput.max = String(exam.questions.length);
    el.jumpInput.placeholder = `Nhảy tới câu (1–${exam.questions.length})`;

    syncTopbar();
    renderNavFiltersAndLegend();
    renderExamContent();
    renderNavGrid();
    updateProgressUI();
    startTimer();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function renderNavFiltersAndLegend() {
    if (state.screen === "exam") {
      el.navFilters.innerHTML = `
        <button class="nav-filter-btn ${state.navFilter === "all" ? "active" : ""}" data-nfilter="all">Tất cả</button>
        <button class="nav-filter-btn ${state.navFilter === "unanswered" ? "active" : ""}" data-nfilter="unanswered">Chưa làm</button>
        <button class="nav-filter-btn ${state.navFilter === "answered" ? "active" : ""}" data-nfilter="answered">Đã làm</button>
        <button class="nav-filter-btn ${state.navFilter === "flagged" ? "active" : ""}" data-nfilter="flagged">Đánh dấu</button>
      `;
      el.navLegend.innerHTML = `
        <span class="leg"><i class="sw sw-answered"></i>Đã làm</span>
        <span class="leg"><i class="sw sw-blank"></i>Chưa làm</span>
        <span class="leg"><i class="sw sw-flagged"></i>Đánh dấu</span>
      `;
    } else {
      el.navFilters.innerHTML = `
        <button class="nav-filter-btn ${state.navFilter === "all" ? "active" : ""}" data-nfilter="all">Tất cả</button>
        <button class="nav-filter-btn ${state.navFilter === "incorrect" ? "active" : ""}" data-nfilter="incorrect">Sai/Trống</button>
        <button class="nav-filter-btn ${state.navFilter === "wrong" ? "active" : ""}" data-nfilter="wrong">Chọn sai</button>
        <button class="nav-filter-btn ${state.navFilter === "blank" ? "active" : ""}" data-nfilter="blank">Chưa làm</button>
        <button class="nav-filter-btn ${state.navFilter === "correct" ? "active" : ""}" data-nfilter="correct">Đúng</button>
      `;
      el.navLegend.innerHTML = `
        <span class="leg"><i class="sw sw-ok"></i>Đúng</span>
        <span class="leg"><i class="sw sw-err"></i>Chọn sai</span>
        <span class="leg"><i class="sw sw-warn"></i>Chưa làm</span>
      `;
    }
  }

  // ========== Question Card Builder ==========
  function buildQuestionCardHtml(q, idx, mode) {
    // mode: "exam" | "review"
    const picked = state.answers[idx];
    const isFlagged = !!state.flags[idx];
    const isAnswered = picked !== undefined && picked !== null;

    let cardClass = "q-card";
    let statusBadge = "";
    if (mode === "review") {
      if (!isAnswered) {
        cardClass += " review-blank";
        statusBadge = `<span class="q-status-pill blank">Chưa trả lời · 0đ</span>`;
      } else if (picked === q.answer) {
        cardClass += " review-correct";
        statusBadge = `<span class="q-status-pill correct">Đúng · +1đ</span>`;
      } else {
        cardClass += " review-wrong";
        statusBadge = `<span class="q-status-pill wrong">Sai · 0đ</span>`;
      }
    }

    const optionsHtml = q.options
      .map((optText, oi) => {
        let cls = "opt-btn";
        let tag = "";
        const disabled = mode === "review" ? "disabled" : "";
        if (mode === "exam") {
          if (picked === oi) cls += " selected";
        } else {
          if (oi === q.answer) {
            cls += " correct-ans";
            tag = `<span class="opt-tag">${picked === oi ? "Bạn chọn · Đúng" : "Đáp án đúng"}</span>`;
          } else if (picked === oi) {
            cls += " wrong-ans";
            tag = `<span class="opt-tag">Bạn chọn</span>`;
          }
        }
        return `
          <button type="button" class="${cls}" data-qidx="${idx}" data-opt="${oi}" ${disabled}>
            <span class="opt-letter">${LETTERS[oi]}</span>
            <span class="opt-content">${escapeHtml(optText)}</span>
            ${tag}
          </button>
        `;
      })
      .join("");

    const rightControls =
      mode === "exam"
        ? `
          <div class="q-actions">
            ${isAnswered ? `<button type="button" class="btn-clear-opt" data-clear="${idx}" title="Bỏ chọn đáp án">Bỏ chọn</button>` : ""}
            <button type="button" class="btn-flag ${isFlagged ? "active" : ""}" data-flag="${idx}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="${isFlagged ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
              ${isFlagged ? "Đã đánh dấu" : "Đánh dấu"}
            </button>
          </div>
        `
        : "";

    return `
      <article class="${cardClass}" id="q-card-${idx}" data-qidx="${idx}">
        <div class="q-header">
          <div class="q-badges">
            <span class="q-num-pill">Câu ${idx + 1}</span>
            <span class="q-orig-pill">Câu gốc #${q.origId}</span>
            ${statusBadge}
          </div>
          ${rightControls}
        </div>
        <h3 class="q-text">${escapeHtml(q.question)}</h3>
        <div class="options-group">${optionsHtml}</div>
      </article>
    `;
  }

  function renderExamContent() {
    const exam = getExam();
    if (!exam) return;
    if (state.viewMode === "single") {
      el.singleContainer.hidden = false;
      el.listContainer.hidden = true;
      renderSingleQuestion();
    } else {
      el.singleContainer.hidden = true;
      el.listContainer.hidden = false;
      el.listContainer.innerHTML = exam.questions
        .map((q, idx) => buildQuestionCardHtml(q, idx, "exam"))
        .join("");
    }
  }

  function renderSingleQuestion() {
    const exam = getExam();
    if (!exam) return;
    const idx = state.currentIndex;
    const total = exam.questions.length;
    const q = exam.questions[idx];
    const isFirst = idx === 0;
    const isLast = idx === total - 1;

    el.singleContainer.innerHTML = `
      ${buildQuestionCardHtml(q, idx, "exam")}
      <div class="single-nav">
        <button class="btn btn-secondary" id="btn-prev-q" ${isFirst ? "disabled" : ""}>← Câu trước</button>
        <div class="single-nav-center">
          Câu <strong>${idx + 1}</strong> / ${total}
          ${state.flags[idx] ? ' · <span style="color:var(--warn)">Đã đánh dấu</span>' : ""}
        </div>
        ${
          isLast
            ? `<button class="btn btn-primary" id="btn-finish-q">Nộp bài &amp; chấm điểm</button>`
            : `<button class="btn btn-primary" id="btn-next-q">Câu tiếp →</button>`
        }
      </div>
    `;

    const prev = $("btn-prev-q");
    const next = $("btn-next-q");
    const fin = $("btn-finish-q");
    if (prev) prev.onclick = () => goToQuestion(idx - 1);
    if (next) next.onclick = () => goToQuestion(idx + 1);
    if (fin) fin.onclick = openSubmitModal;
  }

  // ========== Answer & Flag Updates ==========
  function selectOption(qIdx, optIdx) {
    if (state.screen !== "exam") return;
    const exam = getExam();
    if (!exam || !exam.questions[qIdx] || optIdx < 0 || optIdx >= exam.questions[qIdx].options.length) return;
    if (state.answers[qIdx] === optIdx) {
      delete state.answers[qIdx];
    } else {
      state.answers[qIdx] = optIdx;
    }
    state.currentIndex = qIdx;

    if (state.viewMode === "single") {
      renderSingleQuestion();
    } else {
      const card = $(`q-card-${qIdx}`);
      if (card) {
        const exam = getExam();
        card.outerHTML = buildQuestionCardHtml(exam.questions[qIdx], qIdx, "exam");
      }
    }
    updateNavCell(qIdx);
    updateProgressUI();
    persistCurrentProgress();
  }

  function clearOption(qIdx) {
    if (state.screen !== "exam") return;
    delete state.answers[qIdx];
    if (state.viewMode === "single") {
      renderSingleQuestion();
    } else {
      const card = $(`q-card-${qIdx}`);
      if (card) card.outerHTML = buildQuestionCardHtml(getExam().questions[qIdx], qIdx, "exam");
    }
    updateNavCell(qIdx);
    updateProgressUI();
    persistCurrentProgress();
  }

  function toggleFlag(qIdx) {
    if (state.screen !== "exam") return;
    if (state.flags[qIdx]) delete state.flags[qIdx];
    else state.flags[qIdx] = true;
    if (state.viewMode === "single") {
      renderSingleQuestion();
    } else {
      const card = $(`q-card-${qIdx}`);
      if (card) card.outerHTML = buildQuestionCardHtml(getExam().questions[qIdx], qIdx, "exam");
    }
    updateNavCell(qIdx);
    persistCurrentProgress();
  }

  // ========== Navigator Grid ==========
  function cellMatchesFilter(idx, exam) {
    const f = state.navFilter;
    if (f === "all") return true;
    const picked = state.answers[idx];
    const isAnswered = picked !== undefined && picked !== null;
    if (state.screen === "exam") {
      if (f === "answered") return isAnswered;
      if (f === "unanswered") return !isAnswered;
      if (f === "flagged") return !!state.flags[idx];
    } else {
      const q = exam.questions[idx];
      if (f === "correct") return isAnswered && picked === q.answer;
      if (f === "wrong") return isAnswered && picked !== q.answer;
      if (f === "blank") return !isAnswered;
      if (f === "incorrect") return !isAnswered || picked !== q.answer;
    }
    return true;
  }

  function cellClasses(idx, exam) {
    const cls = ["nav-cell"];
    const picked = state.answers[idx];
    const isAnswered = picked !== undefined && picked !== null;
    if (state.screen === "exam") {
      if (isAnswered) cls.push("answered");
      if (state.flags[idx]) cls.push("flagged");
      if (idx === state.currentIndex) cls.push("current");
    } else {
      const q = exam.questions[idx];
      if (!isAnswered) cls.push("r-blank");
      else if (picked === q.answer) cls.push("r-correct");
      else cls.push("r-wrong");
    }
    return cls.join(" ");
  }

  function renderNavGrid() {
    const exam = getExam();
    if (!exam) return;
    const html = [];
    for (let i = 0; i < exam.questions.length; i++) {
      if (!cellMatchesFilter(i, exam)) continue;
      html.push(`<button type="button" class="${cellClasses(i, exam)}" data-nav="${i}">${i + 1}</button>`);
    }
    el.navGrid.innerHTML =
      html.length > 0
        ? html.join("")
        : `<div style="grid-column:1/-1;text-align:center;color:var(--text-3);font-size:12.5px;padding:18px 0;">Không có câu nào</div>`;
  }

  function updateNavCell(idx) {
    const exam = getExam();
    if (!exam) return;
    if (state.navFilter !== "all") {
      renderNavGrid();
      return;
    }
    const prevCurr = el.navGrid.querySelector(".nav-cell.current");
    if (prevCurr) prevCurr.classList.remove("current");
    const btn = el.navGrid.querySelector(`[data-nav="${idx}"]`);
    if (btn) btn.className = cellClasses(idx, exam);
  }

  function goToQuestion(idx) {
    const exam = getExam();
    if (!exam) return;
    const clamped = Math.min(Math.max(0, idx), exam.questions.length - 1);
    const oldIdx = state.currentIndex;
    state.currentIndex = clamped;
    closeDrawer();

    if (state.screen === "exam") {
      if (state.viewMode === "single") {
        renderSingleQuestion();
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        const card = $(`q-card-${clamped}`);
        if (card) {
          card.scrollIntoView({ behavior: "smooth", block: "start" });
          card.classList.add("highlight");
          setTimeout(() => card.classList.remove("highlight"), 1200);
        }
      }
      if (state.navFilter === "all") {
        const oldBtn = el.navGrid.querySelector(`[data-nav="${oldIdx}"]`);
        const newBtn = el.navGrid.querySelector(`[data-nav="${clamped}"]`);
        if (oldBtn) oldBtn.classList.remove("current");
        if (newBtn) newBtn.classList.add("current");
      }
      persistCurrentProgress();
    } else if (state.screen === "review") {
      let card = $(`q-card-${clamped}`);
      if (!card) {
        // Switch filter to all so the target question is visible
        state.reviewFilter = "all";
        state.reviewSearch = "";
        el.reviewSearch.value = "";
        syncReviewTabs();
        renderReviewList();
        card = $(`q-card-${clamped}`);
      }
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "start" });
        card.classList.add("highlight");
        setTimeout(() => card.classList.remove("highlight"), 1200);
      }
    }
  }

  // ========== Drawer (Mobile) ==========
  function openDrawer() {
    el.navSidebar.classList.add("open");
    el.drawerBackdrop.hidden = false;
  }

  function closeDrawer() {
    el.navSidebar.classList.remove("open");
    el.drawerBackdrop.hidden = true;
  }

  // ========== Submit & Grading ==========
  function openSubmitModal() {
    const exam = getExam();
    if (!exam) return;
    const total = exam.questions.length;
    const answered = Object.keys(state.answers).length;
    const unanswered = total - answered;
    const flagged = Object.keys(state.flags).length;

    el.mAnswered.textContent = answered;
    el.mUnanswered.textContent = unanswered;
    el.mFlagged.textContent = flagged;

    if (unanswered > 0) {
      el.modalWarnText.className = "modal-warn";
      el.modalWarnText.textContent = `Còn ${unanswered} câu chưa trả lời. Các câu chưa làm sẽ bị tính 0 điểm (sai) khi chấm bài.`;
      el.btnGotoUnanswered.hidden = false;
    } else {
      el.modalWarnText.className = "modal-warn ok";
      el.modalWarnText.textContent = `Bạn đã trả lời đầy đủ tất cả ${total} câu hỏi. Sẵn sàng nộp bài để xem điểm!`;
      el.btnGotoUnanswered.hidden = true;
    }
    el.modalSubmit.hidden = false;
  }

  function closeSubmitModal() {
    el.modalSubmit.hidden = true;
  }

  function submitExam() {
    closeSubmitModal();
    stopTimer();
    const exam = getExam();
    if (!exam) return;
    const stats = computeStats(exam);
    const prev = loadRecord(exam.id) || {};
    const bestScore =
      typeof prev.bestScore === "number" ? Math.max(prev.bestScore, stats.score) : stats.score;

    const resultRecord = {
      answers: { ...state.answers },
      flags: { ...state.flags },
      elapsedSec: state.elapsedSec,
      score: stats.score,
      correct: stats.correct,
      wrong: stats.wrong,
      blank: stats.blank,
      submittedAt: Date.now(),
    };
    saveRecord(exam.id, {
      bestScore,
      lastResult: resultRecord,
    });

    enterReviewScreen(resultRecord);
    showToast(`Đã chấm bài: ${stats.score}/${stats.total} điểm`);
  }

  function enterReviewScreen(resultRecord) {
    stopTimer();
    const exam = getExam();
    if (!exam) return;

    state.screen = "review";
    state.answers = { ...(resultRecord.answers || {}) };
    state.flags = { ...(resultRecord.flags || {}) };
    state.elapsedSec = resultRecord.elapsedSec || 0;
    state.reviewSearch = "";
    el.reviewSearch.value = "";
    state.navFilter = "all";

    const stats = computeStats(exam);
    // Default right to wrong/unanswered questions if any exist; else show all
    state.reviewFilter = stats.incorrect > 0 ? "incorrect" : "all";

    el.viewHome.hidden = true;
    el.viewWorkspace.hidden = false;
    el.resultPanel.hidden = false;
    el.singleContainer.hidden = true;
    el.listContainer.hidden = false;
    el.navFootExam.hidden = true;
    el.jumpInput.max = String(exam.questions.length);
    el.jumpInput.placeholder = `Nhảy tới câu (1–${exam.questions.length})`;

    syncTopbar();
    renderNavFiltersAndLegend();
    updateProgressUI();

    // Populate result hero
    el.resExamLabel.textContent = `KẾT QUẢ ${exam.title.toUpperCase()} · MÃ ${exam.code}`;
    el.resScore.textContent = stats.score;
    el.resScoreTotal.textContent = `/ ${stats.total} điểm`;
    el.resScale10.textContent = stats.scale10.toFixed(2);
    el.resPercent.textContent = `${stats.percent.toFixed(1)}%`;
    el.resCorrect.textContent = stats.correct;
    el.resWrong.textContent = stats.wrong;
    el.resBlank.textContent = stats.blank;
    el.resTime.textContent = formatTime(state.elapsedSec);

    let title = "Cần ôn tập thêm";
    let ringColor = "var(--err)";
    if (stats.percent >= 90) {
      title = "Xuất sắc! Nắm rất vững kiến thức";
      ringColor = "var(--ok)";
    } else if (stats.percent >= 80) {
      title = "Giỏi! Kết quả rất tốt";
      ringColor = "var(--ok)";
    } else if (stats.percent >= 65) {
      title = "Khá! Ôn lại các câu sai để tối đa điểm";
      ringColor = "var(--primary)";
    } else if (stats.percent >= 50) {
      title = "Đạt yêu cầu cơ bản";
      ringColor = "var(--warn)";
    }
    el.resGradeTitle.textContent = title;
    const circumference = 2 * Math.PI * 52;
    el.scoreRingFg.style.stroke = ringColor;
    el.scoreRingFg.style.strokeDashoffset = String(circumference);
    requestAnimationFrame(() => {
      el.scoreRingFg.style.strokeDashoffset = String(circumference * (1 - stats.percent / 100));
    });

    el.cntIncorrect.textContent = stats.incorrect;
    el.cntWrong.textContent = stats.wrong;
    el.cntBlank.textContent = stats.blank;
    el.cntCorrect.textContent = stats.correct;
    el.cntAll.textContent = stats.total;

    syncReviewTabs();
    renderReviewList();
    renderNavGrid();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function syncReviewTabs() {
    el.reviewTabs.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.filter === state.reviewFilter);
    });
  }

  function renderReviewList() {
    const exam = getExam();
    if (!exam) return;
    const query = state.reviewSearch.trim().toLowerCase();
    const cards = [];

    exam.questions.forEach((q, idx) => {
      const picked = state.answers[idx];
      const isAnswered = picked !== undefined && picked !== null;
      const isCorrect = isAnswered && picked === q.answer;
      const isWrong = isAnswered && picked !== q.answer;
      const isBlank = !isAnswered;

      const f = state.reviewFilter;
      if (f === "incorrect" && isCorrect) return;
      if (f === "wrong" && !isWrong) return;
      if (f === "blank" && !isBlank) return;
      if (f === "correct" && !isCorrect) return;

      if (query) {
        const hay = `${idx + 1} ${q.origId} câu ${idx + 1} ${q.question} ${q.options.join(" ")}`.toLowerCase();
        if (!hay.includes(query)) return;
      }
      cards.push(buildQuestionCardHtml(q, idx, "review"));
    });

    if (cards.length === 0) {
      el.listContainer.innerHTML = "";
      el.emptyState.hidden = false;
      if (state.reviewFilter === "incorrect" && !query) {
        const total = exam.questions.length;
        el.emptyTitle.textContent = "Tuyệt vời! Bạn không sai câu nào!";
        el.emptyDesc.textContent = `Đạt điểm tuyệt đối ${total}/${total}. Chuyển sang tab “Tất cả” để xem lại.`;
      } else {
        el.emptyTitle.textContent = "Không có câu hỏi phù hợp";
        el.emptyDesc.textContent = "Hãy thử đổi bộ lọc hoặc từ khóa tìm kiếm.";
      }
    } else {
      el.emptyState.hidden = true;
      el.listContainer.innerHTML = cards.join("");
    }
  }

  // ========== Events ==========
  function bindEvents() {
    el.btnTheme.addEventListener("click", () => {
      const curr = document.documentElement.getAttribute("data-theme");
      applyTheme(curr === "dark" ? "light" : "dark");
    });

    const goHome = () => {
      if (state.screen === "exam") persistCurrentProgress();
      renderHome();
    };
    el.btnHome.addEventListener("click", goHome);
    el.brandHome.addEventListener("click", goHome);
    el.brandHome.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") goHome();
    });

    // Home exam grid buttons (delegated on both full and short grids)
    const onExamGridClick = (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;
      const examId = btn.dataset.exam;
      if (action === "start") {
        startExam(examId, false);
      } else if (action === "restart") {
        const exam = getExam(examId);
        openConfirm(
          "Làm lại từ đầu?",
          `Toàn bộ đáp án đang làm dở của ${exam ? exam.title : "đề này"} sẽ bị xóa để bắt đầu lại.`,
          () => startExam(examId, true)
        );
      } else if (action === "view-last") {
        const rec = loadRecord(examId);
        if (rec && rec.lastResult) {
          state.examId = examId;
          enterReviewScreen(rec.lastResult);
        }
      }
    };
    el.examGridFull.addEventListener("click", onExamGridClick);
    el.examGridShort.addEventListener("click", onExamGridClick);

    // View mode switch
    el.viewModeSwitch.addEventListener("click", (e) => {
      const btn = e.target.closest(".mode-btn");
      if (!btn || state.screen !== "exam") return;
      const mode = btn.dataset.mode;
      if (mode === state.viewMode) return;
      state.viewMode = mode;
      syncTopbar();
      renderExamContent();
      persistCurrentProgress();
      if (mode === "list") {
        const card = $(`q-card-${state.currentIndex}`);
        if (card) card.scrollIntoView({ behavior: "instant", block: "start" });
      } else {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    });

    // Question interactions (delegated)
    const handleWorkspaceClick = (e) => {
      const optBtn = e.target.closest(".opt-btn");
      if (optBtn && !optBtn.disabled) {
        selectOption(Number(optBtn.dataset.qidx), Number(optBtn.dataset.opt));
        return;
      }
      const flagBtn = e.target.closest("[data-flag]");
      if (flagBtn) {
        toggleFlag(Number(flagBtn.dataset.flag));
        return;
      }
      const clearBtn = e.target.closest("[data-clear]");
      if (clearBtn) {
        clearOption(Number(clearBtn.dataset.clear));
        return;
      }
    };
    el.singleContainer.addEventListener("click", handleWorkspaceClick);
    el.listContainer.addEventListener("click", handleWorkspaceClick);

    // Navigator
    el.navGrid.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-nav]");
      if (!btn) return;
      goToQuestion(Number(btn.dataset.nav));
    });

    el.navFilters.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-nfilter]");
      if (!btn) return;
      state.navFilter = btn.dataset.nfilter;
      el.navFilters.querySelectorAll(".nav-filter-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      renderNavGrid();
    });

    const handleJump = () => {
      const exam = getExam();
      const maxQ = exam ? exam.questions.length : 1;
      const val = parseInt(el.jumpInput.value, 10);
      if (Number.isNaN(val) || val < 1 || val > maxQ) {
        showToast(`Nhập số câu từ 1 đến ${maxQ}`);
        return;
      }
      el.jumpInput.value = "";
      goToQuestion(val - 1);
    };
    el.btnJump.addEventListener("click", handleJump);
    el.jumpInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleJump();
    });

    el.btnNavDrawer.addEventListener("click", openDrawer);
    el.btnNavClose.addEventListener("click", closeDrawer);
    el.drawerBackdrop.addEventListener("click", closeDrawer);

    // Submit buttons
    el.btnSubmitTop.addEventListener("click", openSubmitModal);
    el.btnSubmitSide.addEventListener("click", () => {
      closeDrawer();
      openSubmitModal();
    });
    el.modalClose.addEventListener("click", closeSubmitModal);
    el.btnCancelSubmit.addEventListener("click", closeSubmitModal);
    el.btnConfirmSubmit.addEventListener("click", submitExam);
    el.btnGotoUnanswered.addEventListener("click", () => {
      closeSubmitModal();
      const exam = getExam();
      const firstBlank = exam.questions.findIndex((_, i) => state.answers[i] === undefined);
      if (firstBlank >= 0) goToQuestion(firstBlank);
    });
    el.modalSubmit.addEventListener("click", (e) => {
      if (e.target === el.modalSubmit) closeSubmitModal();
    });

    // Reset current progress
    el.btnResetProgress.addEventListener("click", () => {
      const exam = getExam();
      openConfirm(
        "Xóa bài làm hiện tại?",
        `Bạn có chắc muốn xóa hết đáp án đã chọn trong ${exam ? exam.title : "đề này"} và làm lại từ đầu?`,
        () => startExam(state.examId, true)
      );
    });

    // Confirm modal
    el.modalConfirmClose.addEventListener("click", closeConfirm);
    el.btnConfirmNo.addEventListener("click", closeConfirm);
    el.btnConfirmYes.addEventListener("click", () => {
      const cb = state.confirmCallback;
      closeConfirm();
      if (cb) cb();
    });
    el.modalConfirm.addEventListener("click", (e) => {
      if (e.target === el.modalConfirm) closeConfirm();
    });

    // Review controls
    el.reviewTabs.addEventListener("click", (e) => {
      const btn = e.target.closest(".tab-btn");
      if (!btn) return;
      state.reviewFilter = btn.dataset.filter;
      syncReviewTabs();
      renderReviewList();
    });

    el.reviewSearch.addEventListener("input", () => {
      state.reviewSearch = el.reviewSearch.value;
      renderReviewList();
    });

    el.btnRetryExam.addEventListener("click", () => {
      startExam(state.examId, true);
    });
    el.btnNextExam.addEventListener("click", () => {
      const idx = EXAMS.findIndex((e) => e.id === state.examId);
      const next = EXAMS[(idx + 1) % EXAMS.length];
      if (next) startExam(next.id, false);
    });
    el.btnBackHomeRes.addEventListener("click", renderHome);

    // Keyboard shortcuts for single-question exam mode
    document.addEventListener("keydown", (e) => {
      if (state.screen !== "exam") return;
      if (!el.modalSubmit.hidden || !el.modalConfirm.hidden) {
        if (e.key === "Escape") {
          closeSubmitModal();
          closeConfirm();
        }
        return;
      }
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (state.viewMode !== "single") return;

      const key = e.key.toLowerCase();
      if (key === "arrowright") {
        e.preventDefault();
        goToQuestion(state.currentIndex + 1);
      } else if (key === "arrowleft") {
        e.preventDefault();
        goToQuestion(state.currentIndex - 1);
      } else if (["a", "b", "c", "d"].includes(key)) {
        selectOption(state.currentIndex, "abcd".indexOf(key));
      } else if (["1", "2", "3", "4"].includes(key)) {
        selectOption(state.currentIndex, Number(key) - 1);
      } else if (key === "f") {
        toggleFlag(state.currentIndex);
      }
    });

    window.addEventListener("beforeunload", () => {
      if (state.screen === "exam") persistCurrentProgress();
    });
  }

  // ========== Init ==========
  initTheme();
  bindEvents();
  if (!EXAMS.length) {
    el.examGridFull.innerHTML = `<div class="empty-state"><h3>Không tải được dữ liệu đề thi</h3><p>Kiểm tra file <code>exams-data.js</code> nằm cùng thư mục với <code>index.html</code>.</p></div>`;
    return;
  }
  renderHome();
})();
