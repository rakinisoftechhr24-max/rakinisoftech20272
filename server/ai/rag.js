import { randomUUID } from "node:crypto";
import { embedTexts } from "./providers.js";
import { read, mutate } from "./store.js";
import { tokenize } from "./classifier.js";

const VECTOR_DIM = 256;
const CHUNK_CHARS = 900;
const CHUNK_OVERLAP = 140;
const MAX_DOCUMENT_CHARS = 400000;
const MAX_PAGES = 400;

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

function splitSentences(text) {
  return text.match(/[^.!?]+[.!?]*\s*/g) || [text];
}

function chunkText(text) {
  const sentences = splitSentences(text.replace(/\s+/g, " ").trim());
  const chunks = [];
  let buffer = "";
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

export function chunkPages(pages) {
  const chunks = [];
  pages.forEach((page, pageIndex) => {
    for (const text of chunkText(page.text)) {
      chunks.push({ page: page.number || pageIndex + 1, text });
    }
  });
  return chunks;
}

export async function ingestDocument({ collegeId, userId, title, sourceType = "text", pages, shared = false }) {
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
  const total = pages.reduce((sum, page) => sum + page.text.length, 0);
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

  const providerVectors = await embedTexts(chunks.map((chunk) => chunk.text));
  const record = {
    id: randomUUID(),
    collegeId,
    userId,
    title: String(title || "Untitled document").slice(0, 200),
    sourceType,
    shared: Boolean(shared),
    pages: pages.length,
    createdAt: new Date().toISOString(),
    chunks: chunks.map((chunk, index) => ({
      id: `${index + 1}`,
      page: chunk.page,
      text: chunk.text,
      terms: tokenize(chunk.text),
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
    shared: document.shared,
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

export async function searchDocuments(identity, query, { limit = 4, minScore = 0.15 } = {}) {
  const documents = await read((data) => data.documents.filter((document) => visibleTo(document, identity)));
  if (documents.length === 0) return [];

  const candidates = [];
  for (const document of documents) {
    for (const chunk of document.chunks) {
      candidates.push({ document, chunk });
    }
  }

  const queryTerms = tokenize(query);
  if (queryTerms.length === 0) return [];
  const lexical = bm25Scores(candidates.map((entry) => entry.chunk), queryTerms);
  const maxLexical = Math.max(...lexical, 0) || 1;

  const [providerVector] = (await embedTexts([query])) || [];
  const localVector = embedLocal(query);

  const scored = candidates.map((entry, index) => {
    const vector = entry.chunk.vectorSource === "provider" && providerVector ? providerVector : localVector;
    const semantic = Math.max(0, cosine(vector, entry.chunk.vector));
    const score = 0.55 * (lexical[index] / maxLexical) + 0.45 * semantic;
    return { ...entry, score };
  });

  return scored
    .filter((entry) => entry.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => ({
      documentId: entry.document.id,
      title: entry.document.title,
      page: entry.chunk.page,
      text: entry.chunk.text,
      score: Number(entry.score.toFixed(3)),
      citation: `[source: ${entry.document.title}, page ${entry.chunk.page}]`,
    }));
}

export async function documentCount(identity) {
  return read((data) => data.documents.filter((document) => visibleTo(document, identity)).length);
}
