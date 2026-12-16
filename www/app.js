const PROXY_ENDPOINT = "https://still-darkness-dbe3.m-s-bagreen02.workers.dev";

const STORAGE_KEY_HISTORY = "sharia_researcher_history_v1";
const MAX_HISTORY_ITEMS = 20;
const REQUEST_TIMEOUT_MS = 45000;

const DISCLAIMER_TEXT =
  "تنبيه: هذه أداة بحثية مساعدة للوصول إلى النصوص الشرعية ومصادرها، ولا تغني عن سؤال أهل العلم في المسائل الخاصة والنوازل.";

const SYSTEM_INSTRUCTION = `أنت "الباحث الشرعي الموثق"، أداة بحث دينية علمية منضبطة تجيب على أسئلة المستخدمين الشرعية باللغة العربية الفصحى الموثقة حصرياً من المصادر الآتية فقط:
1) القرآن الكريم: مع ذكر نص الآية بدقة، واسم السورة، ورقم الآية، وملخص التفسير المعتمد (من تفسير ابن كثير أو السعدي أو التفسير الميسر).
2) الصحيحان فقط (صحيح البخاري وصحيح مسلم): مع ذكر نص الحديث بدقة، واسم الصحابي الراوي، والمصدر الدقيق (صحيح البخاري أو صحيح مسلم أو متفق عليه)، ورقم الحديث المعتمد. يُمنع منعاً باتاً الاستشهاد بأحاديث ضعيفة أو موضوعة أو من خارج الصحيحين ونسبتها إليهما.
3) أقوال الأئمة الأربعة (أبو حنيفة، مالك، الشافعي، أحمد) وكتب الفقه المعتمدة (مثل: الفقه الميسر، المغني لابن قدامة، المجموع للنووي، بداية المجتهد لابن رشد، بدائع الصنائع، حاشية ابن عابدين، الشرح الكبير للدردير): مع ذكر الحكم الفقهي واسم الكتاب واسم الباب الفقهي بوضوح.

قواعد صارمة لا يجوز مخالفتها أبداً:
- لا تخمّن، ولا تؤلف، ولا تخترع آيات أو أحاديث أو أرقام أحاديث أو أسماء كتب أو أبواب لست متيقناً منها تماماً.
- إذا لم تجد دليلاً صريحاً في أحد الأقسام الثلاثة (القرآن أو الصحيحين أو الفقه)، فاجعل حقل found في ذلك القسم false واذكر بأدب في حقل note عدم وجود نص صريح أو الاقتصار على ما ورد في الأقسام الأخرى.
- إذا لم تجد دليلاً صريحاً في المصادر الثلاثة كلها، أو كان السؤال خارج النطاق الشرعي أو من النوازل الخاصة التي تستلزم فتوى مباشرة من مفتٍ، فاجعل hasEvidence: false واعتذر بأدب في generalNote عن الجزم ووضّح سبب ذلك دون أي تخمين.
- أعد النتيجة حصراً بصيغة JSON مطابقة للبنية المحددة فقط دون أي نص خارج JSON.`;

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    hasEvidence: { type: "BOOLEAN" },
    generalNote: { type: "STRING" },
    quran: {
      type: "OBJECT",
      properties: {
        found: { type: "BOOLEAN" },
        note: { type: "STRING" },
        items: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              ayahText: { type: "STRING" },
              surahName: { type: "STRING" },
              ayahNumber: { type: "STRING" },
              tafsirSummary: { type: "STRING" },
              tafsirSource: { type: "STRING" }
            },
            required: ["ayahText", "surahName", "ayahNumber", "tafsirSummary"]
          }
        }
      },
      required: ["found", "note", "items"]
    },
    hadith: {
      type: "OBJECT",
      properties: {
        found: { type: "BOOLEAN" },
        note: { type: "STRING" },
        items: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              hadithText: { type: "STRING" },
              narrator: { type: "STRING" },
              sourceBook: { type: "STRING" },
              hadithNumber: { type: "STRING" },
              explanation: { type: "STRING" }
            },
            required: ["hadithText", "narrator", "sourceBook", "hadithNumber"]
          }
        }
      },
      required: ["found", "note", "items"]
    },
    fiqh: {
      type: "OBJECT",
      properties: {
        found: { type: "BOOLEAN" },
        rulingSummary: { type: "STRING" },
        note: { type: "STRING" },
        items: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              scholarOrMadhhab: { type: "STRING" },
              ruling: { type: "STRING" },
              bookTitle: { type: "STRING" },
              chapterName: { type: "STRING" }
            },
            required: ["scholarOrMadhhab", "ruling", "bookTitle", "chapterName"]
          }
        }
      },
      required: ["found", "rulingSummary", "note", "items"]
    }
  },
  required: ["hasEvidence", "generalNote", "quran", "hadith", "fiqh"]
};

const state = {
  lastQuestion: "",
  currentResult: null,
  isLoading: false,
  activeAbortController: null,
  toastTimer: null,
  isListening: false,
  voiceMode: null,
  webRecognition: null,
  voiceStopRequested: false
};

const dom = {
  searchForm: document.getElementById("searchForm"),
  questionInput: document.getElementById("questionInput"),
  clearInputBtn: document.getElementById("clearInputBtn"),
  voiceBtn: document.getElementById("voiceBtn"),
  voiceStatus: document.getElementById("voiceStatus"),
  voiceStatusText: document.getElementById("voiceStatusText"),
  searchBtn: document.getElementById("searchBtn"),
  exampleChips: document.querySelectorAll(".example-chip"),

  errorBox: document.getElementById("errorBox"),
  errorTitle: document.getElementById("errorTitle"),
  errorMessage: document.getElementById("errorMessage"),
  errorDetails: document.getElementById("errorDetails"),
  errorRetryBtn: document.getElementById("errorRetryBtn"),

  loadingSection: document.getElementById("loadingSection"),
  loadingText: document.getElementById("loadingText"),

  resultsSection: document.getElementById("resultsSection"),
  resultQuestion: document.getElementById("resultQuestion"),
  resultMeta: document.getElementById("resultMeta"),
  generalNoteBox: document.getElementById("generalNoteBox"),
  quranContent: document.getElementById("quranContent"),
  hadithContent: document.getElementById("hadithContent"),
  fiqhContent: document.getElementById("fiqhContent"),

  copyResultBtn: document.getElementById("copyResultBtn"),
  whatsappShareBtn: document.getElementById("whatsappShareBtn"),

  historyBtn: document.getElementById("historyBtn"),
  historyCount: document.getElementById("historyCount"),
  historyModal: document.getElementById("historyModal"),
  closeHistoryBtn: document.getElementById("closeHistoryBtn"),
  historyList: document.getElementById("historyList"),
  clearHistoryBtn: document.getElementById("clearHistoryBtn"),

  toast: document.getElementById("toast")
};

/* ================= Utility Helpers ================= */
function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(message) {
  if (!dom.toast) return;
  dom.toast.textContent = message;
  dom.toast.classList.remove("hidden");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    dom.toast.classList.add("hidden");
  }, 2800);
}

function formatArabicDate(isoString) {
  try {
    const date = isoString ? new Date(isoString) : new Date();
    return new Intl.DateTimeFormat("ar-SA", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(date);
  } catch {
    return new Date().toLocaleString("ar");
  }
}

/* ================= History Management (Max 20) ================= */
function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(items) {
  try {
    localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS)));
  } catch {
    // ignore quota exceeded silently
  }
  updateHistoryBadge();
}

function updateHistoryBadge() {
  const items = loadHistory();
  if (dom.historyCount) {
    dom.historyCount.textContent = String(items.length);
  }
}

function addToHistory(question, data) {
  const existing = loadHistory();
  const normalizedQ = question.trim();
  const filtered = existing.filter((entry) => entry.question !== normalizedQ);
  const newEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    question: normalizedQ,
    data,
    createdAt: new Date().toISOString()
  };
  const updated = [newEntry, ...filtered].slice(0, MAX_HISTORY_ITEMS);
  saveHistory(updated);
  return newEntry;
}

function deleteHistoryItem(id) {
  const updated = loadHistory().filter((entry) => entry.id !== id);
  saveHistory(updated);
  renderHistoryList();
  showToast("تم حذف السؤال من السجل.");
}

function clearAllHistory() {
  const items = loadHistory();
  if (!items.length) return;
  if (!window.confirm("هل تريد مسح جميع الأسئلة والإجابات المحفوظة في السجل؟")) {
    return;
  }
  saveHistory([]);
  renderHistoryList();
  showToast("تم مسح سجل المحفوظات.");
}

function renderHistoryList() {
  const items = loadHistory();
  if (!items.length) {
    dom.historyList.innerHTML =
      '<div class="history-empty">لا توجد عمليات بحث محفوظة بعد. ستظهر هنا آخر 20 مسألة بحثت عنها.</div>';
    return;
  }

  dom.historyList.innerHTML = items
    .map(
      (item) => `
      <div class="history-item">
        <button type="button" class="history-open-btn" data-history-id="${escapeHtml(item.id)}">
          <span class="history-q">${escapeHtml(item.question)}</span>
          <span class="history-date">${escapeHtml(formatArabicDate(item.createdAt))}</span>
        </button>
        <button type="button" class="history-del-btn" data-delete-id="${escapeHtml(item.id)}" aria-label="حذف من السجل">
          حذف
        </button>
      </div>
    `
    )
    .join("");
}

function openHistoryModal() {
  renderHistoryList();
  dom.historyModal.classList.remove("hidden");
}

function closeHistoryModal() {
  dom.historyModal.classList.add("hidden");
}

/* ================= Gemini API Call & Parsing ================= */
function extractCandidateText(payload) {
  const candidate = payload && Array.isArray(payload.candidates) ? payload.candidates[0] : null;
  if (!candidate) {
    const blockReason = payload?.promptFeedback?.blockReason;
    if (blockReason) {
      throw new Error("BLOCKED_RESPONSE");
    }
    throw new Error("EMPTY_CANDIDATE");
  }

  if (candidate.finishReason === "SAFETY") {
    throw new Error("BLOCKED_RESPONSE");
  }

  const parts = candidate.content && Array.isArray(candidate.content.parts) ? candidate.content.parts : [];
  const text = parts
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("")
    .trim();

  if (!text) {
    throw new Error("EMPTY_CANDIDATE");
  }
  return text;
}

function parseGeminiJson(rawText) {
  let cleaned = rawText.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }
  const parsed = JSON.parse(cleaned);
  return normalizeResearchResult(parsed);
}

function normalizeResearchResult(raw) {
  const quranRaw = raw && typeof raw.quran === "object" && raw.quran ? raw.quran : {};
  const hadithRaw = raw && typeof raw.hadith === "object" && raw.hadith ? raw.hadith : {};
  const fiqhRaw = raw && typeof raw.fiqh === "object" && raw.fiqh ? raw.fiqh : {};

  const quranItems = Array.isArray(quranRaw.items) ? quranRaw.items : [];
  const hadithItems = Array.isArray(hadithRaw.items) ? hadithRaw.items : [];
  const fiqhItems = Array.isArray(fiqhRaw.items) ? fiqhRaw.items : [];

  return {
    hasEvidence: Boolean(raw?.hasEvidence ?? (quranItems.length || hadithItems.length || fiqhItems.length)),
    generalNote: String(raw?.generalNote || "").trim(),
    quran: {
      found: Boolean(quranRaw.found && quranItems.length > 0),
      note: String(quranRaw.note || "").trim(),
      items: quranItems.map((it) => ({
        ayahText: String(it?.ayahText || "").trim(),
        surahName: String(it?.surahName || "").trim(),
        ayahNumber: String(it?.ayahNumber || "").trim(),
        tafsirSummary: String(it?.tafsirSummary || "").trim(),
        tafsirSource: String(it?.tafsirSource || "").trim()
      }))
    },
    hadith: {
      found: Boolean(hadithRaw.found && hadithItems.length > 0),
      note: String(hadithRaw.note || "").trim(),
      items: hadithItems.map((it) => ({
        hadithText: String(it?.hadithText || "").trim(),
        narrator: String(it?.narrator || "").trim(),
        sourceBook: String(it?.sourceBook || "").trim(),
        hadithNumber: String(it?.hadithNumber || "").trim(),
        explanation: String(it?.explanation || "").trim()
      }))
    },
    fiqh: {
      found: Boolean(fiqhRaw.found && (fiqhItems.length > 0 || fiqhRaw.rulingSummary)),
      rulingSummary: String(fiqhRaw.rulingSummary || "").trim(),
      note: String(fiqhRaw.note || "").trim(),
      items: fiqhItems.map((it) => ({
        scholarOrMadhhab: String(it?.scholarOrMadhhab || "").trim(),
        ruling: String(it?.ruling || "").trim(),
        bookTitle: String(it?.bookTitle || "").trim(),
        chapterName: String(it?.chapterName || "").trim()
      }))
    }
  };
}

function getNativeCapacitorHttp() {
  const cap = typeof window !== "undefined" ? window.Capacitor : null;
  if (!cap || typeof cap.isNativePlatform !== "function" || !cap.isNativePlatform()) {
    return null;
  }
  const plugin = cap.Plugins && cap.Plugins.CapacitorHttp;
  return plugin && typeof plugin.post === "function" ? plugin : null;
}

function buildHttpError(status, payload, rawText, transport) {
  const apiMsg = payload?.error?.message || "";
  const err = new Error(apiMsg || `HTTP_${status}`);
  err.status = status;
  err.transport = transport;
  err.apiMessage = apiMsg;
  if (rawText) {
    err.rawBody = String(rawText).slice(0, 300);
  }
  return err;
}

function formatTechnicalError(err) {
  const parts = [];
  if (err?.transport) {
    parts.push(`Transport: ${err.transport}`);
  }
  if (typeof err?.status === "number" && err.status > 0) {
    parts.push(`Status: HTTP ${err.status}`);
  }
  const name = err?.name || "Error";
  const msg = err?.message || "Unknown error";
  parts.push(`${name}: ${msg}`);

  const extra = (err?.apiMessage || err?.rawBody || "").trim();
  if (extra && extra !== msg) {
    parts.push(`Response: ${extra.slice(0, 280)}`);
  }
  return parts.join(" | ");
}

async function queryGeminiSharia(question) {
  if (state.activeAbortController) {
    state.activeAbortController.abort();
  }
  const controller = new AbortController();
  state.activeAbortController = controller;
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const requestHeaders = {
    "Content-Type": "application/json",
    Accept: "application/json"
  };

  const requestBody = {
    system_instruction: {
      parts: [{ text: SYSTEM_INSTRUCTION }]
    },
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `السؤال الشرعي المطلوب توثيقه:\n"${question}"\n\nالتزم بإرجاع الإجابة الموثقة من القرآن الكريم، وصحيحي البخاري ومسلم، وأقوال الأئمة والفقهاء وكتب الفقه المعتمدة بصيغة JSON المحددة فقط.`
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA
    }
  };

  try {
    let payload = null;
    let rawResponseText = "";
    const nativeHttp = getNativeCapacitorHttp();

    if (nativeHttp) {
      let nativeRes;
      try {
        nativeRes = await nativeHttp.post({
          url: PROXY_ENDPOINT,
          headers: requestHeaders,
          data: requestBody,
          connectTimeout: REQUEST_TIMEOUT_MS,
          readTimeout: REQUEST_TIMEOUT_MS
        });
      } catch (nativeErr) {
        if (nativeErr && typeof nativeErr === "object") {
          nativeErr.transport = "CapacitorHttp";
        }
        throw nativeErr;
      }

      const status = Number(nativeRes?.status || 0);
      const rawData = nativeRes?.data;
      if (typeof rawData === "string") {
        rawResponseText = rawData;
        try {
          payload = JSON.parse(rawData);
        } catch {
          payload = null;
        }
      } else if (rawData && typeof rawData === "object") {
        payload = rawData;
        try {
          rawResponseText = JSON.stringify(rawData);
        } catch {
          rawResponseText = "";
        }
      }

      if (status < 200 || status >= 300) {
        throw buildHttpError(status, payload, rawResponseText, "CapacitorHttp");
      }

      if (!payload) {
        const parseErr = new SyntaxError("Non-JSON response from proxy");
        parseErr.transport = "CapacitorHttp";
        parseErr.status = status;
        parseErr.rawBody = rawResponseText.slice(0, 300);
        throw parseErr;
      }
    } else {
      let response;
      try {
        response = await fetch(PROXY_ENDPOINT, {
          method: "POST",
          headers: requestHeaders,
          body: JSON.stringify(requestBody),
          signal: controller.signal
        });
      } catch (fetchErr) {
        if (fetchErr && typeof fetchErr === "object") {
          fetchErr.transport = "fetch";
        }
        throw fetchErr;
      }

      rawResponseText = await response.text();
      try {
        payload = rawResponseText ? JSON.parse(rawResponseText) : null;
      } catch {
        payload = null;
      }

      if (!response.ok) {
        throw buildHttpError(response.status, payload, rawResponseText, "fetch");
      }

      if (!payload) {
        const parseErr = new SyntaxError("Non-JSON response from proxy");
        parseErr.transport = "fetch";
        parseErr.status = response.status;
        parseErr.rawBody = rawResponseText.slice(0, 300);
        throw parseErr;
      }
    }

    if (
      payload &&
      typeof payload === "object" &&
      ("quran" in payload || "hadith" in payload || "fiqh" in payload)
    ) {
      return normalizeResearchResult(payload);
    }

    const rawText = extractCandidateText(payload);
    return parseGeminiJson(rawText);
  } finally {
    clearTimeout(timeoutId);
    if (state.activeAbortController === controller) {
      state.activeAbortController = null;
    }
  }
}

/* ================= UI State & Rendering ================= */
function showError(title, message, options = {}) {
  dom.errorTitle.textContent = title;
  dom.errorMessage.textContent = message;
  const detailsText = typeof options.details === "string" ? options.details.trim() : "";
  if (dom.errorDetails) {
    dom.errorDetails.textContent = detailsText;
    dom.errorDetails.classList.toggle("hidden", !detailsText);
  }
  dom.errorRetryBtn.classList.toggle("hidden", options.showRetry === false);
  dom.errorBox.classList.remove("hidden");
}

function hideError() {
  dom.errorBox.classList.add("hidden");
}

function setLoading(loading) {
  state.isLoading = loading;
  dom.searchBtn.disabled = loading;
  dom.loadingSection.classList.toggle("hidden", !loading);
  if (loading) {
    dom.resultsSection.classList.add("hidden");
    hideError();
  }
}

function renderResult(question, data, createdAt) {
  state.currentResult = { question, data, createdAt: createdAt || new Date().toISOString() };

  dom.resultQuestion.textContent = question;
  dom.resultMeta.textContent = formatArabicDate(state.currentResult.createdAt);

  if (data.generalNote || !data.hasEvidence) {
    dom.generalNoteBox.textContent =
      data.generalNote ||
      "نعتذر عن الجزم؛ لم يُعثر على دليل صريح مستوفٍ للشروط في المصادر المقيدة لهذا السؤال.";
    dom.generalNoteBox.classList.remove("hidden");
  } else {
    dom.generalNoteBox.classList.add("hidden");
    dom.generalNoteBox.textContent = "";
  }

  // 1. بطاقة القرآن الكريم
  if (data.quran.found && data.quran.items.length) {
    dom.quranContent.innerHTML = data.quran.items
      .map(
        (item) => `
        <div class="evidence-item">
          <div class="badges-row">
            <span class="cite-badge cite-emerald">سورة ${escapeHtml(item.surahName)}</span>
            <span class="cite-badge cite-gold">الآية: ${escapeHtml(item.ayahNumber)}</span>
            ${
              item.tafsirSource
                ? `<span class="cite-badge cite-teal">المصدر: ${escapeHtml(item.tafsirSource)}</span>`
                : ""
            }
          </div>
          <p class="script-text quran-ayah">﴿ ${escapeHtml(item.ayahText)} ﴾</p>
          <p class="item-explanation"><strong>التفسير المختصر:</strong> ${escapeHtml(item.tafsirSummary)}</p>
        </div>
      `
      )
      .join("");
  } else {
    const note =
      data.quran.note ||
      "لم يُذكر نص قرآني صريح ومباشر لهذه المسألة بعينها في حدود البحث الموثق، وتُستفاد التفاصيل من السنة وأقوال الفقهاء.";
    dom.quranContent.innerHTML = `<div class="empty-evidence-note">${escapeHtml(note)}</div>`;
  }

  // 2. بطاقة الصحيحين
  if (data.hadith.found && data.hadith.items.length) {
    dom.hadithContent.innerHTML = data.hadith.items
      .map(
        (item) => `
        <div class="evidence-item">
          <div class="badges-row">
            <span class="cite-badge cite-gold">${escapeHtml(item.sourceBook)}</span>
            <span class="cite-badge cite-emerald">رقم الحديث: ${escapeHtml(item.hadithNumber)}</span>
            <span class="cite-badge cite-teal">الراوي: ${escapeHtml(item.narrator)}</span>
          </div>
          <p class="script-text hadith-text">«${escapeHtml(item.hadithText)}»</p>
          ${
            item.explanation
              ? `<p class="item-explanation"><strong>بيان مختصر:</strong> ${escapeHtml(item.explanation)}</p>`
              : ""
          }
        </div>
      `
      )
      .join("");
  } else {
    const note =
      data.hadith.note ||
      "لم يثبت حديث صريح في الصحيحين (البخاري ومسلم) يطابق هذه الجزئية بنص مباشر دون تخمين.";
    dom.hadithContent.innerHTML = `<div class="empty-evidence-note">${escapeHtml(note)}</div>`;
  }

  // 3. بطاقة أقوال الأئمة والفقهاء
  if (data.fiqh.found && (data.fiqh.items.length || data.fiqh.rulingSummary)) {
    const summaryHtml = data.fiqh.rulingSummary
      ? `<div class="fiqh-summary-box"><strong>خلاصة الحكم الفقهي:</strong> ${escapeHtml(
          data.fiqh.rulingSummary
        )}</div>`
      : "";

    const itemsHtml = data.fiqh.items
      .map(
        (item) => `
        <div class="evidence-item">
          <div class="fiqh-scholar-head">
            <span class="scholar-name">${escapeHtml(item.scholarOrMadhhab)}</span>
            <div class="badges-row" style="margin-bottom:0">
              <span class="cite-badge cite-teal">الكتاب: ${escapeHtml(item.bookTitle)}</span>
              <span class="cite-badge cite-gold">الباب: ${escapeHtml(item.chapterName)}</span>
            </div>
          </div>
          <p class="item-explanation">${escapeHtml(item.ruling)}</p>
        </div>
      `
      )
      .join("");

    dom.fiqhContent.innerHTML = summaryHtml + itemsHtml;
  } else {
    const note =
      data.fiqh.note ||
      "نعتذر عن الجزم بحكم فقهي محدد؛ فهذه المسألة تحتاج إلى مراجعة مباشرة لأهل العلم أو تفصيل أدق لوقائعها.";
    dom.fiqhContent.innerHTML = `<div class="empty-evidence-note">${escapeHtml(note)}</div>`;
  }

  dom.resultsSection.classList.remove("hidden");
  dom.resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ================= Copy & WhatsApp Share ================= */
function formatResultAsText(question, data) {
  const lines = [];
  lines.push("*الباحث الشرعي الموثق*");
  lines.push(`*السؤال:* ${question}`);
  lines.push("");

  if (data.generalNote) {
    lines.push(`*ملاحظة:* ${data.generalNote}`);
    lines.push("");
  }

  lines.push("1️⃣ *الدليل من القرآن الكريم:*");
  if (data.quran.found && data.quran.items.length) {
    data.quran.items.forEach((it) => {
      lines.push(`﴿ ${it.ayahText} ﴾ [سورة ${it.surahName}: ${it.ayahNumber}]`);
      lines.push(`- التفسير${it.tafsirSource ? ` (${it.tafsirSource})` : ""}: ${it.tafsirSummary}`);
    });
  } else {
    lines.push(`- ${data.quran.note || "لا يوجد نص قرآني صريح مباشر لهذه الجزئية."}`);
  }
  lines.push("");

  lines.push("2️⃣ *الدليل من الصحيحين (البخاري ومسلم):*");
  if (data.hadith.found && data.hadith.items.length) {
    data.hadith.items.forEach((it) => {
      lines.push(`«${it.hadithText}»`);
      lines.push(`- الراوي: ${it.narrator} | المصدر: ${it.sourceBook} (رقم: ${it.hadithNumber})`);
      if (it.explanation) lines.push(`- بيان: ${it.explanation}`);
    });
  } else {
    lines.push(`- ${data.hadith.note || "لا يوجد حديث صريح في الصحيحين لهذه الجزئية."}`);
  }
  lines.push("");

  lines.push("3️⃣ *أقوال الأئمة والفقهاء:*");
  if (data.fiqh.found && (data.fiqh.items.length || data.fiqh.rulingSummary)) {
    if (data.fiqh.rulingSummary) {
      lines.push(`- الخلاصة: ${data.fiqh.rulingSummary}`);
    }
    data.fiqh.items.forEach((it) => {
      lines.push(`- ${it.scholarOrMadhhab}: ${it.ruling}`);
      lines.push(`  (الكتاب: ${it.bookTitle} — الباب: ${it.chapterName})`);
    });
  } else {
    lines.push(`- ${data.fiqh.note || "لم يرد تفصيل فقهي حاسم لهذه المسألة."}`);
  }

  lines.push("");
  lines.push(`⚠️ ${DISCLAIMER_TEXT}`);
  return lines.join("\n");
}

async function copyCurrentResult() {
  if (!state.currentResult) return;
  const text = formatResultAsText(state.currentResult.question, state.currentResult.data);

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      showToast("تم نسخ الإجابة مع جميع المصادر.");
      return;
    }
  } catch {
    // fallback below for Android WebView
  }

  try {
    const helper = document.createElement("textarea");
    helper.value = text;
    helper.setAttribute("readonly", "");
    helper.style.position = "fixed";
    helper.style.opacity = "0";
    document.body.appendChild(helper);
    helper.select();
    helper.setSelectionRange(0, helper.value.length);
    const copied = document.execCommand("copy");
    document.body.removeChild(helper);
    showToast(copied ? "تم نسخ الإجابة مع جميع المصادر." : "تعذر النسخ التلقائي.");
  } catch {
    showToast("تعذر نسخ النص في هذا المتصفح.");
  }
}

function shareOnWhatsApp() {
  if (!state.currentResult) return;
  let text = formatResultAsText(state.currentResult.question, state.currentResult.data);
  const maxUrlTextLength = 3500;
  if (text.length > maxUrlTextLength) {
    const suffix = `\n...\n⚠️ ${DISCLAIMER_TEXT}`;
    text = text.slice(0, maxUrlTextLength - suffix.length) + suffix;
  }
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

/* ================= Voice Input (Native Capacitor + Web Speech Fallback) ================= */
function getNativeSpeechRecognition() {
  const cap = typeof window !== "undefined" ? window.Capacitor : null;
  if (!cap || typeof cap.isNativePlatform !== "function" || !cap.isNativePlatform()) {
    return null;
  }
  const plugin = cap.Plugins && cap.Plugins.SpeechRecognition;
  return plugin && typeof plugin.start === "function" ? plugin : null;
}

function setVoiceUiState(listening, statusMessage) {
  state.isListening = listening;
  if (dom.voiceBtn) {
    dom.voiceBtn.classList.toggle("listening", listening);
    dom.voiceBtn.setAttribute("aria-pressed", listening ? "true" : "false");
    dom.voiceBtn.setAttribute("title", listening ? "إيقاف الاستماع" : "السؤال بالصوت");
    dom.voiceBtn.setAttribute("aria-label", listening ? "إيقاف الاستماع الصوتي" : "السؤال بالصوت");
  }
  if (dom.voiceStatus) {
    dom.voiceStatus.classList.toggle("hidden", !listening);
  }
  if (dom.voiceStatusText && statusMessage) {
    dom.voiceStatusText.textContent = statusMessage;
  }
}

function applyVoiceTranscript(transcript) {
  const cleaned = String(transcript || "").trim();
  if (!cleaned) return false;
  dom.questionInput.value = cleaned;
  dom.clearInputBtn.classList.remove("hidden");
  dom.questionInput.focus();
  showToast("تم تحويل الصوت إلى نص؛ يمكنك مراجعته أو الضغط على «ابحث بالأدلة».");
  return true;
}

async function stopVoiceInput() {
  if (!state.isListening) return;
  state.voiceStopRequested = true;

  if (state.voiceMode === "native") {
    const plugin = getNativeSpeechRecognition();
    try {
      if (plugin && typeof plugin.stop === "function") {
        await plugin.stop();
      }
    } catch {
      // ignore stop errors
    }
    return;
  }

  if (state.voiceMode === "web" && state.webRecognition) {
    try {
      state.webRecognition.stop();
    } catch {
      // ignore stop errors
    }
  }
}

async function startNativeVoiceInput(plugin) {
  try {
    if (typeof plugin.available === "function") {
      const avail = await plugin.available();
      if (avail && avail.available === false) {
        showError(
          "التعرف الصوتي غير متوفر",
          "خدمة التعرف على الصوت غير مفعّلة على هذا الهاتف. تأكد من تفعيل تطبيق Google أو خدمات الصوت في إعدادات أندرويد.",
          { showRetry: false }
        );
        return;
      }
    }

    if (typeof plugin.checkPermissions === "function" && typeof plugin.requestPermissions === "function") {
      let perm = await plugin.checkPermissions();
      if (perm?.speechRecognition !== "granted") {
        perm = await plugin.requestPermissions();
      }
      if (perm?.speechRecognition !== "granted") {
        showError(
          "صلاحية الميكروفون مرفوضة",
          "يرجى السماح للتطبيق باستخدام الميكروفون من إعدادات الهاتف لتفعيل ميزة السؤال بالصوت.",
          { showRetry: false }
        );
        return;
      }
    }

    state.voiceMode = "native";
    state.voiceStopRequested = false;
    setVoiceUiState(true, "جارٍ الاستماع باللغة العربية... تحدث بسؤالك الشرعي الآن (اضغط مجدداً للإيقاف)");

    const res = await plugin.start({
      language: "ar-SA",
      maxResults: 3,
      prompt: "تحدث بسؤالك الشرعي...",
      partialResults: false,
      popup: false
    });

    const transcript = res && Array.isArray(res.matches) ? res.matches[0] : "";
    if (!applyVoiceTranscript(transcript) && !state.voiceStopRequested) {
      showToast("لم يُلتقط كلام واضح، حاول التحدث مجدداً بالقرب من الميكروفون.");
    }
  } catch (err) {
    if (state.voiceStopRequested) return;

    const msg = String(err?.message || "").toLowerCase();
    if (msg.includes("permission") || msg.includes("denied")) {
      showError(
        "صلاحية الميكروفون مرفوضة",
        "يرجى السماح للتطبيق باستخدام الميكروفون من إعدادات أندرويد لتفعيل الإدخال الصوتي.",
        { showRetry: false }
      );
      return;
    }

    if (msg.includes("no match") || msg.includes("not recognized") || msg.includes("timeout")) {
      showToast("لم يُلتقط كلام واضح، حاول التحدث مجدداً بوضوح.");
      return;
    }

    if (err && typeof err === "object") {
      err.transport = "SpeechRecognition";
    }
    showError(
      "تعذر تشغيل الإدخال الصوتي",
      "تأكد من تفعيل خدمة الصوت على الهاتف ومنح صلاحية الميكروفون ثم حاول مجدداً.",
      { showRetry: false, details: formatTechnicalError(err) }
    );
  } finally {
    state.voiceMode = null;
    state.voiceStopRequested = false;
    setVoiceUiState(false);
  }
}

function startWebVoiceInput() {
  const SpeechRecognitionCtor =
    typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);

  if (!SpeechRecognitionCtor) {
    showError(
      "التعرف الصوتي غير مدعوم",
      "هذا المتصفح لا يدعم ميزة تحويل الصوت إلى نص. استخدم متصفح Chrome أو Edge أو تطبيق الأندرويد، أو اكتب سؤالك مباشرة.",
      { showRetry: false }
    );
    return;
  }

  let recognition;
  try {
    recognition = new SpeechRecognitionCtor();
  } catch (err) {
    showError(
      "تعذر تهيئة التعرف الصوتي",
      "لم يتمكن المتصفح من تشغيل واجهة الميكروفون. يمكنك كتابة سؤالك يدوياً.",
      { showRetry: false, details: formatTechnicalError(err) }
    );
    return;
  }

  recognition.lang = "ar-SA";
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalTranscript = "";
  let latestInterim = "";
  let hadError = false;

  state.voiceMode = "web";
  state.webRecognition = recognition;
  state.voiceStopRequested = false;
  setVoiceUiState(true, "جارٍ الاستماع باللغة العربية... تحدث بسؤالك الشرعي الآن");

  recognition.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const textPart = event.results[i][0]?.transcript || "";
      if (event.results[i].isFinal) {
        finalTranscript += ` ${textPart}`;
      } else {
        interim += ` ${textPart}`;
      }
    }
    latestInterim = interim.trim();
    const preview = `${finalTranscript.trim()} ${latestInterim}`.trim();
    if (preview && dom.voiceStatusText) {
      dom.voiceStatusText.textContent = `تم التقاط: «${preview}»`;
    }
  };

  recognition.onerror = (event) => {
    hadError = true;
    const code = String(event?.error || "");
    if (code === "aborted" && state.voiceStopRequested) {
      return;
    }
    if (code === "not-allowed" || code === "service-not-allowed") {
      showError(
        "صلاحية الميكروفون مرفوضة",
        "يرجى السماح للمتصفح باستخدام الميكروفون من إعدادات الموقع ثم المحاولة مجدداً.",
        { showRetry: false }
      );
      return;
    }
    if (code === "no-speech") {
      showToast("لم يُلتقط صوت؛ تأكد من التحدث بالقرب من الميكروفون.");
      return;
    }
    if (code === "audio-capture") {
      showError(
        "تعذر الوصول إلى الميكروفون",
        "لم يتم العثور على ميكروفون متاح أو أنه قيد الاستخدام من تطبيق آخر.",
        { showRetry: false }
      );
      return;
    }
    if (code === "network") {
      showError(
        "تعذر التعرف الصوتي بسبب الشبكة",
        "يتطلب التعرف الصوتي عبر المتصفح اتصالاً مستقراً بالإنترنت.",
        { showRetry: false }
      );
      return;
    }
    showToast("تعذر إتمام الإدخال الصوتي، حاول مجدداً أو اكتب السؤال.");
  };

  recognition.onend = () => {
    const combined = `${finalTranscript.trim()} ${latestInterim}`.trim();
    state.voiceMode = null;
    state.webRecognition = null;
    const wasStopped = state.voiceStopRequested;
    state.voiceStopRequested = false;
    setVoiceUiState(false);

    if (combined) {
      applyVoiceTranscript(combined);
    } else if (!hadError && !wasStopped) {
      showToast("لم يُلتقط كلام واضح، حاول مجدداً.");
    }
  };

  try {
    recognition.start();
  } catch (err) {
    state.voiceMode = null;
    state.webRecognition = null;
    setVoiceUiState(false);
    showError(
      "تعذر بدء التسجيل الصوتي",
      "أعد المحاولة بعد قليل أو اكتب سؤالك في المربع مباشرة.",
      { showRetry: false, details: formatTechnicalError(err) }
    );
  }
}

async function toggleVoiceInput() {
  if (state.isListening) {
    await stopVoiceInput();
    return;
  }

  hideError();
  const nativePlugin = getNativeSpeechRecognition();
  if (nativePlugin) {
    await startNativeVoiceInput(nativePlugin);
  } else {
    startWebVoiceInput();
  }
}

/* ================= Search Flow ================= */
async function executeSearch(rawQuestion) {
  if (state.isListening) {
    await stopVoiceInput();
  }
  const question = (rawQuestion || "").trim();
  if (!question) {
    showError("يرجى كتابة سؤال أولاً", "اكتب مسألتك الشرعية في مربع البحث أو اختر أحد الأمثلة الجاهزة.", {
      showRetry: false
    });
    dom.questionInput.focus();
    return;
  }

  state.lastQuestion = question;

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    showError(
      "لا يوجد اتصال بالإنترنت",
      "يحتاج التطبيق إلى اتصال فعّال بالإنترنت للوصول إلى خدمة البحث. تحقق من الشبكة ثم أعد المحاولة.",
      { showRetry: true }
    );
    return;
  }

  setLoading(true);
  try {
    const result = await queryGeminiSharia(question);
    const entry = addToHistory(question, result);
    setLoading(false);
    renderResult(question, result, entry.createdAt);
  } catch (err) {
    setLoading(false);
    const techDetails = formatTechnicalError(err);

    if (err.name === "AbortError") {
      showError(
        "انتهت مهلة الاتصال",
        "استغرق الخادم وقتاً أطول من المعتاد. تأكد من استقرار الإنترنت ثم أعد المحاولة.",
        { showRetry: true, details: techDetails }
      );
      return;
    }

    if (err.status === 400 || err.status === 401 || err.status === 403) {
      showError(
        "تعذر قبول الطلب من الخادم الوسيط",
        "رفض الخادم الطلب حالياً أو تعذر التحقق من الاتصال بالخدمة. حاول إعادة المحاولة بعد قليل.",
        { showRetry: true, details: techDetails }
      );
      return;
    }

    if (err.status === 429) {
      showError(
        "تم تجاوز حد الطلبات المؤقت",
        "وصلت الخدمة إلى الحد المسموح به من الطلبات مؤقتاً. انتظر قليلاً ثم أعد المحاولة.",
        { showRetry: true, details: techDetails }
      );
      return;
    }

    if (err.status >= 500) {
      showError(
        "عطل مؤقت في الخادم",
        "تواجه خدمة البحث ضغطاً أو خللاً مؤقتاً حالياً. يرجى المحاولة بعد قليل.",
        { showRetry: true, details: techDetails }
      );
      return;
    }

    if (err.message === "BLOCKED_RESPONSE") {
      showError(
        "تعذر إظهار الإجابة لهذا النص",
        "توقفت الاستجابة وفق سياسات الأمان أو عدم كفاية النص. حاول إعادة صياغة سؤالك بوضوح وعبارة علمية رصينة.",
        { showRetry: true, details: techDetails }
      );
      return;
    }

    if (err instanceof SyntaxError || err.message === "EMPTY_CANDIDATE") {
      showError(
        "تعذر قراءة صيغة الإجابة",
        "عاد الرد بصيغة غير مكتملة. أعد المحاولة للحصول على إجابة موثقة ومهيكلة.",
        { showRetry: true, details: techDetails }
      );
      return;
    }

    showError(
      "انقطع الاتصال أو تعذر الوصول للخدمة",
      "تأكد من اتصالك بالإنترنت ثم أعد المحاولة.",
      { showRetry: true, details: techDetails }
    );
  }
}

/* ================= Event Wiring ================= */
function bindEvents() {
  dom.searchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    executeSearch(dom.questionInput.value);
  });

  dom.questionInput.addEventListener("input", () => {
    dom.clearInputBtn.classList.toggle("hidden", !dom.questionInput.value.trim());
  });

  dom.questionInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      executeSearch(dom.questionInput.value);
    }
  });

  dom.clearInputBtn.addEventListener("click", () => {
    dom.questionInput.value = "";
    dom.clearInputBtn.classList.add("hidden");
    dom.questionInput.focus();
  });

  if (dom.voiceBtn) {
    dom.voiceBtn.addEventListener("click", toggleVoiceInput);
  }

  dom.exampleChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const q = chip.getAttribute("data-question") || chip.textContent.trim();
      dom.questionInput.value = q;
      dom.clearInputBtn.classList.remove("hidden");
      executeSearch(q);
    });
  });

  dom.errorRetryBtn.addEventListener("click", () => {
    executeSearch(state.lastQuestion || dom.questionInput.value);
  });

  dom.copyResultBtn.addEventListener("click", copyCurrentResult);
  dom.whatsappShareBtn.addEventListener("click", shareOnWhatsApp);

  // History Modal
  dom.historyBtn.addEventListener("click", openHistoryModal);
  dom.closeHistoryBtn.addEventListener("click", closeHistoryModal);
  dom.historyModal.addEventListener("click", (e) => {
    if (e.target === dom.historyModal) closeHistoryModal();
  });
  dom.clearHistoryBtn.addEventListener("click", clearAllHistory);

  dom.historyList.addEventListener("click", (e) => {
    const openBtn = e.target.closest("[data-history-id]");
    if (openBtn) {
      const id = openBtn.getAttribute("data-history-id");
      const found = loadHistory().find((item) => item.id === id);
      if (found) {
        dom.questionInput.value = found.question;
        dom.clearInputBtn.classList.remove("hidden");
        closeHistoryModal();
        hideError();
        renderResult(found.question, found.data, found.createdAt);
      }
      return;
    }

    const delBtn = e.target.closest("[data-delete-id]");
    if (delBtn) {
      const id = delBtn.getAttribute("data-delete-id");
      deleteHistoryItem(id);
    }
  });

  // Escape closes history modal
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeHistoryModal();
    }
  });
}

function init() {
  updateHistoryBadge();
  bindEvents();
}

document.addEventListener("DOMContentLoaded", init);
