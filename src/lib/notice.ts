// Privacy notice the candidate reads and accepts on the intake PC screen before any photo is taken.
// The live text is per tenant in the privacy_notices table (Settings → Privacy notice), as templates with
// placeholders; this file holds the starting text (seed only), the placeholders and the renderer. Pure: browser-safe.
//
// The starting text is a DRAFT — TO BE CHECKED BY LEGAL (DPDP Act 2023) before real use; the Hindi text needs a
// native-speaker check. Each consent stores the version the candidate saw; published versions are never edited.

export type NoticeLanguage = "en" | "hi";
export const NOTICE_LANGUAGES: { value: NoticeLanguage; label: string }[] = [
  { value: "en", label: "English" },
  { value: "hi", label: "हिन्दी" },
];

/** One language of a notice: the stored template, or the rendered text the candidate sees. */
export type NoticeText = {
  title: string;
  paragraphs: string[];
  agree: string;
  talentPool: string;
  whatsapp: string;
  continue: string;
  required: string;
};
export type NoticeTexts = Record<NoticeLanguage, NoticeText>;
export const NOTICE_FIELDS = ["title", "agree", "talentPool", "whatsapp", "continue", "required"] as const;

/** Placeholders an admin may use in the text; filled in at intake. */
export const NOTICE_PLACEHOLDERS = {
  company: "the company name (Settings → Company)",
  photoDays: "days a photo is kept (Settings → retention)",
  dataDays: "days the other details are kept",
  contact: "the contact person for data requests and complaints",
  poolMonths: "months a talent-pool profile is kept (Settings → Rediscovery)",
} as const;
type Vars = { company: string; photoDays: number; dataDays: number; poolMonths: number; contact: string };
/** Today's values for every placeholder except {contact} (which depends on the version and the language). */
export type NoticeValues = Omit<Vars, "contact">;
export type NoticeContact = { name: string | null; email: string | null; phone: string | null };

// Version label of the starting text a new tenant gets (QA-006). Tenants that started earlier keep their
// "draft-2026-11-10" row (its text stays in the database, and below, unchanged).
export const DEFAULT_NOTICE_VERSION = "starting-2026-12";

// The starting text (QA-006, QA-008): storage wording true for the office PC and for AWS, the talent-pool keep period,
// the contact person (the HR desk until one is named). TO BE CHECKED BY LEGAL; the Hindi by a native speaker.
export const DEFAULT_NOTICE_TEXTS: NoticeTexts = {
  en: {
    title: "How your information is used",
    paragraphs: [
      "The HR team of {company} is recording these details for your job application: name, mobile number, email, date of birth, city, education, experience, current and expected salary, certifications and skills, a photo of you, and your CV (files or photos of its pages).",
      "They are used only to identify you, run your interviews and decide on this application. They are stored securely on systems {company} uses for recruitment, only the recruitment team can see them, and they are never sold or shared with other companies for their own use.",
      "Your photo is deleted after {photoDays} days and all other details after {dataDays} days. If you tick the talent-pool box below, your profile is instead kept for {poolMonths} months after your last visit, so that we can contact you about future openings.",
      "You can ask at the HR desk at any time to see, correct or delete your information, or to withdraw your consent. For requests or complaints about your data you can also contact {contact}. We do not collect your Aadhaar number or a photo of your Aadhaar card.",
    ],
    agree: "I have read this notice and agree to my details, photo and CV being used for this application.",
    talentPool: "You may keep my profile for {poolMonths} months and contact me about future openings (talent pool). (Optional)",
    whatsapp: "HR may contact me on WhatsApp about my interviews. (Optional)",
    continue: "I agree, continue",
    required: "Tick the first box to continue.",
  },
  hi: {
    title: "आपकी जानकारी का उपयोग कैसे होगा",
    paragraphs: [
      "{company} की HR टीम आपकी नौकरी की आवेदन प्रक्रिया के लिए यह जानकारी दर्ज कर रही है: नाम, मोबाइल नंबर, ईमेल, जन्म तिथि, शहर, शिक्षा, अनुभव, वर्तमान और अपेक्षित वेतन, सर्टिफ़िकेशन और स्किल्स, आपकी फ़ोटो, और आपका CV (फ़ाइल या उसके पन्नों की फ़ोटो)।",
      "इसका उपयोग केवल आपकी पहचान करने, आपके इंटरव्यू आयोजित करने और इस आवेदन पर निर्णय लेने के लिए होगा। यह जानकारी {company} के भर्ती के लिए इस्तेमाल होने वाले सुरक्षित सिस्टम पर रखी जाती है, केवल भर्ती टीम इसे देख सकती है, और इसे न बेचा जाता है, न किसी दूसरी कंपनी को उसके अपने उपयोग के लिए दिया जाता है।",
      "आपकी फ़ोटो {photoDays} दिन बाद और बाकी सारी जानकारी {dataDays} दिन बाद हटा दी जाती है। अगर आप नीचे टैलेंट पूल वाले बॉक्स पर टिक करते हैं, तो आपकी प्रोफ़ाइल आपकी आख़िरी विज़िट के बाद {poolMonths} महीने तक रखी जाती है, ताकि आगे की नौकरियों के लिए आपसे संपर्क किया जा सके।",
      "आप कभी भी अपनी जानकारी देख सकते हैं, उसे ठीक करवा सकते हैं, हटवा सकते हैं, या अपनी सहमति वापस ले सकते हैं। इसके लिए HR डेस्क पर बताएं। अपनी जानकारी से जुड़े अनुरोध या शिकायत के लिए आप {contact} से भी संपर्क कर सकते हैं। हम आधार नंबर या आधार कार्ड की फ़ोटो नहीं लेते।",
    ],
    agree: "मैंने यह सूचना पढ़ ली है और इस आवेदन के लिए अपनी जानकारी, फ़ोटो और CV के उपयोग के लिए सहमत हूँ।",
    talentPool: "मेरी प्रोफ़ाइल {poolMonths} महीने तक रखी जा सकती है और आगे आने वाली नौकरियों के लिए मुझसे संपर्क किया जा सकता है (टैलेंट पूल)। (वैकल्पिक)",
    whatsapp: "इंटरव्यू से जुड़ी जानकारी के लिए HR मुझसे WhatsApp पर संपर्क कर सकता है। (वैकल्पिक)",
    continue: "सहमत हूँ, आगे बढ़ें",
    required: "आगे बढ़ने के लिए पहले बॉक्स पर टिक करना ज़रूरी है।",
  },
};

/** The starting text of version "draft-2026-11-10" (Nov 2026 – Dec 2026), kept word for word: it is what the
 *  candidates of that version saw (consents from before notices lived in the database carry only the version). */
export const NOTICE_TEXTS_2026_11_10: NoticeTexts = {
  en: {
    title: "How your information is used",
    paragraphs: [
      "{company}'s HR team is recording these details for your job application: name, mobile number, email, date of birth, city, education, experience, current and expected salary, certifications and skills, a photo of you, and photos of your CV pages.",
      "They are used only to identify you, run your interviews and decide on this application. They stay on our office computer, only our recruitment team can see them, and they are never sold or given to outside companies.",
      "Your photo is deleted after {photoDays} days and all other details after {dataDays} days.",
      "You can ask at the HR desk at any time to see, correct or delete your information, or to withdraw your consent. We do not collect your Aadhaar number or a photo of your Aadhaar card.",
    ],
    agree: "I have read this notice and agree to my details, photo and CV being used for this application.",
    talentPool: "You may contact me about future openings while my profile is kept (talent pool). (Optional)",
    whatsapp: "HR may contact me on WhatsApp about my interviews. (Optional)",
    continue: "I agree, continue",
    required: "Tick the first box to continue.",
  },
  hi: {
    title: "आपकी जानकारी का उपयोग कैसे होगा",
    paragraphs: [
      "{company} की HR टीम आपकी नौकरी की आवेदन प्रक्रिया के लिए यह जानकारी दर्ज कर रही है: नाम, मोबाइल नंबर, ईमेल, जन्म तिथि, शहर, शिक्षा, अनुभव, वर्तमान और अपेक्षित वेतन, सर्टिफ़िकेशन और स्किल्स, आपकी फ़ोटो, और आपके CV के पन्नों की फ़ोटो।",
      "इसका उपयोग केवल आपकी पहचान करने, आपके इंटरव्यू आयोजित करने और इस आवेदन पर निर्णय लेने के लिए होगा। यह जानकारी हमारे ऑफ़िस के कंप्यूटर पर रहती है, केवल हमारी भर्ती टीम इसे देख सकती है, और इसे बेचा या किसी बाहरी कंपनी को नहीं दिया जाता।",
      "आपकी फ़ोटो {photoDays} दिन बाद और बाकी सारी जानकारी {dataDays} दिन बाद हटा दी जाती है।",
      "आप कभी भी अपनी जानकारी देख सकते हैं, उसे ठीक करवा सकते हैं, हटवा सकते हैं, या अपनी सहमति वापस ले सकते हैं। इसके लिए HR डेस्क पर बताएं। हम आधार नंबर या आधार कार्ड की फ़ोटो नहीं लेते।",
    ],
    agree: "मैंने यह सूचना पढ़ ली है और इस आवेदन के लिए अपनी जानकारी, फ़ोटो और CV के उपयोग के लिए सहमत हूँ।",
    talentPool: "जब तक मेरी प्रोफ़ाइल रखी गई है, आगे आने वाली नौकरियों के लिए मुझसे संपर्क किया जा सकता है (टैलेंट पूल)। (वैकल्पिक)",
    whatsapp: "इंटरव्यू से जुड़ी जानकारी के लिए HR मुझसे WhatsApp पर संपर्क कर सकता है। (वैकल्पिक)",
    continue: "सहमत हूँ, आगे बढ़ें",
    required: "आगे बढ़ने के लिए पहले बॉक्स पर टिक करना ज़रूरी है।",
  },
};

/** Sentence offered for a first draft that does not name the contact person yet (admin may edit it). */
export const CONTACT_SENTENCE: Record<NoticeLanguage, string> = {
  en: "For requests or complaints about your data you can also contact {contact}.",
  hi: "अपनी जानकारी से जुड़े अनुरोध या शिकायत के लिए आप {contact} से भी संपर्क कर सकते हैं।",
};

/** "Name, email, phone" for the {contact} placeholder; the HR desk when nobody is named yet. */
export function contactText(lang: NoticeLanguage, c: { name: string | null; email: string | null; phone: string | null }) {
  const parts = [c.name, c.email, c.phone].map((v) => v?.trim()).filter(Boolean);
  return parts.length ? parts.join(", ") : lang === "hi" ? "HR डेस्क" : "the HR desk";
}

const fill = (t: string, v: Vars) => t.replace(/\{(\w+)\}/g, (m, k: string) => (k in NOTICE_PLACEHOLDERS ? String(v[k as keyof Vars]) : m));

/** The text a candidate sees: placeholders filled in. */
export function renderNotice(t: NoticeText, vars: Vars): NoticeText {
  return {
    title: fill(t.title, vars),
    paragraphs: t.paragraphs.map((p) => fill(p, vars)),
    agree: fill(t.agree, vars),
    talentPool: fill(t.talentPool, vars),
    whatsapp: fill(t.whatsapp, vars),
    continue: fill(t.continue, vars),
    required: fill(t.required, vars),
  };
}

/** Both languages filled in: what is frozen into a published version (QA-007). */
export function renderTexts(texts: NoticeTexts, values: NoticeValues, contact: NoticeContact): NoticeTexts {
  const out = {} as NoticeTexts;
  for (const { value: lang } of NOTICE_LANGUAGES) out[lang] = renderNotice(texts[lang], { ...values, contact: contactText(lang, contact) });
  return out;
}

/** Same words in every part (key order does not matter: jsonb does not keep it). */
export function sameTexts(a: NoticeTexts, b: NoticeTexts): boolean {
  return NOTICE_LANGUAGES.every(({ value: l }) => NOTICE_FIELDS.every((f) => a[l]?.[f] === b[l]?.[f]) && a[l]?.paragraphs.join("\n") === b[l]?.paragraphs.join("\n"));
}

/** What a new draft starts from: the version in use, or today's starting text while the starting sample is in use
 *  (QA-006); the contact sentence is added where the text has no {contact} yet. The editor compares edits with it (QA-008). */
export function draftBase(active: { texts: NoticeTexts; sample: boolean } | null): NoticeTexts {
  const base = structuredClone(active && !active.sample ? active.texts : DEFAULT_NOTICE_TEXTS);
  for (const { value: lang } of NOTICE_LANGUAGES) {
    const t = base[lang];
    if (!JSON.stringify(t).includes("{contact}")) t.paragraphs[t.paragraphs.length - 1] = `${t.paragraphs.at(-1) ?? ""} ${CONTACT_SENTENCE[lang]}`.trim();
  }
  return base;
}

/** Problems that block publishing: empty parts, unknown {placeholders}. */
export function noticeProblems(texts: NoticeTexts): string[] {
  const out: string[] = [];
  for (const { value: lang, label } of NOTICE_LANGUAGES) {
    const t = texts[lang];
    if (!t || !t.paragraphs?.some((p) => p.trim())) out.push(`${label}: the notice text is empty.`);
    for (const f of NOTICE_FIELDS) if (!t?.[f]?.trim()) out.push(`${label}: "${f}" is empty.`);
    const all = [t?.title, ...(t?.paragraphs ?? []), ...NOTICE_FIELDS.map((f) => t?.[f])].join(" ");
    for (const m of all.matchAll(/\{([^}]*)\}/g)) if (!(m[1] in NOTICE_PLACEHOLDERS)) out.push(`${label}: unknown placeholder {${m[1]}}.`);
  }
  return out;
}
