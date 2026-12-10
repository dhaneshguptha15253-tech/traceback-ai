const { generateStructuredJson } = require('../services/aiProvider');

const COLOR_WORDS = [
  'black', 'white', 'silver', 'gray', 'grey', 'blue', 'navy', 'red', 'crimson',
  'green', 'olive', 'brown', 'tan', 'beige', 'gold', 'pink', 'purple', 'orange', 'yellow',
];

const MATERIAL_WORDS = [
  'leather', 'faux leather', 'metal', 'aluminum', 'steel', 'plastic', 'silicone',
  'canvas', 'nylon', 'fabric', 'cotton', 'glass', 'wood', 'rubber', 'titanium',
];

const BRAND_WORDS = [
  'apple', 'samsung', 'sony', 'bose', 'jbl', 'nike', 'adidas', 'hydro flask',
  'stanley', 'dell', 'hp', 'lenovo', 'asus', 'fossil', 'coach', 'tommy hilfiger',
  'bellroy', 'samsonite', 'jansport', 'north face', 'ray-ban', 'casio', 'seiko', 'anker',
];

const OBJECT_PATTERNS = [
  { pattern: /\b(wallet|billfold|cardholder|purse)\b/i, type: 'wallet' },
  { pattern: /\b(phone|iphone|smartphone|android|galaxy|pixel)\b/i, type: 'smartphone' },
  { pattern: /\b(laptop|macbook|notebook|thinkpad|chromebook)\b/i, type: 'laptop' },
  { pattern: /\b(airpods|earbuds|headphones|earphones|headset)\b/i, type: 'headphones' },
  { pattern: /\b(keys|keychain|key fob|lanyard)\b/i, type: 'keys' },
  { pattern: /\b(backpack|bag|satchel|tote|duffel)\b/i, type: 'bag' },
  { pattern: /\b(watch|smartwatch|fitbit)\b/i, type: 'watch' },
  { pattern: /\b(bottle|flask|tumbler|thermos)\b/i, type: 'water bottle' },
  { pattern: /\b(glasses|sunglasses|eyewear|spectacles)\b/i, type: 'eyewear' },
  { pattern: /\b(id card|student id|passport|badge|license)\b/i, type: 'id card' },
  { pattern: /\b(charger|adapter|power bank|cable)\b/i, type: 'electronics accessory' },
  { pattern: /\b(umbrella)\b/i, type: 'umbrella' },
  { pattern: /\b(tablet|ipad)\b/i, type: 'tablet' },
];

function inferObjectType(text, fallbackCategory) {
  for (const entry of OBJECT_PATTERNS) {
    if (entry.pattern.test(text)) return entry.type;
  }
  return (fallbackCategory || 'personal item').toLowerCase();
}

function extractMatches(text, dictionary) {
  const lower = text.toLowerCase();
  return dictionary.filter((word) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower));
}

function deterministicAnalyze(input) {
  const combined = [
    input.title,
    input.description,
    input.color,
    input.brand,
    input.distinctiveFeatures,
  ]
    .filter(Boolean)
    .join(' ');

  const objectType = inferObjectType(combined, input.category);
  const colors = extractMatches(combined, COLOR_WORDS);
  const primaryColour = (input.color || colors[0] || 'unspecified').toLowerCase();
  const materials = extractMatches(combined, MATERIAL_WORDS);
  const brands = extractMatches(combined, BRAND_WORDS);
  const resolvedBrand = input.brand || brands[0] || 'unbranded/unknown';

  const visibleFeatures = [];
  if (resolvedBrand !== 'unbranded/unknown') visibleFeatures.push(`${resolvedBrand} branding`);
  if (colors.length > 1) visibleFeatures.push(`${colors.slice(0, 2).join(' and ')} finish`);
  if (/logo|emblem|badge/i.test(combined)) visibleFeatures.push('visible logo/emblem');
  if (/zipper|clasp|buckle|strap|button/i.test(combined)) visibleFeatures.push('hardware fastener');
  if (/sticker|decal|patch/i.test(combined)) visibleFeatures.push('exterior sticker/decal');
  if (/case|sleeve|cover/i.test(combined)) visibleFeatures.push('protective case/cover');

  const distinctiveFeatures = [];
  if (input.distinctiveFeatures) {
    input.distinctiveFeatures
      .split(/[,;.]/)
      .map((s) => s.trim())
      .filter((s) => s.length > 2)
      .forEach((f) => distinctiveFeatures.push(f));
  }
  const featureMatches = combined.match(/\b(scratch|scuff|dent|crack|initials|engraving|tag|charm|sticker|frayed|chipped)\b[^.,;]*/gi);
  if (featureMatches) {
    for (const fm of featureMatches) {
      const cleaned = fm.trim();
      if (!distinctiveFeatures.some((d) => d.toLowerCase() === cleaned.toLowerCase())) {
        distinctiveFeatures.push(cleaned);
      }
    }
  }

  const additionalInfoNeeded = [];
  if (!input.imageBase64) additionalInfoNeeded.push('No photograph provided for visual verification');
  if (!input.brand && brands.length === 0) additionalInfoNeeded.push('Brand or manufacturer marking not specified');
  if (distinctiveFeatures.length === 0) additionalInfoNeeded.push('Unique wear marks, stickers, or distinguishing traits');

  const completenessSignals = [
    Boolean(objectType !== 'personal item'),
    Boolean(primaryColour !== 'unspecified'),
    Boolean(materials.length > 0),
    Boolean(distinctiveFeatures.length > 0),
    Boolean(input.imageBase64),
  ];
  const scoreBase = 0.55 + completenessSignals.filter(Boolean).length * 0.08;

  return {
    object_type: objectType,
    primary_colour: primaryColour,
    material: materials[0] || 'unspecified',
    brand: resolvedBrand,
    visible_features: visibleFeatures,
    distinctive_features: distinctiveFeatures,
    confidence: Number(Math.min(0.95, scoreBase).toFixed(2)),
    additional_information_needed: additionalInfoNeeded,
    summary: `Identified ${primaryColour !== 'unspecified' ? primaryColour + ' ' : ''}${
      materials[0] ? materials[0] + ' ' : ''
    }${objectType}${resolvedBrand !== 'unbranded/unknown' ? ` (${resolvedBrand})` : ''}.`,
  };
}

function validateDetectiveOutput(raw) {
  if (!raw || typeof raw !== 'object' || !raw.object_type) {
    throw new Error('Detective output missing required object_type');
  }
  return {
    object_type: String(raw.object_type).trim().toLowerCase(),
    primary_colour: String(raw.primary_colour || raw.primary_color || 'unspecified').trim().toLowerCase(),
    material: String(raw.material || 'unspecified').trim().toLowerCase(),
    brand: String(raw.brand || 'unbranded/unknown').trim(),
    visible_features: Array.isArray(raw.visible_features)
      ? raw.visible_features.map(String).filter(Boolean).slice(0, 8)
      : [],
    distinctive_features: Array.isArray(raw.distinctive_features)
      ? raw.distinctive_features.map(String).filter(Boolean).slice(0, 8)
      : [],
    confidence:
      typeof raw.confidence === 'number'
        ? Math.max(0.1, Math.min(0.99, Number(raw.confidence.toFixed(2))))
        : 0.75,
    additional_information_needed: Array.isArray(raw.additional_information_needed)
      ? raw.additional_information_needed.map(String).filter(Boolean).slice(0, 6)
      : [],
    summary: String(raw.summary || '').trim(),
  };
}

async function runDetectiveAgent(input) {
  const start = Date.now();
  const systemPrompt = [
    'You are the Detective Agent for TRACEBACK AI, an intelligent lost-and-found investigation system.',
    'Analyze the item report and optional photograph carefully.',
    'STRICT RULE: Never invent or hallucinate visual features that are not observable in the image or stated in the text.',
    'Return valid JSON matching this exact schema:',
    '{',
    '  "object_type": "string",',
    '  "primary_colour": "string",',
    '  "material": "string",',
    '  "brand": "string",',
    '  "visible_features": ["string"],',
    '  "distinctive_features": ["string"],',
    '  "confidence": 0.0,',
    '  "additional_information_needed": ["string"],',
    '  "summary": "concise 1-sentence factual summary"',
    '}',
  ].join('\n');

  const userPrompt = JSON.stringify({
    report_type: input.reportType || 'unknown',
    title: input.title,
    category: input.category,
    description: input.description,
    stated_color: input.color || '',
    stated_brand: input.brand || '',
    stated_distinctive_features: input.distinctiveFeatures || '',
    location: input.location || '',
    date: input.occurredAt || '',
    has_image: Boolean(input.imageBase64),
  });

  const aiResult = await generateStructuredJson({
    systemPrompt,
    userPrompt,
    image: input.imageBase64 || null,
    validate: validateDetectiveOutput,
  });

  if (aiResult.ok) {
    const attributes = aiResult.data;
    if (!attributes.summary) {
      attributes.summary = `Detected ${attributes.primary_colour} ${attributes.object_type} (${Math.round(
        attributes.confidence * 100
      )}% extraction confidence).`;
    }
    return {
      status: 'completed',
      providerUsed: `${aiResult.provider}:${aiResult.model}`,
      fallbackUsed: false,
      attributes,
      durationMs: Date.now() - start,
      providerErrors: aiResult.errors,
    };
  }

  // Deterministic fallback when no API key is configured or both providers fail
  const fallbackAttributes = deterministicAnalyze(input);
  return {
    status: 'fallback',
    providerUsed: 'deterministic-nlp',
    fallbackUsed: true,
    attributes: fallbackAttributes,
    durationMs: Date.now() - start,
    providerErrors: aiResult.errors,
  };
}

module.exports = {
  runDetectiveAgent,
  deterministicAnalyze,
  validateDetectiveOutput,
};
