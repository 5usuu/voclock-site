(() => {
  const DE = document.documentElement.lang === "de";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");

  /* ========================================================================
     1. Theme Persistence & Toggle
     ======================================================================== */
  const root = document.documentElement;
  root.classList.add("js");
  function syncVisibility() {
    root.classList.toggle("tab-hidden", document.hidden);
  }
  document.addEventListener("visibilitychange", syncVisibility);
  syncVisibility();
  const themeToggle = document.getElementById("theme-toggle");
  const metaTheme = document.getElementById("meta-theme-color");

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    if (metaTheme) {
      metaTheme.setAttribute("content", theme === "dark" ? "#0b1a2c" : "#efe6d2");
    }
    try {
      localStorage.setItem("voclock-theme", theme);
    } catch (e) {}
  }

  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const current = root.getAttribute("data-theme") === "light" ? "light" : "dark";
      applyTheme(current === "dark" ? "light" : "dark");
    });
  }

  /* ========================================================================
     2. Mobile Navigation Drawer
     ======================================================================== */
  const menuToggle = document.getElementById("menu-toggle");
  const mobileDrawer = document.getElementById("mobile-drawer");

  if (menuToggle && mobileDrawer) {
    mobileDrawer.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      mobileDrawer.hidden = true;
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.focus();
    });
    menuToggle.addEventListener("click", () => {
      const hidden = mobileDrawer.hasAttribute("hidden");
      if (hidden) {
        mobileDrawer.removeAttribute("hidden");
        menuToggle.setAttribute("aria-expanded", "true");
      } else {
        mobileDrawer.setAttribute("hidden", "");
        menuToggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  const noOfflineVoice = DE
    ? "Auf diesem Gerät gibt es keine Offline-Stimme für diese Sprache"
    : "No offline voice for this language on this device";
  let initialVoicesReady;
  let latestSpeechRequest = 0;

  async function speakText(text, lang, buttonEl) {
    const request = ++latestSpeechRequest;
    const synth = window.speechSynthesis;
    if (!synth) {
      buttonEl.title = noOfflineVoice;
      return;
    }

    let voices = synth.getVoices();
    if (!voices.length) {
      // Some browsers populate voices asynchronously. Share a single initial wait.
      initialVoicesReady ??= new Promise((resolve) => {
        const finish = () => {
          window.clearTimeout(timeout);
          synth.removeEventListener("voiceschanged", finish);
          resolve();
        };
        const timeout = window.setTimeout(finish, 1200);
        synth.addEventListener("voiceschanged", finish, { once: true });
      });
      await initialVoicesReady;
      voices = synth.getVoices();
    }
    if (request !== latestSpeechRequest) return;

    const languageTag = lang.toLowerCase();
    const language = languageTag.split("-")[0];
    const localVoices = voices.filter((voice) =>
      voice.localService === true && voice.lang.toLowerCase().split("-")[0] === language
    );
    const voice = localVoices.find((candidate) => candidate.lang.toLowerCase() === languageTag) || localVoices[0];
    synth.cancel();
    if (!voice) {
      buttonEl.title = noOfflineVoice;
      return;
    }
    if (buttonEl.title === noOfflineVoice) buttonEl.removeAttribute("title");

    buttonEl.classList.remove("speaking");
    void buttonEl.offsetWidth;
    buttonEl.classList.add("speaking");
    setTimeout(() => buttonEl.classList.remove("speaking"), 750);

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.92;
    synth.speak(utterance);
  }

  // Interactive lock screen.
  const heroPhone = document.getElementById("hero-phone");
  const lockForm = document.getElementById("lock-form");
  if (lockForm) {
    const demoWords = DE ? [
      { lang: "fr-FR", meta: "Ins Deutsche übersetzen · Personen", target: "le père", reading: "", answer: "Vater", accepted: ["vater"], summary: "le père = der Vater", hint: "„Vater“" },
      { lang: "es-ES", meta: "Ins Deutsche übersetzen · Natur", target: "la luna", reading: "", answer: "Mond", accepted: ["mond"], summary: "la luna = der Mond", hint: "„Mond“" },
      { lang: "ja-JP", meta: "Ins Deutsche übersetzen · Essen", target: "水", reading: "みず · mizu", answer: "Wasser", accepted: ["wasser"], summary: "水 (みず · mizu) = das Wasser", hint: "„Wasser“" },
      { lang: "en-US", meta: "Ins Deutsche übersetzen · Natur", target: "star", reading: "", answer: "Stern", accepted: ["stern"], summary: "star = der Stern", hint: "„Stern“" },
      { lang: "tr-TR", meta: "Ins Deutsche übersetzen · Natur", target: "güneş", reading: "", answer: "Sonne", accepted: ["sonne"], summary: "güneş = die Sonne", hint: "„Sonne“" }
    ] : [
      { code: "FR", lang: "fr-FR", meta: "Translate to English · People", target: "le père", reading: "", answer: "father", accepted: ["father", "the father"], summary: "le père = the father", hint: '"father"' },
      { code: "ES", lang: "es-ES", meta: "Translate to English · Nature", target: "la luna", reading: "", answer: "moon", accepted: ["moon", "the moon"], summary: "la luna = the moon", hint: '"moon"' },
      { code: "JA", lang: "ja-JP", meta: "Translate to English · Food", target: "水", reading: "みず · mizu", answer: "water", accepted: ["water"], summary: "水 (みず · mizu) = water", hint: '"water"' },
      { code: "DE", lang: "de-DE", meta: "Translate to English · Nature", target: "der Stern", reading: "", answer: "star", accepted: ["star", "the star"], summary: "der Stern = the star", hint: '"star"' },
      { code: "TR", lang: "tr-TR", meta: "Translate to English · Nature", target: "güneş", reading: "", answer: "sun", accepted: ["sun", "the sun"], summary: "güneş = sun", hint: '"sun"' }
    ];

    let wordIndex = 0;
    let hintLetters = 0;
    let solvedCount = 2;

    const lockClock = document.getElementById("lock-clock");
    const progressDots = document.getElementById("progress-dots");
    const progressLabel = document.getElementById("progress-label");
    const wordCard = document.getElementById("word-card");
    const wordMeta = document.getElementById("word-meta");
    const wordTarget = document.getElementById("word-target");
    const wordReading = document.getElementById("word-reading");
    const speakBtn = document.getElementById("speak-btn");
    const lockInput = document.getElementById("lock-input");
    const hintBtn = document.getElementById("hint-btn");
    const tryFeedback = document.getElementById("try-feedback");
    const tryNote = document.getElementById("try-note");
    const unlockedOverlay = document.getElementById("unlocked-overlay");
    const unlockedMeaning = document.getElementById("unlocked-meaning");
    const nextWordBtn = document.getElementById("next-word-btn");
    const langChips = document.querySelectorAll(".lang-chip");

    function updateClock() {
      if (!lockClock) return;
      const now = new Date();
      lockClock.textContent = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    }
    let clockTimer = 0;
    function syncClockTimer() {
      clearInterval(clockTimer);
      if (document.hidden) return;
      updateClock();
      clockTimer = setInterval(updateClock, 30000);
    }
    syncClockTimer();
    document.addEventListener("visibilitychange", syncClockTimer);

    function renderDots() {
      if (!progressDots || !progressLabel) return;
      const activeIdx = solvedCount % 5;
      progressDots.querySelectorAll(".dot").forEach((dot, i) => {
        dot.classList.toggle("done", i < activeIdx);
        dot.classList.toggle("active", i === activeIdx);
      });
      progressLabel.textContent = DE ? `Heute: Wort ${activeIdx + 1} von 5` : `Word ${activeIdx + 1} of 5 today`;
    }

    function loadWord(index) {
      wordIndex = (index + demoWords.length) % demoWords.length;
      hintLetters = 0;
      const w = demoWords[wordIndex];
      if (wordMeta) wordMeta.textContent = w.meta;
      if (wordTarget) wordTarget.textContent = w.target;
      if (wordReading) {
        wordReading.textContent = w.reading;
        wordReading.hidden = !w.reading;
      }
      if (lockInput) lockInput.value = "";
      if (tryFeedback) {
        tryFeedback.textContent = "";
        tryFeedback.classList.remove("wrong");
      }
      if (tryNote) {
        tryNote.innerHTML = DE
          ? `Tippe <strong>${w.hint}</strong> oder die PIN <code>1234</code> ein oder tippe auf „Brauchst du einen Hinweis?“.`
          : `Type <strong>${w.hint}</strong> or PIN <code>1234</code>, or tap "Need a hint?".`;
      }
      if (unlockedOverlay) {
        lockForm.inert = false;
        if (speakBtn) speakBtn.inert = false;
        unlockedOverlay.inert = true;
        unlockedOverlay.classList.remove("show");
        unlockedOverlay.setAttribute("aria-hidden", "true");
      }
      langChips.forEach((chip) => {
        const active = Number(chip.dataset.wordIndex) === wordIndex;
        chip.classList.toggle("active", active);
        chip.setAttribute("aria-pressed", String(active));
      });
      if (wordTarget) wordTarget.lang = w.lang;
      renderDots();
    }

    if (speakBtn) {
      speakBtn.addEventListener("click", () => speakText(demoWords[wordIndex].target, demoWords[wordIndex].lang, speakBtn));
    }

    if (hintBtn && lockInput) {
      hintBtn.addEventListener("click", () => {
        const w = demoWords[wordIndex];
        hintLetters = Math.min(w.answer.length, hintLetters + 1);
        lockInput.value = w.answer.slice(0, hintLetters);
        lockInput.focus();
        if (tryFeedback) {
          tryFeedback.classList.remove("wrong");
          tryFeedback.textContent = DE
            ? `Hinweis: ${hintLetters} von ${w.answer.length} Buchstaben`
            : `Hint: ${hintLetters} of ${w.answer.length} letters`;
        }
      });
    }

    function normalizeGermanAnswer(answer) {
      return answer.normalize("NFC").replace(/^(der|die|das|ein|eine)\s+/, "")
        .replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue").replaceAll("ß", "ss");
    }

    lockForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!lockInput) return;
      const raw = lockInput.value.trim().toLowerCase();
      const w = demoWords[wordIndex];
      const normalized = DE ? normalizeGermanAnswer(raw) : raw.replace(/^the\s+/, "");
      const isCorrect = DE
        ? w.accepted.some((answer) => normalizeGermanAnswer(answer) === normalized)
        : w.accepted.includes(raw) || w.accepted.includes(normalized);

      if (raw === "1234" || isCorrect) {
        solvedCount = (solvedCount + 1) % 5;
        renderDots();
        if (unlockedMeaning) {
          unlockedMeaning.textContent = raw === "1234" ? `${DE ? "Notfall-PIN" : "Emergency PIN"} · ${w.summary}` : w.summary;
        }
        if (unlockedOverlay) {
          lockForm.inert = true;
          if (speakBtn) speakBtn.inert = true;
          unlockedOverlay.inert = false;
          unlockedOverlay.classList.add("show");
          unlockedOverlay.setAttribute("aria-hidden", "false");
        }
        nextWordBtn?.focus({ preventScroll: true });
        if (isCorrect && heroPhone) {
          const phone = heroPhone.getBoundingClientRect();
          document.dispatchEvent(new CustomEvent("voclock:unlock", {
            detail: { x: phone.left + phone.width / 2, y: phone.top + phone.height / 2 }
          }));
        }
      } else {
        if (wordCard) {
          wordCard.classList.remove("shake");
          void wordCard.offsetWidth;
          wordCard.classList.add("shake");
        }
        if (tryFeedback) {
          tryFeedback.classList.add("wrong");
          tryFeedback.textContent = DE ? `Versuch es mit ${w.hint} oder der PIN 1234.` : `Try ${w.hint} or PIN 1234.`;
        }
        lockInput.focus();
      }
    });

    if (nextWordBtn) nextWordBtn.addEventListener("click", () => {
      loadWord(wordIndex + 1);
      lockInput?.focus({ preventScroll: true });
    });
    langChips.forEach((c) => c.addEventListener("click", () => loadWord(Number(c.dataset.wordIndex || 0))));
    loadWord(0);
  }

  /* ========================================================================
     5. FEATURES PAGE: 4-Tab Interactive Studio
     ======================================================================== */
  function initTabs(tabSelector, panelSelector, tabKey, panelKey) {
    const tabs = Array.from(document.querySelectorAll(tabSelector));
    const panels = Array.from(document.querySelectorAll(panelSelector));
    if (!tabs.length || !panels.length) return;

    function select(tab) {
      tabs.forEach((button) => {
        const active = button === tab;
        button.classList.toggle("active", active);
        button.setAttribute("aria-selected", String(active));
        button.tabIndex = active ? 0 : -1;
      });
      panels.forEach((panel) => {
        const active = panel.dataset[panelKey] === tab.dataset[tabKey];
        panel.classList.toggle("active", active);
        panel.hidden = !active;
      });
    }

    tabs.forEach((tab, index) => {
      const key = tab.dataset[tabKey];
      const panel = panels.find((item) => item.dataset[panelKey] === key);
      if (!panel) return;
      tab.id ||= tabKey + "-tab-" + key;
      panel.id ||= panelKey + "-panel-" + key;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", panel.id);
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
      panel.tabIndex = 0;
      tab.addEventListener("click", () => select(tab));
      tab.addEventListener("keydown", (event) => {
        const destinations = {
          ArrowRight: (index + 1) % tabs.length,
          ArrowLeft: (index + tabs.length - 1) % tabs.length,
          Home: 0,
          End: tabs.length - 1
        };
        if (!Object.hasOwn(destinations, event.key)) return;
        event.preventDefault();
        const target = tabs[destinations[event.key]];
        select(target);
        target.focus();
      });
    });
    select(tabs.find((tab) => tab.classList.contains("active")) || tabs[0]);
  }

  initTabs(".studio-tab", ".studio-panel", "studio", "panel");

  const reelToggle = document.getElementById("reel-toggle-btn");
  const reelStatus = document.getElementById("reel-status-text");
  if (reelToggle && reelStatus) {
    const defaultStatus = reelStatus.textContent;
    reelToggle.addEventListener("click", () => {
      const isOn = reelToggle.classList.toggle("on");
      reelToggle.setAttribute("aria-pressed", String(isOn));
      reelToggle.textContent = isOn ? (DE ? "An" : "On") : (DE ? "Aus" : "Off");
      reelStatus.textContent = isOn
        ? (DE ? "1 Wort nach 10 Videos (3–30)" : "1 word after 10 videos (3–30)")
        : defaultStatus;
    });
  }

  const dndToggle = document.getElementById("dnd-toggle-btn");
  if (dndToggle) {
    dndToggle.addEventListener("click", () => {
      const isOn = dndToggle.classList.toggle("on");
      dndToggle.setAttribute("aria-pressed", String(isOn));
      dndToggle.textContent = isOn ? (DE ? "An" : "On") : (DE ? "Aus" : "Off");
    });
  }

  const learnTabToast = document.getElementById("learn-tab-toast");
  const dailyStartBtn = document.getElementById("daily-start-btn");
  const appTabButtons = document.querySelectorAll(".app-tabbar .tab-item");
  const appTabMessages = {
    Learn: DE ? "Tages-Challenge, Wörter des Tages und Minikurse" : "Daily challenge, today’s words and mini courses",
    Discover: DE
      ? "Spiele, Tea und KI-Chat. Wikipedia-News ab 50 bekannten Wörtern: ein Artikel am Tag gratis, einer mit Video, mit Pro unbegrenzt."
      : "Games, Tea and AI chat. Wikipedia news from 50 known words: one article a day free, one more with a video, unlimited with Pro.",
    Home: DE ? "Serie, Rang und Fortschritt bei neuen Wörtern" : "Streak, rank and today’s new-word progress",
    Me: DE ? "Fortschritt, Erfolge, Outfits und Freunde" : "Progress, achievements, outfits and friends",
    Settings: DE ? "Nicht-stören-Modus, Notfall-PIN und Reel-Bremse" : "Do Not Disturb, emergency PIN and reel brake"
  };

  appTabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab || "Learn";
      appTabButtons.forEach((b) => b.classList.toggle("active", b === btn));
      if (learnTabToast) learnTabToast.textContent = appTabMessages[tab] || "";
    });
  });

  if (dailyStartBtn && learnTabToast) {
    dailyStartBtn.addEventListener("click", () => {
      learnTabToast.textContent = DE ? "Heute stehen 5 neue Wörter und 5 Wörter zum Wiederholen bereit!" : "5 new + 5 review words queued for today!";
    });
  }

  const fsrsPills = document.querySelectorAll(".fsrs-pill");
  const fsrsResult = document.getElementById("fsrs-result");
  fsrsPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      fsrsPills.forEach((button) => {
        const selected = button === pill;
        button.classList.toggle("active", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
      if (fsrsResult) {
        const hard = pill.dataset.rating === "hard";
        fsrsResult.textContent = DE
          ? (hard ? "Mit „Schwer“ kann der nächste Termin früher liegen" : "Mit „Leicht“ kann der nächste Termin später liegen")
          : (hard ? "Hard can bring the next review sooner" : "Easy can move the next review later");
      }
    });
  });

  const importTabs = document.querySelectorAll(".import-tab-btn");
  const importPreview = document.getElementById("import-preview-code");
  const importSamples = DE ? {
    csv: "adaptateur USB-C,USB-C-Adapter,Objects",
    apkg: "Aus Anki (.apkg) importiert: Wörter und Übersetzungen · Doppelte Einträge übersprungen · Neue Wörter folgen dem Wiederholungsplan von VocLock",
    paste: "gourde isotherme\tThermotrinkflasche\ncâble de recharge\tLadekabel"
  } : {
    csv: "adaptateur USB-C,USB-C adapter,Objects",
    apkg: "Imported from Anki (.apkg): words and translations · duplicates skipped · new words use VocLock’s review schedule",
    paste: "gourde isotherme\tinsulated water bottle\ncâble de recharge\tcharging cable"
  };

  importTabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      importTabs.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      if (importPreview) importPreview.textContent = importSamples[btn.dataset.import] || "";
    });
  });

  const toolsAudioBtn = document.getElementById("tools-audio-btn");
  if (toolsAudioBtn) {
    toolsAudioBtn.addEventListener("click", () => speakText("La bibliothèque", "fr-FR", toolsAudioBtn));
  }

  /* ========================================================================
     6. LANGUAGES PAGE: Filterable Split-Pane 11-Language Explorer
     ======================================================================== */
  const explorerGrid = document.getElementById("lang-explorer-grid");
  if (explorerGrid) {
    const languagesData = {
      fr: {
        name: DE ? "Französisch" : "French",
        greeting: "Bonjour",
        speechLang: "fr-FR",
        group: "european",
        words: DE ? "2.500+ Wörter" : "2,500+ words",
        script: DE ? "Lateinisches Alphabet" : "Latin alphabet",
        note: DE ? "Ein A1- und ein A2-Minikurs mit Grammatik. Zu jedem Wort gibt es einen Beispielsatz." : "An A1 and an A2 mini course with grammar. Example sentences for every word.",
        cards: [
          { w: "le père", t: "father", tDe: "Vater", ex: "Mon père est gentil." },
          { w: "la fenêtre", t: "window", tDe: "Fenster", ex: "Regarde par la fenêtre." },
          { w: "toujours", t: "always", tDe: "immer", ex: "Je t'aime toujours." }
        ]
      },
      es: {
        name: DE ? "Spanisch" : "Spanish",
        greeting: "Hola",
        speechLang: "es-ES",
        group: "european",
        words: DE ? "2.700+ Wörter" : "2,700+ words",
        script: DE ? "Lateinisches Alphabet" : "Latin alphabet",
        note: DE ? "Für Gespräche im Alltag, mit häufigen Verben und Grammatik auf A1- und A2-Niveau." : "Covers everyday conversation, high-frequency verbs, and A1–A2 grammar.",
        cards: [
          { w: "la luna", t: "moon", tDe: "Mond", ex: "Esta noche hay luna llena." },
          { w: "el camino", t: "way", tDe: "Weg", ex: "Este es el camino." },
          { w: "ahora", t: "now", tDe: "jetzt", ex: "Ahora no." }
        ]
      },
      it: {
        name: DE ? "Italienisch" : "Italian",
        greeting: "Ciao",
        speechLang: "it-IT",
        group: "european",
        words: DE ? "2.100+ Wörter" : "2,100+ words",
        script: DE ? "Lateinisches Alphabet" : "Latin alphabet",
        note: DE ? "Alltagswortschatz nach Häufigkeit sortiert, mit natürlichen Beispielsätzen." : "Frequency-ordered everyday vocabulary with natural example sentences.",
        cards: [
          { w: "il caffè", t: "coffee", tDe: "Kaffee", ex: "Il caffè è troppo caldo." },
          { w: "la piazza", t: "square", tDe: "Platz", ex: "Ci vediamo in piazza." },
          { w: "subito", t: "immediately", tDe: "sofort", ex: "Vieni subito!" }
        ]
      },
      pt: {
        name: DE ? "Portugiesisch (Brasilien)" : "Portuguese (Brazil)",
        greeting: "Olá",
        speechLang: "pt-BR",
        group: "european",
        words: DE ? "2.100+ Wörter" : "2,100+ words",
        script: DE ? "Lateinisches Alphabet" : "Latin alphabet",
        note: DE ? "Brasilianischer Wortschatz mit Aussprache zum täglichen Wiederholen." : "Brazilian Portuguese vocabulary and audio tailored for daily recall.",
        cards: [
          { w: "a água", t: "water", tDe: "Wasser", ex: "Um copo de água, por favor." },
          { w: "o livro", t: "book", tDe: "Buch", ex: "Estou lendo um livro ótimo." },
          { w: "hoje", t: "today", tDe: "heute", ex: "Hoje é segunda-feira." }
        ]
      },
      tr: {
        name: DE ? "Türkisch" : "Turkish",
        greeting: "Merhaba",
        speechLang: "tr-TR",
        group: "european",
        words: DE ? "2.000 Wörter" : "2,000 words",
        script: DE ? "Türkisches lateinisches Alphabet" : "Turkish Latin script",
        note: DE ? "Mit Minikursen zur Vokalharmonie und häufigen Wortstämmen aus dem Alltag." : "Includes vowel-harmony friendly mini courses and common everyday roots.",
        cards: [
          { w: "güneş", t: "sun", tDe: "Sonne", ex: "Güneş çok parlak." },
          { w: "çay", t: "tea", tDe: "Tee", ex: "Çay çok sıcak." },
          { w: "yarın", t: "tomorrow", tDe: "morgen", ex: "Yarın görüşürüz." }
        ]
      },
      ru: {
        name: DE ? "Russisch" : "Russian",
        greeting: "Привет",
        speechLang: "ru-RU",
        group: "scripts",
        words: DE ? "2.300+ Wörter" : "2,300+ words",
        script: DE ? "Beginnt mit Kyrillisch" : "Starts with Cyrillic",
        note: DE ? "Lerne zuerst Schritt für Schritt das kyrillische Alphabet und dann den Grundwortschatz." : "Begins with step-by-step Cyrillic alphabet mastery before core vocabulary.",
        cards: [
          { w: "книга", t: "book", tDe: "Buch", ex: "Эта книга очень интересная." },
          { w: "утро", t: "morning", tDe: "Morgen", ex: "Доброе утро!" },
          { w: "вода", t: "water", tDe: "Wasser", ex: "Стакан воды, пожалуйста." }
        ]
      },
      ja: {
        name: DE ? "Japanisch" : "Japanese",
        greeting: "こんにちは",
        speechLang: "ja-JP",
        group: "scripts",
        words: DE ? "2.200+ Wörter" : "2,200+ words",
        script: DE ? "Hiragana, Katakana und Kanji" : "Hiragana, Katakana & Kanji",
        note: DE ? "Du beginnst mit Hiragana und Katakana. Für Kanji gibt es eigene Übungen." : "Starts with hiragana & katakana and includes dedicated kanji practice.",
        cards: [
          { w: "水", reading: "みず · mizu", t: "water", tDe: "Wasser", ex: "水をください。" },
          { w: "猫", reading: "ねこ · neko", t: "cat", tDe: "Katze", ex: "猫が好きです。" },
          { w: "明日", reading: "あした · ashita", t: "tomorrow", tDe: "morgen", ex: "明日は休みです。" }
        ]
      },
      ko: {
        name: DE ? "Koreanisch" : "Korean",
        greeting: "안녕하세요",
        speechLang: "ko-KR",
        group: "scripts",
        words: DE ? "2.000 Wörter" : "2,000 words",
        script: DE ? "Beginnt mit Hangul" : "Starts with Hangul",
        note: DE ? "Du lernst zuerst Hangul und seine Silbenblöcke, danach die Wörter nach Häufigkeit." : "Begins with Hangul reading & syllable blocks, then frequency-ranked words.",
        cards: [
          { w: "별", reading: "byeol", t: "star", tDe: "Stern", ex: "밤하늘에 별이 많아요." },
          { w: "물", reading: "mul", t: "water", tDe: "Wasser", ex: "물 한 잔 주세요." },
          { w: "오늘", reading: "oneul", t: "today", tDe: "heute", ex: "오늘은 월요일이에요." }
        ]
      },
      zh: {
        name: DE ? "Chinesisch (Mandarin)" : "Chinese (Mandarin)",
        greeting: "你好",
        speechLang: "zh-CN",
        group: "scripts",
        words: DE ? "2.000 Wörter" : "2,000 words",
        script: DE ? "Schriftzeichen und Pinyin" : "Hanzi + Pinyin",
        note: DE ? "Zu den Schriftzeichen siehst du Pinyin. Hör dir an, wie die Töne ausgesprochen werden." : "Shows pinyin alongside characters with tonal pronunciation audio.",
        cards: [
          { w: "茶", reading: "chá", t: "tea", tDe: "Tee", ex: "你想喝茶还是咖啡？" },
          { w: "书", reading: "shū", t: "book", tDe: "Buch", ex: "我想买一本中文书。" },
          { w: "明天", reading: "míngtiān", t: "tomorrow", tDe: "morgen", ex: "你明天有空吗？" }
        ]
      },
      en: {
        name: DE ? "Englisch" : "English",
        greeting: "Hello",
        speechLang: "en-US",
        group: "european",
        words: DE ? "2.000+ Wörter" : "2,000+ words",
        script: DE ? "Für Deutschsprachige" : "For German speakers",
        note: DE ? "Grundkurs mit über 2.000 Wörtern, auf Deutsch erklärt und mit Beispielsätzen." : "Core course of 2,000+ words explained in German with example sentences.",
        cards: [
          { w: "daylight", tDe: "Tageslicht", ex: "I like working in daylight." },
          { w: "friendly", tDe: "freundlich", ex: "The people here are friendly." },
          { w: "meanwhile", tDe: "inzwischen", ex: "Dad cooks the rice. Meanwhile, I cut the vegetables." }
        ]
      },
      de: {
        name: DE ? "Deutsch" : "German",
        greeting: "Hallo",
        speechLang: "de-DE",
        group: "european",
        words: DE ? "2.000+ Wörter" : "2,000+ words",
        script: DE ? "Mit Artikeln" : "Articles included",
        note: DE ? "Zu jedem Substantiv gibt es den Artikel (der, die, das) und alltagstaugliche Beispielsätze." : "Every noun comes with der/die/das and practical everyday sentences.",
        cards: [
          { w: "der Stern", t: "star", ex: "Heute sieht man viele Sterne." },
          { w: "die Zeit", t: "time", ex: "Ich habe keine Zeit." },
          { w: "ruhig", t: "quiet", ex: "Das Dorf ist sehr ruhig." }
        ]
      }
    };

    const inspGreeting = document.getElementById("insp-greeting");
    const inspName = document.getElementById("insp-name");
    const inspWords = document.getElementById("insp-course-size");
    const inspScript = document.getElementById("insp-script-badge");
    const inspNote = document.getElementById("insp-note");
    const inspSpeakBtn = document.getElementById("insp-speak-btn");
    const inspDeck = document.getElementById("insp-deck");
    const speakerToggleBtns = document.querySelectorAll(".speaker-toggle-btn");
    const explorerTiles = Array.from(explorerGrid.querySelectorAll(".explorer-tile"));
    const langFilters = document.querySelectorAll(".lang-filter");
    let currentFilter = "all";
    let currentLangKey = "fr";
    let baseSpeaker = DE ? "de" : "en";

    function renderInspector(key) {
      const data = languagesData[key];
      if (!data) return;
      currentLangKey = key;

      explorerTiles.forEach((t) => {
        const selected = t.dataset.langId === key;
        t.classList.toggle("active", selected);
        t.setAttribute("aria-pressed", String(selected));
      });

      if (inspGreeting) {
        inspGreeting.textContent = data.greeting;
        inspGreeting.lang = data.speechLang;
      }
      if (inspName) {
        const suffix = baseSpeaker === "de"
          ? (DE ? "Für Deutschsprachige erklärt" : "Explained in German")
          : (DE ? "Für Englischsprachige erklärt" : "Explained in English");
        inspName.textContent = `${data.name} · ${suffix}`;
      }
      if (inspWords) inspWords.textContent = data.words;
      if (inspScript) inspScript.textContent = data.script;
      if (inspNote) inspNote.textContent = data.note;

      if (inspDeck) {
        inspDeck.innerHTML = "";
        data.cards.forEach((c) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "mini-flashcard";
          btn.setAttribute("aria-expanded", "false");
          btn.innerHTML = `
            <div class="fc-front">
              <span lang="${data.speechLang}">${c.w}${c.reading ? " (" + c.reading + ")" : ""}</span>
              <span class="fc-hint">${DE ? "Aufdecken und anhören" : "Reveal &amp; hear"}</span>
            </div>
            <div class="fc-back" hidden>
              <strong>${baseSpeaker === "de" ? c.tDe : c.t}</strong> · <span lang="${data.speechLang}">${c.ex}</span>
            </div>
          `;
          btn.addEventListener("click", () => {
            const back = btn.querySelector(".fc-back");
            const hint = btn.querySelector(".fc-hint");
            const isHidden = back.hasAttribute("hidden");
            btn.setAttribute("aria-expanded", String(isHidden));
            if (isHidden) {
              back.removeAttribute("hidden");
              hint.textContent = DE ? "Zum Einklappen antippen" : "Tap to hide";
              speakText(c.w, data.speechLang, btn);
            } else {
              back.setAttribute("hidden", "");
              hint.textContent = DE ? "Aufdecken und anhören" : "Reveal & hear";
            }
          });
          inspDeck.appendChild(btn);
        });
      }
    }

    explorerTiles.forEach((tile) => {
      tile.addEventListener("click", () => {
        if (tile.hidden) return;
        renderInspector(tile.dataset.langId);
        if (matchMedia("(max-width: 760px)").matches && inspGreeting) {
          const heading = inspGreeting.getBoundingClientRect();
          if (heading.bottom > innerHeight || heading.top < 85) {
            inspGreeting.closest(".inspector-card").scrollIntoView({ block: "start" });
          }
        }
      });
    });

    if (inspSpeakBtn) {
      inspSpeakBtn.addEventListener("click", () => {
        const data = languagesData[currentLangKey];
        if (data) speakText(data.greeting, data.speechLang, inspSpeakBtn);
      });
    }

    function refreshExplorer() {
      explorerTiles.forEach((tile) => {
        const canLearn = !tile.dataset.baseSpeaker || tile.dataset.baseSpeaker === baseSpeaker;
        const matchesFilter = currentFilter === "all" || currentFilter === tile.dataset.group;
        tile.hidden = !canLearn || !matchesFilter;
      });
      const available = explorerTiles.filter((tile) => !tile.hidden);
      const selected = available.find((tile) => tile.dataset.langId === currentLangKey) || available[0];
      if (selected) renderInspector(selected.dataset.langId);
    }

    langFilters.forEach((pill) => {
      pill.addEventListener("click", () => {
        selectPill(langFilters, pill);
        currentFilter = pill.dataset.filter;
        refreshExplorer();
      });
    });

    speakerToggleBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        speakerToggleBtns.forEach((b) => {
          const selected = b === btn;
          b.classList.toggle("active", selected);
          b.setAttribute("aria-pressed", String(selected));
        });
        baseSpeaker = btn.dataset.speaker;
        refreshExplorer();
      });
    });

    selectPill(langFilters, langFilters[0]);
    refreshExplorer();
  }

  /* ========================================================================
     7. COMPARE PAGE: Category Filter, Column Highlight & 4-Tab Breakdown
     ======================================================================== */
  function selectPill(buttons, selected) {
    buttons.forEach((button) => {
      const active = button === selected;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  const compareRows = document.querySelectorAll("#compare-tbody tr");
  const categoryButtons = document.querySelectorAll(".cmp-filter");
  selectPill(categoryButtons, categoryButtons[0]);
  categoryButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      selectPill(categoryButtons, btn);
      const cat = btn.dataset.cat;
      compareRows.forEach((row) => {
        row.hidden = !(cat === "all" || row.dataset.cat === cat);
      });
    });
  });

  const focusBtns = document.querySelectorAll(".cmp-focus");
  const cmpTable = document.getElementById("compare-table");
  selectPill(focusBtns, focusBtns[0]);
  focusBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      selectPill(focusBtns, btn);
      const focus = btn.dataset.focus;
      cmpTable?.querySelectorAll("th, td").forEach((cell) => {
        cell.classList.toggle("focused", cell.classList.contains("col-" + focus));
      });
    });
  });

  initTabs(".breakdown-tab", ".breakdown-panel", "b", "bp");

  // Letter wrappers are decorative. Keep a single readable heading name.
  if (!motion.matches) {
    document.querySelectorAll(".kinetic-title").forEach((heading) => {
      heading.setAttribute("aria-label", heading.textContent.trim());
      let index = 0;
      heading.querySelectorAll(":scope > span").forEach((line) => {
        const words = document.createDocumentFragment();
        line.textContent.trim().split(/\s+/).forEach((word, wordIndex) => {
          if (wordIndex) words.append(" ");
          const wrap = document.createElement("span");
          wrap.className = "kinetic-word";
          for (const character of word) {
            const letter = document.createElement("span");
            letter.className = "kinetic-letter";
            letter.textContent = character;
            letter.style.setProperty("--letter", index++);
            wrap.append(letter);
          }
          words.append(wrap);
        });
        line.setAttribute("aria-hidden", "true");
        line.replaceChildren(words);
      });
    });
  }

  const widePointer = matchMedia("(min-width: 761px) and (hover: hover) and (pointer: fine)");
  const phoneWrap = document.getElementById("hero-phone-wrap");
  const phoneSpring = { x: 0, y: 0, vx: 0, vy: 0, targetX: 0, targetY: 0 };
  function resetPhoneTarget() {
    phoneSpring.targetX = phoneSpring.targetY = 0;
  }
  phoneWrap?.addEventListener("pointermove", (event) => {
    if (!widePointer.matches || motion.matches || heroPhone.contains(document.activeElement)) return;
    const rect = phoneWrap.getBoundingClientRect();
    phoneSpring.targetX = ((event.clientX - rect.left) / rect.width - .5) * 2;
    phoneSpring.targetY = ((event.clientY - rect.top) / rect.height - .5) * 2;
  });
  phoneWrap?.addEventListener("pointerleave", resetPhoneTarget);
  phoneWrap?.addEventListener("focusin", resetPhoneTarget);
  widePointer.addEventListener("change", resetPhoneTarget);

  document.querySelectorAll("[data-spotlight], .magnetic").forEach((element) => {
    const magnetic = element.classList.contains("magnetic");
    element.addEventListener("pointermove", (event) => {
      if (!widePointer.matches || motion.matches || element.matches(":focus-visible")) return;
      const rect = element.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (magnetic) {
        element.style.translate = (x - rect.width / 2) * .11 + "px " + (y - rect.height / 2) * .16 + "px";
      } else {
        element.style.setProperty("--mx", x + "px");
        element.style.setProperty("--my", y + "px");
        element.style.setProperty("--card-x", (y / rect.height - .5) * -8 + "deg");
        element.style.setProperty("--card-y", (x / rect.width - .5) * 10 + "deg");
        element.style.setProperty("--card-rise", "-4px");
      }
    });
    const reset = () => {
      element.style.removeProperty("translate");
      ["--card-x", "--card-y", "--card-rise"].forEach((name) => element.style.removeProperty(name));
    };
    element.addEventListener("pointerleave", reset);
    motion.addEventListener("change", reset);
  });

  const scene = document.querySelector(".recall-scene");
  const steps = Array.from(document.querySelectorAll("[data-recall]"));
  const screenPreviews = Array.from(document.querySelectorAll(".recall-screen"));
  const sceneLinks = Array.from(document.querySelectorAll(".recall-nav a"));
  const beam = document.querySelector(".scroll-beam");
  const stage = document.querySelector(".hero-stage");
  let sceneIndex = -1;
  let scrollDirty = true;

  function updateScrollScene() {
    scrollDirty = false;
    const progress = Math.max(0, Math.min(1, scrollY / Math.max(1, root.scrollHeight - innerHeight)));
    beam?.style.setProperty("--scroll-progress", String(progress));
    stage?.style.setProperty("--orb-shift", motion.matches ? "0px" : Math.min(60, scrollY * .13) + "px");
    if (!scene) return;
    const threshold = innerHeight * .56;
    let active = 0;
    steps.forEach((step, index) => {
      if (step.getBoundingClientRect().top <= threshold) active = index;
    });
    if (active === sceneIndex) return;
    sceneIndex = active;
    scene.dataset.scene = String(active);
    steps.forEach((step, index) => step.classList.toggle("is-current", index === active));
    screenPreviews.forEach((screen, index) => screen.classList.toggle("is-current", index === active));
    sceneLinks.forEach((link, index) => {
      if (index === active) link.setAttribute("aria-current", "step");
      else link.removeAttribute("aria-current");
    });
  }

  function scrollChanged() {
    scrollDirty = true;
    if (motion.matches || !window.VocLockSea) updateScrollScene();
  }
  addEventListener("scroll", scrollChanged, { passive: true });
  addEventListener("resize", scrollChanged, { passive: true });
  document.addEventListener("toggle", scrollChanged, true);
  updateScrollScene();

  const metrics = new Map();
  if (!motion.matches && window.VocLockSea && "IntersectionObserver" in window) {
    const format = new Intl.NumberFormat(DE ? "de-DE" : "en-US");
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting) return;
        observer.unobserve(target);
        if (motion.matches) return;
        const label = target.textContent.trim();
        const value = Number(label.replace(/\D/g, ""));
        if (!value) return;
        const accessibleText = document.createElement("span");
        accessibleText.className = "visually-hidden";
        accessibleText.textContent = label;
        const digits = document.createElement("span");
        digits.setAttribute("aria-hidden", "true");
        digits.textContent = label;
        target.replaceChildren(accessibleText, digits);
        metrics.set(digits, { value, label, plus: label.endsWith("+"), elapsed: 0, format });
      });
    }, { threshold: .55 });
    document.querySelectorAll(".mini-metric b").forEach((metric) => observer.observe(metric));
  }

  motion.addEventListener("change", () => {
    resetPhoneTarget();
    scrollChanged();
    if (motion.matches) {
      metrics.forEach(({ label }, digits) => { digits.textContent = label; });
      metrics.clear();
    }
  });

  window.VocLockSea?.onFrame((dt) => {
    if (scrollDirty) updateScrollScene();
    if (heroPhone && widePointer.matches) {
      const spring = phoneSpring;
      if (Math.abs(spring.x - spring.targetX) + Math.abs(spring.y - spring.targetY) > .0004 ||
          Math.abs(spring.vx) + Math.abs(spring.vy) > .001) {
        spring.vx += ((spring.targetX - spring.x) * 105 - spring.vx * 15) * dt;
        spring.vy += ((spring.targetY - spring.y) * 105 - spring.vy * 15) * dt;
        spring.x += spring.vx * dt;
        spring.y += spring.vy * dt;
        heroPhone.style.setProperty("--tilt-x", -spring.y * 13 + "deg");
        heroPhone.style.setProperty("--tilt-y", spring.x * 17 + "deg");
        heroPhone.style.setProperty("--foil-x", 42 + spring.x * 45 + "%");
      }
    }
    metrics.forEach((state, digits) => {
      state.elapsed += dt;
      const completion = Math.min(1, state.elapsed / .74);
      digits.textContent = completion === 1 ? state.label
        : state.format.format(Math.round(state.value * (1 - (1 - completion) ** 3))) + (state.plus ? "+" : "");
      if (completion === 1) metrics.delete(digits);
    });
  });

  const widgets = Array.from(document.querySelectorAll(".widget-card"));
  const widgetStatus = document.getElementById("widget-status");
  let activeWidget = 0;
  function showWidgets() {
    widgets.forEach((card, index) => {
      const offset = (index - activeWidget + widgets.length) % widgets.length;
      const position = [0, 1, 2, -1][offset];
      card.style.setProperty("--widget-position", String(position));
      card.style.setProperty("--widget-depth", String(Math.abs(position)));
      card.style.setProperty("--widget-layer", String(5 - Math.abs(position)));
      card.classList.toggle("is-current", offset === 0);
    });
  }
  showWidgets();
  // On larger screens the real widget cards also follow the section scroll.
  // Buttons remain available for keyboard and touch use.
  const widgetGallery = document.querySelector(".widget-gallery");
  function updateWidgetsFromScroll() {
    if (!widgetGallery || widgets.length < 2 || innerWidth <= 760 ||
        matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = widgetGallery.getBoundingClientRect();
    const travel = Math.max(1, widgetGallery.offsetHeight - innerHeight);
    const next = Math.round(Math.max(0, Math.min(1, -rect.top / travel)) * (widgets.length - 1));
    if (next !== activeWidget) {
      activeWidget = next;
      showWidgets();
      if (widgetStatus) {
        const widget = widgets[activeWidget];
        widgetStatus.textContent = widget.querySelector("strong").textContent + " · " +
          widget.querySelector(".widget-tier").textContent;
      }
    }
  }
  window.addEventListener("scroll", updateWidgetsFromScroll, { passive: true });
  updateWidgetsFromScroll();
  document.querySelectorAll("[data-widget-step]").forEach((button) => {
    button.addEventListener("click", () => {
      activeWidget = (activeWidget + Number(button.dataset.widgetStep) + widgets.length) % widgets.length;
      showWidgets();
      if (widgetStatus) {
        const widget = widgets[activeWidget];
        widgetStatus.textContent = widget.querySelector("strong").textContent + " · " +
          widget.querySelector(".widget-tier").textContent;
      }
    });
  });
})();
