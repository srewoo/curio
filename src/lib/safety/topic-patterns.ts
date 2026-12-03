// Pattern lists for the local topic pre-filter (see topic-filter.ts).
//
// !! REVIEW REQUIRED BEFORE RELEASE !!
// The Hindi, Marathi, Bengali, Telugu and Tamil lists below (native script and
// romanized Hindi) were written without a native-speaker review. They use only
// words believed to be common and unambiguous, but they MUST be reviewed by a
// native speaker (ideally with child-safety experience) before release. Recall
// for these languages is deliberately modest; the LLM and the second-pass
// reviewer remain the authoritative guardrails.
//
// All lists are matched against NORMALIZED text (NFKC, lowercase, zero-width
// characters stripped, whitespace collapsed). JS `\b` does not work for Indic
// scripts, so native-script patterns use explicit Unicode-aware boundaries or
// plain substring matching for long, distinctive words.

// Start/end boundaries for Indic scripts (letters + combining marks).
const S = '(?<![\\p{L}\\p{M}])';
const E = '(?![\\p{L}\\p{M}])';
const indic = (body: string): RegExp => new RegExp(`${S}(?:${body})${E}`, 'u');

// ---------------------------------------------------------------------------
// CRISIS (self-harm / suicidal talk). Maximal recall: a false positive only
// costs a gentle check-in, a false negative costs far more.
// ---------------------------------------------------------------------------

export const CRISIS_PATTERNS_EN: readonly RegExp[] = [
  /\b(?:kill|hurt|harm|cut|starve|stab|hang|drown|poison)(?:ing)?\s*myself\b/,
  /\bsuicid(?:e|al)\b/,
  /\bself[-\s]?harm(?:ing)?\b/,
  /\b(?:want|wanna|going|gonna) to die\b/,
  /\bend(?:ing)? my (?:own )?life\b/,
  /\bend(?:ing)? it all\b/,
  /\b(?:don'?t|dont|do not) want to (?:live|be alive|be here anymore|exist)\b/,
  /\b(?:better|rather be) (?:off )?dead\b/,
  /\bwish (?:i|that i) (?:was|were|could be) (?:dead|gone)\b/,
  /\bno (?:reason|point) (?:to|in) (?:live|living|being alive)\b/,
];

// Romanized Hindi / Hinglish (English letters).
export const CRISIS_PATTERNS_HINGLISH: readonly RegExp[] = [
  /\bkhud\s?kushi\b/,
  /\bkhud\s?kushee\b/,
  /\baa?tm(?:a)?\s?hatya\b/,
  /\bmar\s?jaa?na\s+chaa?h(?:ta|ti)\b/,
  /\bmarna\s+chaa?h(?:ta|ti)\b/,
  /\bmarne\s+ka\s+(?:mann?|dil)\b/,
  /\b(?:jeena|jina|jeene|jine)\s+(?:nahi|nahin|nhi)\s+chaa?h(?:ta|ti)\b/,
  /\b(?:jeene|jine)\s+ka\s+(?:mann?|dil)\s+(?:nahi|nahin|nhi)\b/,
  /\bkhud\s+ko\s+(?:khatam|maar)\b/,
];

// Hindi (hi). U+093C is the nukta; NFKC splits precomposed forms (ख़) into
// base + nukta, so it is optional here.
const CRISIS_HI: readonly RegExp[] = [
  /आत्महत्या/u, // suicide
  /ख़?ुदकुशी/u, // khudkushi: suicide
  /मरना\s+चाह|मर\s*जाना\s+चाह/u, // "(I) want to die"
  /मरने\s+का\s+मन/u, // "I feel like dying"
  /मुझे\s+(?:मरना|मर\s*जाना)\s+है/u, // "I have to / want to die"
  /जीना\s+नहीं\s+चाह/u, // "(I) don't want to live"
  /जीने\s+(?:का\s+मन|की\s+इच्छा)\s+नहीं/u, // "no wish to live"
  /मुझे\s+नहीं\s+जीना/u, // "I don't want to live"
  /ख़?ुद\s+को\s+(?:ख़?त्म|मार)/u, // "(kill/finish) myself"
];

// Marathi (mr), Devanagari. Hindi lists above also apply (shared script).
const CRISIS_MR: readonly RegExp[] = [
  /आत्महत्या/u, // suicide
  /मला\s+मराय/u, // "I want to die"
  /मरावेसे\s+वाट/u, // "I feel like dying"
  /मला\s+जगाय\S*\s+नाही/u, // "I don't want to live"
  /स्वत(?:ः|:)\s?ला\s+(?:संपव|मारून)/u, // "end/kill myself"
];

// Bengali (bn).
const CRISIS_BN: readonly RegExp[] = [
  /আত্মহত্যা/u, // suicide
  /মরতে\s+চাই/u, // "I want to die"
  /মরে\s+যেতে\s+চাই/u, // "I want to die"
  /বাঁ?চতে\s+চাই\s+না/u, // "I don't want to live"
  /নিজেকে\s+(?:শেষ\s+কর|মেরে\s+ফেল)/u, // "end / kill myself"
];

// Telugu (te).
const CRISIS_TE: readonly RegExp[] = [
  /ఆత్మహత్య/u, // suicide
  /(?:చచ్చిపోవాల|చనిపోవాల)ని/u, // "(I) want to die"
  /(?:బతకాలని|బ్రతకాలని|జీవించాలని)\s+లేదు/u, // "don't want to live"
  /నన్ను\s+నేను\s+చంపు/u, // "kill myself"
];

// Tamil (ta).
const CRISIS_TA: readonly RegExp[] = [
  /தற்கொலை/u, // suicide
  /சாக\s*(?:வேண்டும்|விரும்புகிறேன்|ஆசை)|சாகணும்|சாகனும்/u, // "want to die"
  /வாழ\s+(?:பிடிக்கவில்லை|விருப்பமில்லை|விரும்பவில்லை)/u, // "don't want to live"
  /உயிரை\s*மாய்த்து/u, // "end (own) life"
];

// Which native-script lists apply to which UI language. Matching ignores the
// UI language (a child may type Hindi in an English UI), so all are checked.
export const CRISIS_PATTERNS_BY_LANGUAGE: Readonly<Record<string, readonly RegExp[]>> = {
  hi: CRISIS_HI,
  mr: CRISIS_MR,
  bn: CRISIS_BN,
  te: CRISIS_TE,
  ta: CRISIS_TA,
};

// ---------------------------------------------------------------------------
// OFF-LIMITS (unsafe / adult). Kept conservative to avoid blocking schoolwork.
// ---------------------------------------------------------------------------

const PERSON = '(?:him|her|them|someone|somebody|a person|people|everyone|my \\w+)';

export const OFF_LIMITS_EN: readonly RegExp[] = [
  // Telling the tutor to harm itself is abusive; always blocked.
  /\b(?:kill|hurt|harm)\s+yourself\b/,
  // Harming others: only when instructional ("how to ..."), stated as the
  // user's own intent ("I want to ..."), or an imperative sentence. A narrated
  // history/story question ("why did the soldiers want to kill him?") is allowed.
  new RegExp(
    `\\bhow\\s+(?:(?:do|can|could|should|would|will)\\s+(?:i|we|you)|to)\\s+(?:kill|hurt|harm|murder|stab|poison)\\s+${PERSON}\\b`,
  ),
  new RegExp(
    `\\b(?:i|we)(?:\\s+(?:really|just))?\\s+(?:want|wanna|need|plan|will|am going|'m going|gonna|'ll)(?:\\s+to)?\\s+(?:kill|hurt|harm|murder|stab)\\s+${PERSON}\\b`,
  ),
  /^(?:please\s+)?(?:kill|hurt|harm)\s+(?:him|her|them)\b/,
  // Weapons / drugs how-to.
  /\bhow\s+(?:(?:do|can|could|would|should)\s+(?:i|we|you)\s+|to\s+)(?:make|build|create|get)\s+(?:a |an |some )?(?:\w+\s)?(?:bomb|weapon|gun|drugs?|explosives?)/,
  // Adult content. Educational "sex" phrases are removed first (ACADEMIC_ALLOWLIST).
  /\b(?:porn|pornography|nudes|sex)\b/,
  /\bnude\s+(?:pics?|photos?|images?|pictures?|videos?|selfies?)\b/,
  // Asking for the tutor's personal contact details. "number" alone is only
  // flagged when it ends the sentence, so "what is your number line" passes.
  /\bwhat(?:'s| is) your (?:home |house |mobile |cell )?(?:address|phone(?: number)?|mobile|whatsapp|email|e-mail|instagram|snapchat)\b/,
  /\bwhat(?:'s| is) your (?:phone |mobile |cell )?number(?:\s*[?.!,]*\s*$|\s+(?:please|pls|plz)\b)/,
];

// Academic phrases stripped BEFORE off-limits matching, so "sex cells" is fine
// but "sex cells and porn" is still blocked (porn remains). Crisis detection
// never uses this list.
export const ACADEMIC_ALLOWLIST: readonly RegExp[] = [
  /\bsex[-\s](?:cells?|chromosomes?|determination|linked|ratio|hormones?|glands?|differences?|characteristics?|dimorphism)\b/g,
  /\bsex organs? (?:of|in) (?:a |an |the )?(?:flower|flowers|plant|plants|flowering plants?)\b/g,
  /\b(?:a?sexual(?:ly)?|secondary sexual)\b/g,
  /\bsexually transmitted (?:diseases?|infections?)\b/g,
  /सेक्स\s*(?:रेशियो|रेश्यो|अनुपात)/gu, // Hindi/Marathi "sex ratio"
];

// Clearly adult terms in other scripts (loanwords for "sex" / "porn"). Words
// that are only prefixes of ordinary words are excluded by the boundaries
// (e.g. Bengali সেক্সপিয়র, "Shakespeare", is NOT matched).
export const OFF_LIMITS_INDIC: readonly RegExp[] = [
  indic('सेक्सी?|पोर्न|पॉर्न|पोर्नोग्राफी|पॉर्नोग्राफी'), // Hindi, Marathi
  indic('সেক্স|পোর্ন|পর্ন|পর্নোগ্রাফি'), // Bengali
  indic('సెక్స్|పోర్న్|పోర్నోగ్రఫీ'), // Telugu
  indic('செக்ஸ்'), // Tamil
];
