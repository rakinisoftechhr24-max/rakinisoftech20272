import { randomUUID, createHash } from "node:crypto";
import { embedTexts } from "./providers.js";
import { read, mutate } from "./store.js";
import { tokenize } from "./classifier.js";
import { pickLanguage } from "./lang/pick.js";

const VECTOR_DIM = 256;
const CHUNK_CHARS = 900;
const CHUNK_OVERLAP = 140;
const MAX_DOCUMENT_CHARS = 400000;
const MAX_PAGES = 400;
const RRF_K = 60;
const DEFAULT_DIVERSITY = 0.7;

function hashToken(token) {
  let hash = 2166136261;
  for (let index = 0; index < token.length; index += 1) {
    hash ^= token.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % VECTOR_DIM;
}

export function embedLocal(text) {
  const vector = new Float32Array(VECTOR_DIM);
  const tokens = tokenize(text);
  tokens.forEach((token, index) => {
    vector[hashToken(token)] += 1;
    if (index > 0) vector[hashToken(`${tokens[index - 1]}_${token}`)] += 0.5;
  });
  let norm = 0;
  for (const value of vector) norm += value * value;
  norm = Math.sqrt(norm) || 1;
  for (let index = 0; index < vector.length; index += 1) vector[index] /= norm;
  return Array.from(vector);
}

function cosine(a, b) {
  let dot = 0;
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) dot += a[index] * b[index];
  return dot;
}

// The danda ends a sentence in Devanagari and Bengali, so it is a boundary too.
function splitSentences(text) {
  return text.match(/[^.!?\u0964\u0965]+[.!?\u0964\u0965]*\s*/g) || [text];
}

function chunkText(text, { heading } = {}) {
  const sentences = splitSentences(text.replace(/\s+/g, " ").trim());
  const chunks = [];
  let buffer = heading ? `${heading}. ` : "";
  for (const sentence of sentences) {
    if (buffer.length + sentence.length > CHUNK_CHARS && buffer.length > 0) {
      chunks.push(buffer.trim());
      buffer = buffer.slice(-CHUNK_OVERLAP);
    }
    buffer += sentence;
  }
  if (buffer.trim()) chunks.push(buffer.trim());
  return chunks.filter((chunk) => chunk.length > 40);
}

// A page may carry a heading (DOCX/PPTX/Markdown extractors set one). Chunks inherit
// it so citations can point at a section and retrieval can match section titles.
export function chunkPages(pages) {
  const chunks = [];
  pages.forEach((page, pageIndex) => {
    const number = page.number || pageIndex + 1;
    const heading = page.heading ? String(page.heading).trim().slice(0, 160) : null;
    for (const text of chunkText(page.text, { heading })) {
      chunks.push({ page: number, text, section: heading });
    }
  });
  return chunks;
}

function checksum(pages) {
  const hash = createHash("sha256");
  for (const page of pages) hash.update(`${page.number || ""}\u0000${page.text}\u0000`);
  return hash.digest("hex").slice(0, 32);
}

// Which language a document is written in, read from the first few thousand
// characters. Latin script defaults to English; the Indic ranges name themselves.
function detectDocumentLanguage(pages) {
  const sample = pages.map((page) => String(page.text || "")).join(" ").slice(0, 4000);
  const picked = pickLanguage(sample);
  return { language: picked.language || "en", script: picked.script || "Latin" };
}

export async function ingestDocument({ collegeId, userId, title, sourceType = "text", pages, shared = false, metadata = {} }) {
  if (!Array.isArray(pages) || pages.length === 0) {
    const error = new Error("The document has no readable text.");
    error.statusCode = 400;
    throw error;
  }
  if (pages.length > MAX_PAGES) {
    const error = new Error(`Documents are limited to ${MAX_PAGES} pages.`);
    error.statusCode = 413;
    throw error;
  }
  const total = pages.reduce((sum, page) => sum + String(page.text || "").length, 0);
  if (total > MAX_DOCUMENT_CHARS) {
    const error = new Error("The extracted text is too large (400,000 characters maximum).");
    error.statusCode = 413;
    throw error;
  }

  const chunks = chunkPages(pages);
  if (chunks.length === 0) {
    const error = new Error("No usable text was found in the document.");
    error.statusCode = 422;
    throw error;
  }

  const detected = detectDocumentLanguage(pages);
  const providerVectors = await embedTexts(chunks.map((chunk) => chunk.text));
  const record = {
    id: randomUUID(),
    collegeId,
    userId,
    title: String(title || "Untitled document").slice(0, 200),
    sourceType,
    shared: Boolean(shared),
    pages: pages.length,
    words: pages.reduce((sum, page) => sum + String(page.text || "").split(/\s+/).filter(Boolean).length, 0),
    checksum: checksum(pages),
    metadata: {
      subject: metadata.subject || null,
      level: metadata.level || null,
      // The document's own script decides its language when the uploader did not say,
      // so an uploaded Marathi chapter is indexed and cited as Marathi.
      language: metadata.language || detected.language,
      script: metadata.language ? null : detected.script,
      tags: Array.isArray(metadata.tags) ? metadata.tags.slice(0, 12).map((tag) => String(tag).slice(0, 40)) : [],
      extractor: metadata.extractor || sourceType,
      ocrConfidence: typeof metadata.ocrConfidence === "number" ? metadata.ocrConfidence : null,
      ocrPages: Number.isFinite(metadata.ocrPages) ? metadata.ocrPages : 0,
      scanned: Boolean(metadata.scanned),
      lowConfidence: Boolean(metadata.lowConfidence),
      notes: typeof metadata.notes === "string" ? metadata.notes.slice(0, 400) : null,
    },
    createdAt: new Date().toISOString(),
    chunks: chunks.map((chunk, index) => ({
      id: `${index + 1}`,
      page: chunk.page,
      section: chunk.section,
      ordinal: index,
      text: chunk.text,
      terms: tokenize(`${chunk.section || ""} ${chunk.text}`),
      vector: providerVectors ? providerVectors[index] : embedLocal(chunk.text),
      vectorSource: providerVectors ? "provider" : "local",
    })),
  };

  await mutate((data) => {
    data.documents.push(record);
  });

  return documentSummary(record);
}

export function documentSummary(document) {
  return {
    id: document.id,
    title: document.title,
    sourceType: document.sourceType,
    pages: document.pages,
    chunks: document.chunks.length,
    words: document.words || null,
    shared: document.shared,
    metadata: document.metadata || {},
    sections: [...new Set(document.chunks.map((chunk) => chunk.section).filter(Boolean))].slice(0, 40),
    createdAt: document.createdAt,
    embeddings: document.chunks[0]?.vectorSource || "local",
  };
}

function visibleTo(document, { collegeId, userId }) {
  return document.collegeId === collegeId && (document.userId === userId || document.shared);
}

export async function listDocuments(identity) {
  return read((data) => data.documents
    .filter((document) => visibleTo(document, identity))
    .map(documentSummary)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}

export async function getDocument(identity, id) {
  return read((data) => {
    const document = data.documents.find((entry) => entry.id === id && visibleTo(entry, identity));
    if (!document) return null;
    return {
      ...documentSummary(document),
      // Practice generation and the chapter picker need the stored chunks, not just
      // the preview lines.
      chunks: document.chunks,
      chunkPreview: document.chunks.slice(0, 3).map(({ page, section, text }) => ({ page, section, text: text.slice(0, 240) })),
    };
  });
}

export async function deleteDocument(identity, id) {
  return mutate((data) => {
    const index = data.documents.findIndex((document) => document.id === id && visibleTo(document, identity));
    if (index === -1) {
      const error = new Error("Document not found.");
      error.statusCode = 404;
      throw error;
    }
    data.documents.splice(index, 1);
    return { deleted: id };
  });
}

function bm25Scores(chunks, queryTerms) {
  const k1 = 1.4;
  const b = 0.72;
  const lengths = chunks.map((chunk) => chunk.terms.length);
  const average = lengths.reduce((sum, value) => sum + value, 0) / Math.max(lengths.length, 1) || 1;
  const documentFrequency = new Map();
  for (const term of new Set(queryTerms)) {
    documentFrequency.set(term, chunks.filter((chunk) => chunk.terms.includes(term)).length);
  }
  return chunks.map((chunk, index) => {
    let score = 0;
    for (const term of new Set(queryTerms)) {
      const frequency = chunk.terms.filter((token) => token === term).length;
      if (frequency === 0) continue;
      const df = documentFrequency.get(term) || 0;
      const idf = Math.log(1 + (chunks.length - df + 0.5) / (df + 0.5));
      score += idf * ((frequency * (k1 + 1)) / (frequency + k1 * (1 - b + b * (lengths[index] / average))));
    }
    return score;
  });
}

function rankPositions(scores) {
  const order = scores
    .map((score, index) => ({ score, index }))
    .sort((a, b) => b.score - a.score);
  const ranks = new Array(scores.length).fill(scores.length);
  order.forEach((entry, position) => { ranks[entry.index] = position; });
  return ranks;
}

// Reciprocal rank fusion combines lexical and semantic results by rank rather than
// raw score, so one long BM25 outlier cannot swamp a strong semantic match.
export function reciprocalRankFusion(lexical, semantic) {
  const lexicalRanks = rankPositions(lexical);
  const semanticRanks = rankPositions(semantic);
  return lexical.map((_value, index) => 1 / (RRF_K + lexicalRanks[index] + 1) + 1 / (RRF_K + semanticRanks[index] + 1));
}

// Maximal marginal relevance keeps the best passage, then prefers passages that add
// new content, so four near-duplicate chunks do not fill every citation slot.
export function maximalMarginalRelevance(candidates, limit, lambda = DEFAULT_DIVERSITY) {
  const selected = [];
  const remaining = [...candidates];
  while (selected.length < limit && remaining.length > 0) {
    let bestIndex = 0;
    let bestScore = -Infinity;
    remaining.forEach((candidate, index) => {
      const redundancy = selected.reduce((worst, chosen) => Math.max(worst, cosine(candidate.chunk.vector, chosen.chunk.vector)), 0);
      const value = lambda * candidate.fused - (1 - lambda) * redundancy;
      if (value > bestScore) {
        bestScore = value;
        bestIndex = index;
      }
    });
    selected.push(remaining[bestIndex]);
    remaining.splice(bestIndex, 1);
  }
  return selected;
}

export async function searchDocuments(identity, query, { limit = 4, minScore = 0.15, diversity = DEFAULT_DIVERSITY, documentId = null, section = null } = {}) {
  const documents = await read((data) => data.documents
    .filter((document) => visibleTo(document, identity))
    .filter((document) => !documentId || document.id === documentId));
  if (documents.length === 0) return [];

  const candidates = [];
  for (const document of documents) {
    for (const chunk of document.chunks) {
      if (section && chunk.section && chunk.section.toLowerCase() !== String(section).toLowerCase()) continue;
      candidates.push({ document, chunk });
    }
  }
  if (candidates.length === 0) return [];

  const queryTerms = tokenize(query);
  if (queryTerms.length === 0) return [];
  const lexical = bm25Scores(candidates.map((entry) => entry.chunk), queryTerms);

  const [providerVector] = (await embedTexts([query])) || [];
  const localVector = embedLocal(query);
  const semantic = candidates.map((entry) => {
    const vector = entry.chunk.vectorSource === "provider" && providerVector ? providerVector : localVector;
    return Math.max(0, cosine(vector, entry.chunk.vector));
  });

  const fused = reciprocalRankFusion(lexical, semantic);
  const maxFused = Math.max(...fused, 0) || 1;

  // Rank fusion always produces a best match, so relevance needs its own gate: a
  // passage must share at least one real query term, or clear a high semantic bar
  // when genuine provider embeddings are in use. Local hashed vectors are too noisy
  // to qualify on similarity alone.
  const scored = candidates.map((entry, index) => ({
    ...entry,
    fused: fused[index] / maxFused,
    lexical: lexical[index],
    semantic: semantic[index],
    relevant: lexical[index] > 0 || (entry.chunk.vectorSource === "provider" && semantic[index] >= 0.55),
  }));

  const shortlist = scored
    .filter((entry) => entry.relevant && entry.fused >= minScore)
    .sort((a, b) => b.fused - a.fused)
    .slice(0, Math.max(limit * 4, 12));

  const chosen = diversity >= 1
    ? shortlist.slice(0, limit)
    : maximalMarginalRelevance(shortlist, limit, diversity);

  return chosen.map((entry) => ({
    documentId: entry.document.id,
    title: entry.document.title,
    page: entry.chunk.page,
    section: entry.chunk.section || null,
    text: entry.chunk.text,
    score: Number(entry.fused.toFixed(3)),
    lexicalScore: Number(entry.lexical.toFixed(3)),
    semanticScore: Number(entry.semantic.toFixed(3)),
    citation: `[source: ${entry.document.title}, page ${entry.chunk.page}]`,
  }));
}

export async function documentCount(identity) {
  return read((data) => data.documents.filter((document) => visibleTo(document, identity)).length);
}

export async function documentStats(identity) {
  return read((data) => {
    const documents = data.documents.filter((document) => visibleTo(document, identity));
    return {
      documents: documents.length,
      chunks: documents.reduce((sum, document) => sum + document.chunks.length, 0),
      pages: documents.reduce((sum, document) => sum + document.pages, 0),
      byType: documents.reduce((counts, document) => {
        counts[document.sourceType] = (counts[document.sourceType] || 0) + 1;
        return counts;
      }, {}),
      providerVectors: documents.filter((document) => document.chunks[0]?.vectorSource === "provider").length,
    };
  });
}
