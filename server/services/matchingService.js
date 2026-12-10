const DEFAULT_WEIGHTS = {
  objectCategory: 0.20,
  color: 0.15,
  distinctiveFeatures: 0.25,
  description: 0.20,
  location: 0.10,
  date: 0.10,
};

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'in', 'on', 'at', 'of', 'with', 'to', 'from',
  'near', 'by', 'it', 'is', 'was', 'my', 'has', 'have', 'had', 'item', 'lost', 'found',
]);

const SYNONYMS = {
  billfold: 'wallet',
  cardholder: 'wallet',
  purse: 'wallet',
  iphone: 'smartphone',
  phone: 'smartphone',
  mobile: 'smartphone',
  macbook: 'laptop',
  notebook: 'laptop',
  airpods: 'earbuds',
  earphones: 'earbuds',
  headphones: 'earbuds',
  grey: 'gray',
  charcoal: 'black',
  dark: 'black',
  crimson: 'red',
  navy: 'blue',
  metallic: 'silver',
  chrome: 'silver',
  tumbler: 'bottle',
  flask: 'bottle',
  rucksack: 'backpack',
  bag: 'backpack',
  spectacles: 'glasses',
  eyewear: 'glasses',
};

const CAMPUS_ZONES = [
  ['library', 'reading room', 'study hall', 'archive', 'media center'],
  ['engineering', 'cs block', 'computer lab', 'science building', 'tech hub'],
  ['student union', 'cafeteria', 'canteen', 'dining hall', 'food court', 'commons'],
  ['gym', 'sports complex', 'stadium', 'auditorium', 'recreation'],
  ['dorm', 'hostel', 'residence', 'quad', 'courtyard'],
  ['main gate', 'parking', 'bus stop', 'shuttle', 'transit'],
];

function tokenize(text) {
  if (!text || typeof text !== 'string') return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((w) => SYNONYMS[w] || w)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

function jaccardSimilarity(tokensA, tokensB) {
  if (!tokensA.length && !tokensB.length) return 0;
  if (!tokensA.length || !tokensB.length) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

function normalizeWeights(customWeights) {
  const merged = { ...DEFAULT_WEIGHTS, ...(customWeights || {}) };
  const total = Object.values(merged).reduce((acc, v) => acc + (Number(v) || 0), 0);
  if (total <= 0) return { ...DEFAULT_WEIGHTS };
  const normalized = {};
  for (const [k, v] of Object.entries(merged)) {
    normalized[k] = Number(((Number(v) || 0) / total).toFixed(4));
  }
  return normalized;
}

function scoreObjectAndCategory(lost, found, lostAttr, foundAttr) {
  const catLost = (lost.category || '').toLowerCase().trim();
  const catFound = (found.category || '').toLowerCase().trim();
  const typeLost = (lostAttr?.object_type || '').toLowerCase().trim();
  const typeFound = (foundAttr?.object_type || '').toLowerCase().trim();

  let score = 0;
  if (typeLost && typeFound && (typeLost === typeFound || typeLost.includes(typeFound) || typeFound.includes(typeLost))) {
    score += 0.65;
  } else {
    const titleSim = jaccardSimilarity(tokenize(lost.title), tokenize(found.title));
    score += titleSim * 0.65;
  }

  if (catLost && catFound && catLost === catFound) {
    score += 0.35;
  }

  return Math.min(1, score);
}

function scoreColor(lost, found, lostAttr, foundAttr) {
  const c1 = tokenize(lost.color || lostAttr?.primary_color || '');
  const c2 = tokenize(found.color || foundAttr?.primary_color || '');
  if (!c1.length || !c2.length) return 0.4; // neutral when unspecified
  if (c1.some((t) => c2.includes(t))) return 1.0;
  return 0.0;
}

function scoreDistinctiveFeatures(lost, found, lostAttr, foundAttr) {
  const f1 = [
    lost.distinctive_features || '',
    lost.brand || '',
    ...(lostAttr?.distinctive_features || []),
    ...(lostAttr?.visible_features || []),
  ].join(' ');
  const f2 = [
    found.distinctive_features || '',
    found.brand || '',
    ...(foundAttr?.distinctive_features || []),
    ...(foundAttr?.visible_features || []),
  ].join(' ');

  const t1 = tokenize(f1);
  const t2 = tokenize(f2);
  if (!t1.length || !t2.length) return 0.25;
  const sim = jaccardSimilarity(t1, t2);
  // Boost slightly if exact brand matches
  const brandBoost =
    lost.brand &&
    found.brand &&
    lost.brand.toLowerCase() !== 'unknown' &&
    lost.brand.toLowerCase() === found.brand.toLowerCase()
      ? 0.25
      : 0;
  return Math.min(1, sim * 1.4 + brandBoost);
}

function scoreDescription(lost, found) {
  const t1 = tokenize(`${lost.title} ${lost.description}`);
  const t2 = tokenize(`${found.title} ${found.description}`);
  const sim = jaccardSimilarity(t1, t2);
  return Math.min(1, sim * 1.6);
}

function scoreLocation(locLost, locFound) {
  const a = (locLost || '').toLowerCase().trim();
  const b = (locFound || '').toLowerCase().trim();
  if (!a || !b) return 0.3;
  if (a === b) return 1.0;

  const tA = tokenize(a);
  const tB = tokenize(b);
  const directOverlap = jaccardSimilarity(tA, tB);
  if (directOverlap >= 0.4) return Math.min(1, 0.7 + directOverlap * 0.3);

  for (const zone of CAMPUS_ZONES) {
    const inA = zone.some((kw) => a.includes(kw));
    const inB = zone.some((kw) => b.includes(kw));
    if (inA && inB) return 0.82;
  }

  return Math.max(0.2, directOverlap * 0.6);
}

function scoreDateProximity(lostDateStr, foundDateStr) {
  const lostTime = Date.parse(lostDateStr);
  const foundTime = Date.parse(foundDateStr);
  if (Number.isNaN(lostTime) || Number.isNaN(foundTime)) {
    return { score: 0.4, conflict: null };
  }

  const diffDays = (foundTime - lostTime) / (1000 * 60 * 60 * 24);
  if (diffDays < -1.5) {
    return {
      score: 0.1,
      conflict: `Found date (${foundDateStr.slice(0, 10)}) precedes reported loss date (${lostDateStr.slice(0, 10)})`,
    };
  }
  const absDays = Math.abs(diffDays);
  if (absDays <= 1) return { score: 1.0, conflict: null };
  if (absDays <= 3) return { score: 0.85, conflict: null };
  if (absDays <= 7) return { score: 0.65, conflict: null };
  if (absDays <= 14) return { score: 0.4, conflict: null };
  return { score: 0.15, conflict: `Reports are ${Math.round(absDays)} days apart` };
}

function computePairSimilarity(lost, found, lostAttr = null, foundAttr = null, customWeights = null) {
  const weights = normalizeWeights(customWeights);

  const objCatScore = scoreObjectAndCategory(lost, found, lostAttr, foundAttr);
  const colorScore = scoreColor(lost, found, lostAttr, foundAttr);
  const featureScore = scoreDistinctiveFeatures(lost, found, lostAttr, foundAttr);
  const descScore = scoreDescription(lost, found);
  const locationScore = scoreLocation(lost.location, found.location);
  const dateEval = scoreDateProximity(lost.occurred_at, found.occurred_at);

  const weightedTotal =
    objCatScore * weights.objectCategory +
    colorScore * weights.color +
    featureScore * weights.distinctiveFeatures +
    descScore * weights.description +
    locationScore * weights.location +
    dateEval.score * weights.date;

  const similarityScore = Number((weightedTotal * 100).toFixed(1));

  const matchingCharacteristics = [];
  const conflictingCharacteristics = [];

  if (objCatScore >= 0.7) {
    matchingCharacteristics.push(
      `Matching item type/category (${lostAttr?.object_type || lost.category})`
    );
  } else if (objCatScore < 0.35) {
    conflictingCharacteristics.push(
      `Category or object type difference (${lost.category} vs ${found.category})`
    );
  }

  if (colorScore >= 0.8) {
    matchingCharacteristics.push(
      `Consistent primary colour (${lost.color || lostAttr?.primary_color || 'matched'})`
    );
  } else if (colorScore === 0) {
    conflictingCharacteristics.push(
      `Colour mismatch (${lost.color || lostAttr?.primary_color} vs ${found.color || foundAttr?.primary_color})`
    );
  }

  const brandA = (lost.brand || lostAttr?.brand || '').trim();
  const brandB = (found.brand || foundAttr?.brand || '').trim();
  if (
    brandA &&
    brandB &&
    brandA.toLowerCase() !== 'unbranded/unknown' &&
    brandB.toLowerCase() !== 'unbranded/unknown'
  ) {
    if (brandA.toLowerCase() === brandB.toLowerCase()) {
      matchingCharacteristics.push(`Same brand (${brandA})`);
    } else {
      conflictingCharacteristics.push(`Brand discrepancy (${brandA} vs ${brandB})`);
    }
  }

  if (featureScore >= 0.45) {
    matchingCharacteristics.push('Overlapping distinctive or visual markings');
  }

  if (locationScore >= 0.75) {
    matchingCharacteristics.push(`Close campus location (${lost.location} / ${found.location})`);
  }

  if (dateEval.score >= 0.8) {
    matchingCharacteristics.push('Timeline consistent (found shortly after reported loss)');
  }
  if (dateEval.conflict) {
    conflictingCharacteristics.push(dateEval.conflict);
  }

  return {
    similarityScore,
    weights,
    scoreBreakdown: {
      objectCategory: Math.round(objCatScore * 100),
      color: Math.round(colorScore * 100),
      distinctiveFeatures: Math.round(featureScore * 100),
      description: Math.round(descScore * 100),
      location: Math.round(locationScore * 100),
      date: Math.round(dateEval.score * 100),
    },
    matchingCharacteristics,
    conflictingCharacteristics,
  };
}

module.exports = {
  DEFAULT_WEIGHTS,
  normalizeWeights,
  computePairSimilarity,
  tokenize,
};
