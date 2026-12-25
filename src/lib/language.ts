export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  region?: string;
}

export const LANGUAGES: LanguageOption[] = [
  { code: "en", name: "English (US)", nativeName: "English", region: "United States" },
  { code: "yo", name: "Yoruba", nativeName: "Yorùbá", region: "Nigeria" },
  { code: "ig", name: "Igbo", nativeName: "Asụsụ Igbo", region: "Nigeria" },
  { code: "ha", name: "Hausa", nativeName: "Harshen Hausa", region: "Nigeria" },
  { code: "fr", name: "French", nativeName: "Français" },
  { code: "es", name: "Spanish", nativeName: "Español" },
  { code: "pt", name: "Portuguese", nativeName: "Português" },
  { code: "ar", name: "Arabic", nativeName: "العربية" },
  { code: "zh-CN", name: "Chinese (Simplified)", nativeName: "简体中文" },
  { code: "zh-TW", name: "Chinese (Traditional)", nativeName: "繁體中文" },
  { code: "de", name: "German", nativeName: "Deutsch" },
  { code: "it", name: "Italian", nativeName: "Italiano" },
  { code: "nl", name: "Dutch", nativeName: "Nederlands" },
  { code: "sw", name: "Swahili", nativeName: "Kiswahili" },
  { code: "af", name: "Afrikaans", nativeName: "Afrikaans" },
  { code: "zu", name: "Zulu", nativeName: "isiZulu" },
  { code: "am", name: "Amharic", nativeName: "አማርኛ" },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी" },
  { code: "ja", name: "Japanese", nativeName: "日本語" },
  { code: "ko", name: "Korean", nativeName: "한국어" },
  { code: "ru", name: "Russian", nativeName: "Русский" },
  { code: "tr", name: "Turkish", nativeName: "Türkçe" },
  { code: "pl", name: "Polish", nativeName: "Polski" },
  { code: "sv", name: "Swedish", nativeName: "Svenska" },
  { code: "no", name: "Norwegian", nativeName: "Norsk" },
  { code: "da", name: "Danish", nativeName: "Dansk" },
  { code: "fi", name: "Finnish", nativeName: "Suomi" },
  { code: "el", name: "Greek", nativeName: "Ελληνικά" },
  { code: "he", name: "Hebrew", nativeName: "עברית" },
  { code: "id", name: "Indonesian", nativeName: "Bahasa Indonesia" },
  { code: "ms", name: "Malay", nativeName: "Bahasa Melayu" },
  { code: "vi", name: "Vietnamese", nativeName: "Tiếng Việt" },
  { code: "th", name: "Thai", nativeName: "ไทย" },
  { code: "tl", name: "Filipino", nativeName: "Tagalog" },
  { code: "ur", name: "Urdu", nativeName: "اردو" },
  { code: "bn", name: "Bengali", nativeName: "বাংলা" },
  { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்" },
  { code: "te", name: "Telugu", nativeName: "తెలుగు" },
  { code: "uk", name: "Ukrainian", nativeName: "Українська" },
  { code: "cs", name: "Czech", nativeName: "Čeština" },
  { code: "ro", name: "Romanian", nativeName: "Română" },
  { code: "hu", name: "Hungarian", nativeName: "Magyar" },
  { code: "bg", name: "Bulgarian", nativeName: "Български" },
  { code: "hr", name: "Croatian", nativeName: "Hrvatski" },
  { code: "sr", name: "Serbian", nativeName: "Српски" },
  { code: "sk", name: "Slovak", nativeName: "Slovenčina" },
  { code: "sl", name: "Slovenian", nativeName: "Slovenščina" },
  { code: "ca", name: "Catalan", nativeName: "Català" },
  { code: "fa", name: "Persian", nativeName: "فارسی" },
  { code: "ne", name: "Nepali", nativeName: "नेपाली" },
  { code: "si", name: "Sinhala", nativeName: "සිංහල" },
  { code: "km", name: "Khmer", nativeName: "ខ្មែរ" },
  { code: "my", name: "Burmese", nativeName: "မြန်မာ" },
  { code: "so", name: "Somali", nativeName: "Soomaali" },
  { code: "rw", name: "Kinyarwanda", nativeName: "Ikinyarwanda" },
  { code: "xh", name: "Xhosa", nativeName: "isiXhosa" },
  { code: "ga", name: "Irish", nativeName: "Gaeilge" },
  { code: "cy", name: "Welsh", nativeName: "Cymraeg" },
  { code: "is", name: "Icelandic", nativeName: "Íslenska" },
];

const STORAGE_KEY = "hangaut_language";
const CACHE_PREFIX = "hangaut_tr_cache_";
const MAX_CACHE_ENTRIES = 600;
const RTL_LANGS = new Set(["ar", "he", "fa", "ur"]);
const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "CODE",
  "PRE",
  "SVG",
  "TEXTAREA",
]);
const SKIP_EXACT = new Set([
  "USD",
  "NGN",
  "GBP",
  "EUR",
  "USDT",
  "USDC",
  "© 2026 Hangout, Inc.",
  "Hangaut",
  "Hangout",
  "Pedxo Pay",
]);

const originalTextMap = new WeakMap<Text, string>();
const originalPlaceholderMap = new WeakMap<Element, string>();
const memoryCaches = new Map<string, Map<string, string>>();
const inFlightRequests = new Map<string, Promise<string>>();
const sessionFailedKeys = new Set<string>();
const saveTimers = new Map<string, number>();

let activeLanguage = "en";
let domObserver: MutationObserver | null = null;
let observerDebounceTimer: number | null = null;
let isTranslating = false;
let pendingRescan = false;

export function getLanguageOption(code: string): LanguageOption {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}

export function getSavedLanguage(): string {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw && LANGUAGES.some((l) => l.code === raw)) {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return "en";
}

function getLangCache(langCode: string): Map<string, string> {
  let cache = memoryCaches.get(langCode);
  if (cache) return cache;

  cache = new Map<string, string>();
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${langCode}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === "string" && v.trim()) {
            cache.set(k, v);
          }
        }
      }
    }
  } catch {
    // Ignore malformed cache
  }
  memoryCaches.set(langCode, cache);
  return cache;
}

function scheduleSaveCache(langCode: string): void {
  if (typeof window === "undefined") return;
  const existing = saveTimers.get(langCode);
  if (existing !== undefined) {
    window.clearTimeout(existing);
  }
  const timer = window.setTimeout(() => {
    saveTimers.delete(langCode);
    const cache = memoryCaches.get(langCode);
    if (!cache) return;
    try {
      const entries = Array.from(cache.entries()).slice(-MAX_CACHE_ENTRIES);
      localStorage.setItem(
        `${CACHE_PREFIX}${langCode}`,
        JSON.stringify(Object.fromEntries(entries)),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, 400);
  saveTimers.set(langCode, timer);
}

function isTranslatableText(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 400) return false;
  if (SKIP_EXACT.has(trimmed)) return false;
  if (!/[A-Za-z]/.test(trimmed)) return false;
  if (/^https?:\/\//i.test(trimmed) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return false;
  }
  return true;
}

function shouldSkipElement(el: Element | null): boolean {
  let curr: Element | null = el;
  while (curr) {
    if (SKIP_TAGS.has(curr.tagName)) return true;
    if (
      curr.classList?.contains("notranslate") ||
      curr.getAttribute("translate") === "no"
    ) {
      return true;
    }
    curr = curr.parentElement;
  }
  return false;
}

async function fetchMyMemory(text: string, targetLang: string): Promise<string | null> {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${encodeURIComponent(targetLang)}&de=developer@pedxo.com`;
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    responseStatus?: number;
    responseData?: { translatedText?: string };
    matches?: Array<{
      translation?: string;
      model?: string;
      "created-by"?: string;
    }>;
  };
  if (data.responseStatus !== 200) return null;

  const neuralMatch = data.matches?.find(
    (m) => m.model === "neural" || m["created-by"] === "MT!",
  )?.translation;
  const candidate = (neuralMatch || data.responseData?.translatedText || "").trim();
  if (
    !candidate ||
    candidate.toUpperCase().includes("MYMEMORY WARNING") ||
    candidate.toUpperCase().includes("PLEASE SELECT TWO DISTINCT LANGUAGES")
  ) {
    return null;
  }
  return candidate;
}

async function fetchGoogleFallback(
  text: string,
  targetLang: string,
): Promise<string | null> {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) return null;
  const data = (await res.json()) as unknown[];
  if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
  const translated = (data[0] as unknown[][])
    .map((part) => (Array.isArray(part) && typeof part[0] === "string" ? part[0] : ""))
    .join("")
    .trim();
  return translated || null;
}

async function translateTextRemote(
  text: string,
  targetLang: string,
): Promise<string> {
  const cache = getLangCache(targetLang);
  const cached = cache.get(text);
  if (cached) return cached;

  const flightKey = `${targetLang}:::${text}`;
  if (sessionFailedKeys.has(flightKey)) {
    return text;
  }
  const existing = inFlightRequests.get(flightKey);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const fromMyMemory = await fetchMyMemory(text, targetLang).catch(() => null);
      if (fromMyMemory) {
        cache.set(text, fromMyMemory);
        scheduleSaveCache(targetLang);
        return fromMyMemory;
      }
      const fromGoogle = await fetchGoogleFallback(text, targetLang).catch(() => null);
      if (fromGoogle) {
        cache.set(text, fromGoogle);
        scheduleSaveCache(targetLang);
        return fromGoogle;
      }
      sessionFailedKeys.add(flightKey);
      return text;
    } finally {
      inFlightRequests.delete(flightKey);
    }
  })();

  inFlightRequests.set(flightKey, promise);
  return promise;
}

function applyTranslatedTextValue(node: Text, translatedCore: string, originalFull: string): void {
  const leading = originalFull.match(/^\s*/)?.[0] ?? "";
  const trailing = originalFull.match(/\s*$/)?.[0] ?? "";
  const nextValue = `${leading}${translatedCore}${trailing}`;
  if (node.nodeValue !== nextValue) {
    node.nodeValue = nextValue;
  }
}

function pauseObserver(): void {
  if (domObserver) {
    domObserver.disconnect();
  }
}

function resumeObserver(): void {
  if (domObserver && activeLanguage !== "en" && document.body) {
    domObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }
}

async function translateSubtree(root: Node, targetLang: string): Promise<void> {
  if (typeof document === "undefined") return;
  if (isTranslating) {
    pendingRescan = true;
    return;
  }
  isTranslating = true;

  try {
    const cache = targetLang === "en" ? null : getLangCache(targetLang);
    const pendingTexts = new Map<string, Text[]>();
    const pendingPlaceholders = new Map<string, Element[]>();

    pauseObserver();
    try {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let current = walker.nextNode();
      while (current) {
        const textNode = current as Text;
        current = walker.nextNode();

        if (shouldSkipElement(textNode.parentElement)) continue;

        const currentVal = textNode.nodeValue ?? "";
        let originalVal = originalTextMap.get(textNode);
        if (originalVal === undefined) {
          originalVal = currentVal;
          originalTextMap.set(textNode, originalVal);
        } else if (
          targetLang !== "en" &&
          activeLanguage === "en" &&
          currentVal !== originalVal
        ) {
          originalVal = currentVal;
          originalTextMap.set(textNode, originalVal);
        }

        if (targetLang === "en") {
          if (textNode.nodeValue !== originalVal) {
            textNode.nodeValue = originalVal;
          }
          continue;
        }

        if (!isTranslatableText(originalVal)) continue;
        const core = originalVal.trim();
        if (sessionFailedKeys.has(`${targetLang}:::${core}`)) continue;

        const cached = cache?.get(core);
        if (cached) {
          applyTranslatedTextValue(textNode, cached, originalVal);
        } else {
          const list = pendingTexts.get(core);
          if (list) list.push(textNode);
          else pendingTexts.set(core, [textNode]);
        }
      }

      if (root instanceof Element || root instanceof Document) {
        const inputs = root.querySelectorAll("input[placeholder], textarea[placeholder]");
        inputs.forEach((el) => {
          if (shouldSkipElement(el)) return;
          const currentPh = el.getAttribute("placeholder") ?? "";
          let origPh = originalPlaceholderMap.get(el);
          if (origPh === undefined) {
            origPh = currentPh;
            originalPlaceholderMap.set(el, origPh);
          } else if (
            targetLang !== "en" &&
            activeLanguage === "en" &&
            currentPh !== origPh
          ) {
            origPh = currentPh;
            originalPlaceholderMap.set(el, origPh);
          }

          if (targetLang === "en") {
            if (currentPh !== origPh) {
              el.setAttribute("placeholder", origPh);
            }
            return;
          }

          if (!isTranslatableText(origPh)) return;
          const core = origPh.trim();
          if (sessionFailedKeys.has(`${targetLang}:::${core}`)) return;

          const cached = cache?.get(core);
          if (cached) {
            if (currentPh !== cached) el.setAttribute("placeholder", cached);
          } else {
            const list = pendingPlaceholders.get(core);
            if (list) list.push(el);
            else pendingPlaceholders.set(core, [el]);
          }
        });
      }
    } finally {
      resumeObserver();
    }

    if (targetLang === "en") return;

    const uniqueStrings = Array.from(
      new Set([...pendingTexts.keys(), ...pendingPlaceholders.keys()]),
    ).slice(0, 60);
    if (uniqueStrings.length === 0) return;

    const CONCURRENCY = 4;
    let index = 0;

    const worker = async () => {
      while (index < uniqueStrings.length) {
        const item = uniqueStrings[index++];
        if (activeLanguage !== targetLang) return;
        const translated = await translateTextRemote(item, targetLang);
        if (activeLanguage !== targetLang) return;

        pauseObserver();
        try {
          const textNodes = pendingTexts.get(item);
          if (textNodes) {
            for (const node of textNodes) {
              const orig = originalTextMap.get(node);
              if (orig !== undefined) {
                applyTranslatedTextValue(node, translated, orig);
              }
            }
          }
          const phEls = pendingPlaceholders.get(item);
          if (phEls) {
            for (const el of phEls) {
              el.setAttribute("placeholder", translated);
            }
          }
        } finally {
          resumeObserver();
        }
        // Yield to main thread so mobile UI stays responsive
        await new Promise((r) => window.setTimeout(r, 0));
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, uniqueStrings.length) }, () =>
        worker(),
      ),
    );
  } finally {
    isTranslating = false;
    if (pendingRescan && activeLanguage !== "en" && document.body) {
      pendingRescan = false;
      window.setTimeout(() => {
        if (activeLanguage !== "en" && document.body) {
          void translateSubtree(document.body, activeLanguage);
        }
      }, 200);
    }
  }
}

function startObserver(): void {
  if (typeof document === "undefined" || domObserver) return;
  domObserver = new MutationObserver(() => {
    if (activeLanguage === "en") return;
    if (observerDebounceTimer !== null) {
      window.clearTimeout(observerDebounceTimer);
    }
    observerDebounceTimer = window.setTimeout(() => {
      observerDebounceTimer = null;
      if (activeLanguage !== "en" && document.body) {
        void translateSubtree(document.body, activeLanguage);
      }
    }, 350);
  });

  if (document.body) {
    domObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }
}

function stopObserver(): void {
  if (observerDebounceTimer !== null) {
    window.clearTimeout(observerDebounceTimer);
    observerDebounceTimer = null;
  }
  if (domObserver) {
    domObserver.disconnect();
    domObserver = null;
  }
}

function updateDocumentLangAndDir(langCode: string): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = langCode || "en";
  document.documentElement.dir = RTL_LANGS.has(langCode) ? "rtl" : "ltr";
}

export function initLanguage(initialLang: string): void {
  if (typeof window === "undefined") return;
  activeLanguage = initialLang || "en";
  updateDocumentLangAndDir(activeLanguage);

  if (activeLanguage !== "en") {
    startObserver();
    window.setTimeout(() => {
      if (document.body && activeLanguage !== "en") {
        void translateSubtree(document.body, activeLanguage);
      }
    }, 80);
  }
}

export function applyLanguage(langCode: string): void {
  if (typeof window === "undefined") return;
  const target = langCode || "en";
  activeLanguage = target;

  try {
    localStorage.setItem(STORAGE_KEY, target);
  } catch {
    // Ignore storage errors
  }

  updateDocumentLangAndDir(target);

  if (target === "en") {
    stopObserver();
    if (document.body) {
      void translateSubtree(document.body, "en");
    }
    return;
  }

  startObserver();
  if (document.body) {
    void translateSubtree(document.body, target);
  }
}
