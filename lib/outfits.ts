import type { ClosetItem, Wearer } from "@/lib/closet";

export type OutfitSlot = "top" | "bottom" | "dress" | "shoes" | "outer" | "accessory";

export type OutfitPiece = {
  slot: OutfitSlot;
  item: ClosetItem;
  alternates: ClosetItem[];
};

export type GeneratedOutfit = {
  pieces: OutfitPiece[];
  note: string;
};

export type OutfitGeneration = { ok: true; outfit: GeneratedOutfit } | { ok: false; reason: string };

const SLOT_FROM_LABEL: Record<string, OutfitSlot> = {
  shoe: "shoes",
  shoes: "shoes",
  footwear: "shoes",
  sneaker: "shoes",
  sneakers: "shoes",
  boot: "shoes",
  boots: "shoes",
  top: "top",
  tops: "top",
  shirt: "top",
  shirts: "top",
  "t-shirt": "top",
  "t-shirts": "top",
  tee: "top",
  tees: "top",
  blouse: "top",
  sweater: "top",
  hoodie: "top",
  bottom: "bottom",
  bottoms: "bottom",
  pant: "bottom",
  pants: "bottom",
  jean: "bottom",
  jeans: "bottom",
  skirt: "bottom",
  skirts: "bottom",
  shorts: "bottom",
  dress: "dress",
  dresses: "dress",
  jumpsuit: "dress",
  gown: "dress",
  outerwear: "outer",
  jacket: "outer",
  jackets: "outer",
  coat: "outer",
  coats: "outer",
  blazer: "outer",
  accessory: "accessory",
  accessories: "accessory",
  bag: "accessory",
  bags: "accessory",
  jewelry: "accessory",
  jewellery: "accessory",
  watch: "accessory",
  belt: "accessory",
  scarf: "accessory",
  hat: "accessory",
};

const STOP = new Set([
  "the",
  "and",
  "for",
  "with",
  "you",
  "your",
  "this",
  "that",
  "from",
  "are",
  "was",
  "were",
  "have",
  "has",
  "but",
  "not",
  "its",
  "into",
  "out",
  "off",
  "all",
  "any",
  "can",
  "just",
  "like",
  "look",
  "looking",
  "want",
  "need",
  "something",
  "outfit",
  "outfits",
  "wear",
  "wearing",
  "today",
  "tonight",
  "piece",
  "pieces",
  "style",
  "styled",
  "really",
  "very",
  "more",
  "than",
  "then",
  "when",
  "what",
  "last",
]);

const COLORS: { family: string; pattern: RegExp }[] = [
  { family: "neutral", pattern: /\b(black|white|grays?|greys?|navy|beige|cream|ivory|tan|khaki|browns?|camel|charcoal|sand|stone|ecru|oatmeal|taupe|neutrals?|off[\s-]?white|gold|silver|cognac|champagne|bronze)\b/i },
  { family: "blue", pattern: /\b(blues?|denim|indigo|cobalt|teal)\b/i },
  { family: "red", pattern: /\b(reds?|burgundy|wine|maroon|crimson)\b/i },
  { family: "green", pattern: /\b(greens?|olive|sage|emerald|mint)\b/i },
  { family: "pink", pattern: /\b(pinks?|blush|rose|fuchsia|magenta)\b/i },
  { family: "yellow", pattern: /\b(yellows?|mustard|lemon)\b/i },
  { family: "orange", pattern: /\b(oranges?|rust|coral|amber)\b/i },
  { family: "purple", pattern: /\b(purples?|lavender|plum|lilac|violet)\b/i },
];

type Scored = { item: ClosetItem; score: number; matched: boolean };

export function outfitSlot(item: ClosetItem): OutfitSlot | null {
  const category = label(item.category);
  const subcategory = label(item.subcategory);
  if (SLOT_FROM_LABEL[category]) return SLOT_FROM_LABEL[category];
  if (SLOT_FROM_LABEL[subcategory]) return SLOT_FROM_LABEL[subcategory];
  return slotFromText(slotText(item));
}

// The closet grid keeps a piece that is still being looked up. A retry marks it processing and
// a failed search can leave it there. Orders, returns, and sold pieces stay out.
export function inWardrobe(item: ClosetItem): boolean {
  return item.status !== "ordered" && item.status !== "shipped" && item.status !== "returned" && item.status !== "sold";
}

// The closet hides bundled colorways behind the parent. A child is worn on its own only when
// it is a different garment, or when the parent is a label with no type of its own.
export function wardrobePieces(items: ClosetItem[], wearer: Wearer): ClosetItem[] {
  const owned = items.filter((item) => item.belongs_to === wearer && inWardrobe(item) && !item.gift_hidden);
  const ownedIds = new Set(owned.map((item) => item.id));
  const children = new Map<string, ClosetItem[]>();
  for (const item of owned) {
    if (!item.bundle_parent_id) continue;
    const group = children.get(item.bundle_parent_id) ?? [];
    group.push(item);
    children.set(item.bundle_parent_id, group);
  }
  const pieces: ClosetItem[] = [];
  for (const item of owned) {
    if (item.bundle_parent_id) continue;
    const slot = outfitSlot(item);
    if (slot) pieces.push(item);
    for (const child of children.get(item.id) ?? []) {
      const childSlot = outfitSlot(child);
      if (!childSlot || (slot && childSlot === slot)) continue;
      pieces.push(child);
    }
  }
  for (const item of owned) {
    if (!item.bundle_parent_id || ownedIds.has(item.bundle_parent_id) || !outfitSlot(item)) continue;
    pieces.push(item);
  }
  return pieces;
}

export function generateOutfit(input: {
  items: ClosetItem[];
  wearer: Wearer;
  brief: string;
  today: string;
  seed: number;
}): OutfitGeneration {
  const pool = wardrobePieces(input.items, input.wearer);
  const brief = input.brief.slice(0, 4000);
  const tokens = briefTokens(brief);
  const rng = mulberry32(input.seed);
  const canDress = pool.some((item) => outfitSlot(item) === "dress");
  const canSeparates = pool.some((item) => outfitSlot(item) === "top") && pool.some((item) => outfitSlot(item) === "bottom");
  const dressAsked = mentionsDress(brief);
  const separatesAsked = mentionsSeparates(brief);
  let mode: "dress" | "separates" | null = null;
  if (dressAsked && !separatesAsked && canDress) mode = "dress";
  else if (separatesAsked && !dressAsked && canSeparates) mode = "separates";
  else if (canDress && canSeparates) mode = rng() < 0.35 ? "dress" : "separates";
  else if (canDress) mode = "dress";
  else if (canSeparates) mode = "separates";
  if (!mode) return { ok: false, reason: explainGap(input.items, input.wearer, pool) };

  const chosen: ClosetItem[] = [];
  const pieces: OutfitPiece[] = [];
  const take = (slot: OutfitSlot) => {
    const piece = pickSlot(slot, pool, chosen, brief, tokens, input.today, rng);
    if (!piece) return null;
    chosen.push(piece.item);
    pieces.push(piece);
    return piece;
  };

  if (mode === "dress") take("dress");
  else {
    take("top");
    take("bottom");
  }
  if (pieces.length === 0) return { ok: false, reason: explainGap(input.items, input.wearer, pool) };

  const outerAsked = wantsOuter(brief);
  if (outerAsked) take("outer");
  take("shoes");
  if (wantsExtra(brief)) {
    const extra = pickFitting("accessory", pool, chosen, brief, tokens, input.today, rng);
    if (extra) pieces.push(extra);
  }

  const missing: string[] = [];
  if (outerAsked && !pieces.some((piece) => piece.slot === "outer")) missing.push("No outer layer in the closet.");
  if (dressAsked && !canDress) missing.push("No dress in the closet.");
  return {
    ok: true,
    outfit: {
      pieces,
      note: outfitNote(pieces.map((piece) => piece.item), tokens, missing),
    },
  };
}

function explainGap(items: ClosetItem[], wearer: Wearer, pool: ClosetItem[]): string {
  const owned = items.filter((item) => item.belongs_to === wearer && inWardrobe(item));
  const visible = owned.filter((item) => !item.gift_hidden);
  if (visible.length === 0 && owned.some((item) => item.gift_hidden)) return "Hidden gifts stay out of outfits.";
  if (visible.length === 0) return `Nothing owned in ${wearer}'s closet yet.`;
  if (pool.length === 0) return "None of these pieces have a type yet. Set a category, or name what it is.";
  return "Need a top and a bottom, or a dress.";
}

function rankSlot(slot: OutfitSlot, pool: ClosetItem[], chosen: ClosetItem[], brief: string, tokens: string[], today: string): Scored[] {
  const used = new Set(chosen.map((item) => item.id));
  return pool
    .filter((item) => outfitSlot(item) === slot && !used.has(item.id))
    .map((item) => scoreItem(item, chosen, brief, tokens, today))
    .sort((a, b) => Number(b.matched) - Number(a.matched) || b.score - a.score || a.item.id.localeCompare(b.item.id));
}

function pickSlot(
  slot: OutfitSlot,
  pool: ClosetItem[],
  chosen: ClosetItem[],
  brief: string,
  tokens: string[],
  today: string,
  rng: () => number,
): OutfitPiece | null {
  return pieceFrom(slot, rankSlot(slot, pool, chosen, brief, tokens, today), rng);
}

function pickFitting(
  slot: OutfitSlot,
  pool: ClosetItem[],
  chosen: ClosetItem[],
  brief: string,
  tokens: string[],
  today: string,
  rng: () => number,
): OutfitPiece | null {
  const ranked = rankSlot(slot, pool, chosen, brief, tokens, today).filter(
    (row) => row.matched || chosen.every((other) => pairScore(row.item, other) >= 1),
  );
  return pieceFrom(slot, ranked, rng);
}

function pieceFrom(slot: OutfitSlot, ranked: Scored[], rng: () => number): OutfitPiece | null {
  const picked = choose(ranked, rng);
  if (!picked) return null;
  return {
    slot,
    item: picked.item,
    alternates: ranked.filter((row) => row.item.id !== picked.item.id).slice(0, 8).map((row) => row.item),
  };
}

function choose(ranked: Scored[], rng: () => number): Scored | null {
  if (ranked.length === 0) return null;
  const matching = ranked.filter((row) => row.matched);
  const top = (matching.length > 0 ? matching : ranked).slice(0, 4);
  if (top.length === 1 || top[0].score - top[1].score >= 6) return top[0];
  const weights = [6, 3, 2, 1];
  let roll = rng() * top.reduce((sum, _, index) => sum + weights[index], 0);
  for (let index = 0; index < top.length; index++) {
    roll -= weights[index];
    if (roll < 0) return top[index];
  }
  return top[top.length - 1];
}

function scoreItem(item: ClosetItem, chosen: ClosetItem[], brief: string, tokens: string[], today: string): Scored {
  const text = haystack(item);
  const hits = tokens.reduce((count, token) => count + (wordHit(text, token) ? 1 : 0), 0);
  const occasion = occasionHit(item, brief);
  const palette = chosen.length === 0 ? 0 : Math.min(...chosen.map((other) => pairScore(item, other)));
  const style = chosen.some((other) => sameStyle(item, other)) ? 7 : 0;
  return {
    item,
    matched: hits > 0 || occasion > 0,
    score: Math.min(24, hits * 8) + occasion + palette + style + freshness(item, today),
  };
}

function outfitNote(pieces: ClosetItem[], tokens: string[], missing: string[]): string {
  const hits = tokens.filter((token) => pieces.some((item) => wordHit(haystack(item), token))).slice(0, 3);
  const sentences = [hits.length > 0 ? `Matched ${phrase(hits)}.` : colorSentence(pieces)];
  if (hits.length > 0) sentences.push(colorSentence(pieces));
  sentences.push(...missing);
  return sentences.join(" ");
}

function colorSentence(pieces: ClosetItem[]): string {
  const known = pieces.filter((item) => colorFamilies(item).size > 0);
  if (known.length === 0) return "Paired what was available.";
  for (let index = 0; index < pieces.length; index++) {
    for (let next = index + 1; next < pieces.length; next++) {
      if (pairScore(pieces[index], pieces[next]) < 0) return "The closet didn't have a closer color match.";
    }
  }
  const chromatic = known.some((item) => [...colorFamilies(item)].some((family) => family !== "neutral"));
  return chromatic ? "Paired colors that sit together." : "Kept the colors neutral.";
}

function pairScore(a: ClosetItem, b: ClosetItem): number {
  const left = colorFamilies(a);
  const right = colorFamilies(b);
  if (left.size === 0 || right.size === 0) return 1;
  if (onlyNeutral(left) || onlyNeutral(right)) return 4;
  for (const family of left) {
    if (family !== "neutral" && right.has(family)) return 6;
  }
  return -8;
}

function colorFamilies(item: ClosetItem): Set<string> {
  const source = item.color?.trim() ? item.color : item.name;
  const found = new Set<string>();
  for (const entry of COLORS) {
    if (entry.pattern.test(source)) found.add(entry.family);
  }
  return found;
}

function onlyNeutral(families: Set<string>): boolean {
  return [...families].every((family) => family === "neutral");
}

function freshness(item: ClosetItem, today: string): number {
  const score = item.wear_count <= 0 ? 3 : item.wear_count === 1 ? 2 : item.wear_count === 2 ? 1 : 0;
  if (!item.last_worn_date) return score + 1;
  const days = daysBetween(item.last_worn_date, today);
  if (days == null) return score;
  if (days <= 0) return score - 5;
  if (days === 1) return score - 3;
  if (days <= 3) return score - 1;
  if (days >= 21) return score + 1;
  return score;
}

function occasionHit(item: ClosetItem, brief: string): number {
  const occasion = item.occasion?.trim().toLowerCase();
  if (!occasion || !brief.trim()) return 0;
  const phrase = occasion.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`(?:^|[^a-z0-9])${phrase}(?=$|[^a-z0-9])`, "i").test(brief) ? 6 : 0;
}

function sameStyle(a: ClosetItem, b: ClosetItem): boolean {
  const left = a.style_id?.trim().toLowerCase();
  const right = b.style_id?.trim().toLowerCase();
  return Boolean(left && right && left === right);
}

const DRESS_LEAD_IN = new Set([
  "please",
  "just",
  "lets",
  "let's",
  "dont",
  "don't",
  "to",
  "and",
  "or",
  "but",
  "so",
  "then",
  "also",
  "always",
  "never",
  "how",
  "when",
  "before",
  "after",
  "while",
  "gonna",
  "going",
  "need",
  "needs",
  "needed",
  "want",
  "wants",
  "wanted",
  "have",
  "has",
  "had",
  "should",
  "must",
  "can",
  "could",
  "will",
  "would",
  "gotta",
]);

function mentionsDress(brief: string): boolean {
  const garment = brief
    .replace(/\bdress shirts?\b/gi, " ")
    .replace(/\bdress shoes?\b/gi, " ")
    .replace(/\bdress codes?\b/gi, " ")
    .replace(/\bdress(?:ed|ing)\b/gi, " ")
    .replace(/\bdress\s+(?:up|warm|down)\b/gi, " ")
    .replace(/\bdress\s+for\b/gi, (match, offset: number, source: string) => (wordBefore(source.slice(0, offset)) ? match : " "));
  return /\b(dress(?:es)?|jumpsuits?|rompers?|gowns?|playsuits?)\b/i.test(garment);
}

function wordBefore(before: string): boolean {
  const word = before.trim().match(/[a-z0-9']+$/i)?.[0]?.toLowerCase();
  return Boolean(word && !DRESS_LEAD_IN.has(word));
}

function mentionsSeparates(brief: string): boolean {
  const text = brief.replace(/\bshirts?\s+dress(?:es)?\b/gi, " ");
  return /\b(shirts?|tees?|t-shirts?|blouses?|pants|jeans|trousers|chinos?|skirts?|shorts)\b/i.test(text);
}

function wantsOuter(brief: string): boolean {
  return /\b(jackets?|coats?|blazers?|outerwear|cold|colder|winter|rain|rainy|snow|snowy|chilly|formal|wedding|gala|ceremony)\b/i.test(brief);
}

function wantsExtra(brief: string): boolean {
  return /\b(jewel(?:ry|lery)?|necklaces?|bracelets?|earrings?|watch(?:es)?|bags?|belts?|scar(?:f|ves)|hats?|sunglasses|formal|wedding|date|party|event|evening|gala|dinner|cocktail|ceremony)\b/i.test(brief);
}

function briefTokens(value: string): string[] {
  const words = value.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const unique: string[] = [];
  for (const word of words) {
    if (word.length < 3 || STOP.has(word) || unique.includes(word)) continue;
    unique.push(word);
    if (unique.length === 40) break;
  }
  return unique;
}

function haystack(item: ClosetItem): string {
  return [item.name, item.brand, item.category, item.subcategory, item.color, item.material, item.occasion, item.style_id, item.notes, item.tags.join(" ")]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function slotText(item: ClosetItem): string {
  return [item.category, item.subcategory, item.name, item.tags.join(" ")].filter(Boolean).join(" ").toLowerCase();
}

function slotFromText(text: string): OutfitSlot | null {
  if (/\b(bags?|purses?|handbags?|totes?|clutches|backpacks?|wallets?)\b/.test(text)) return "accessory";
  if (/\b(shoes?|sneakers?|trainers?|boots?|heels?|loafers?|sandals?|footwear|mules?|clogs?|slippers?|espadrilles?|pumps?|flats|oxfords)\b/.test(text)) return "shoes";
  if (/\b(jewel(?:ry|lery)?|necklaces?|bracelets?|earrings?|watch(?:es)?|belts?|scar(?:f|ves)|hats?|sunglasses|neckties?|bow ties?|cuffs?|cufflinks?)\b/.test(text)) return "accessory";
  if (/\b(jackets?|coats?|blazers?|parkas?|trench(?:es)?|windbreakers?|bombers?|overcoats?|outerwear)\b/.test(text)) return "outer";
  if (/\b(jumpsuits?|rompers?|gowns?|playsuits?)\b/.test(text)) return "dress";
  if (/\bshirt dress(?:es)?\b/.test(text)) return "dress";
  if (/\bdress shirts?\b/.test(text)) return "top";
  if (/\bdress(?:es)?\b/.test(text)) return "dress";
  if (/\b(pants|jeans|trousers|skirts?|shorts|chinos?|leggings|joggers?|culottes)\b/.test(text)) return "bottom";
  if (/\b(shirts?|tees?|t-shirts?|blouses?|sweaters?|hoodies?|tank tops?|tanks?|polos?|cardigans?|sweatshirts?|henleys?|tunics?|camisoles?|jerseys?|button-downs?|button downs?|oxfords?|knits?|flannels?|turtlenecks?|crewnecks?|overshirts?|pullovers?|tops?)\b/.test(text)) return "top";
  if (/\brings?\b/.test(text)) return "accessory";
  return null;
}

function wordHit(text: string, token: string): boolean {
  return new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text);
}

function phrase(words: string[]): string {
  if (words.length === 1) return words[0];
  if (words.length === 2) return `${words[0]} and ${words[1]}`;
  return `${words.slice(0, -1).join(", ")}, and ${words[words.length - 1]}`;
}

function label(value: string | null): string {
  return (value ?? "").trim().toLowerCase();
}

function daysBetween(from: string, to: string): number | null {
  const start = dayNumber(from);
  const end = dayNumber(to);
  if (start == null || end == null) return null;
  return end - start;
}

function dayNumber(day: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const utc = Date.UTC(year, month - 1, date);
  const check = new Date(utc);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== date) return null;
  return Math.floor(utc / 86400000);
}

function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = Math.imul(value ^ (value >>> 15), value | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
