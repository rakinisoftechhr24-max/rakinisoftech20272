// Document upload jobs. Extraction (PDF, OCR, DOCX, PPTX, audio transcription) can
// take seconds, so the upload answers immediately with a job and the client polls it.
// The raw file is kept until the job succeeds, which is what makes retry real rather
// than a second upload.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { mutate, read } from "./store.js";
import { extractDocument, sourceTypeFor } from "./extractors/index.js";
import { ingestDocument } from "./rag.js";
import { aiConfig } from "./config.js";

const UPLOAD_DIR = process.env.AI_UPLOAD_DIR || path.join(process.cwd(), "server", "data", "ai", "uploads");

let queue = Promise.resolve();

function now() {
  return new Date().toISOString();
}

function jobView(job) {
  return {
    id: job.id,
    filename: job.filename,
    size: job.size,
    status: job.status,
    stage: job.stage,
    progress: job.progress,
    pages: job.pages || null,
    documentId: job.documentId || null,
    error: job.error || null,
    errorCode: job.errorCode || null,
    retryable: Boolean(job.retryable),
    attempts: job.attempts,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    detail: job.detail || null,
  };
}

async function update(jobId, patch) {
  return mutate((data) => {
    const job = (data.uploads || []).find((entry) => entry.id === jobId);
    if (!job) return null;
    Object.assign(job, patch, { updatedAt: now() });
    return jobView(job);
  });
}

async function runJob(jobId) {
  const job = await read((data) => (data.uploads || []).find((entry) => entry.id === jobId));
  if (!job) return;
  const identity = { userId: job.userId, collegeId: job.collegeId, role: job.role, name: job.name };
  await update(jobId, { status: "processing", stage: "extracting", progress: 15, attempts: job.attempts + 1, error: null, errorCode: null, retryable: false });
  try {
    const buffer = await readFile(path.join(UPLOAD_DIR, `${job.id}.bin`));
    const extraction = await extractDocument({
      buffer,
      sourceType: job.sourceType,
      filename: job.filename,
      mimeType: job.mimeType,
    });
    await update(jobId, { stage: "indexing", progress: 65, pages: extraction.pages.length });
    const document = await ingestDocument({
      collegeId: job.collegeId,
      userId: job.userId,
      title: job.title || job.filename,
      sourceType: extraction.sourceType,
      pages: extraction.pages,
      shared: job.shared,
      metadata: { ...(job.metadata || {}), ...(extraction.metadata || {}) },
    });
    await rm(path.join(UPLOAD_DIR, `${job.id}.bin`), { force: true });
    await update(jobId, {
      status: "done",
      stage: "done",
      progress: 100,
      documentId: document.id,
      detail: {
        pages: document.pages,
        words: document.words,
        sections: document.sections,
        extractor: document.metadata?.extractor || extraction.sourceType,
        ocrPages: document.metadata?.ocrPages || 0,
        lowConfidence: Boolean(document.metadata?.lowConfidence),
      },
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    await update(jobId, {
      status: "failed",
      stage: "failed",
      progress: 0,
      error: error.message || "The document could not be processed.",
      errorCode: error.code || String(statusCode),
      retryable: statusCode >= 500,
    });
  }
}

function enqueue(jobId) {
  queue = queue.then(() => runJob(jobId)).catch((error) => {
    console.error("Upload job failed to run.", error);
  });
  return queue;
}

export async function startUpload(identity, { buffer, filename, mimeType, sourceType, title, shared, metadata }) {
  if (!buffer?.length) {
    const error = new Error("The upload was empty. Choose a file and try again.");
    error.statusCode = 400;
    throw error;
  }
  const kind = sourceTypeFor({ sourceType, filename, mimeType });
  const limitMb = aiConfig.maxUploadMb[kind] || aiConfig.maxUploadMb.text || 5;
  if (buffer.byteLength > limitMb * 1024 * 1024) {
    const error = new Error(`${kind.toUpperCase()} uploads are limited to ${limitMb} MB.`);
    error.statusCode = 413;
    throw error;
  }
  const id = randomUUID();
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, `${id}.bin`), buffer);
  const job = {
    id,
    collegeId: identity.collegeId,
    userId: identity.userId,
    role: identity.role,
    name: identity.name,
    filename: String(filename || "upload").slice(0, 200),
    mimeType: String(mimeType || "").slice(0, 120),
    sourceType: kind,
    title: String(title || filename || "Untitled document").slice(0, 200),
    shared: Boolean(shared),
    metadata: metadata && typeof metadata === "object" ? metadata : {},
    size: buffer.byteLength,
    status: "queued",
    stage: "queued",
    progress: 5,
    attempts: 0,
    createdAt: now(),
    updatedAt: now(),
  };
  await mutate((data) => {
    if (!Array.isArray(data.uploads)) data.uploads = [];
    data.uploads.unshift(job);
    if (data.uploads.length > 300) data.uploads.length = 300;
  });
  enqueue(id);
  return jobView(job);
}

export async function getUploadJob(identity, jobId) {
  const job = await read((data) => (data.uploads || []).find((entry) => (
    entry.id === jobId && entry.collegeId === identity.collegeId && entry.userId === identity.userId
  )));
  if (!job) {
    const error = new Error("That upload does not exist.");
    error.statusCode = 404;
    throw error;
  }
  return jobView(job);
}

export async function listUploadJobs(identity) {
  return read((data) => (data.uploads || [])
    .filter((entry) => entry.collegeId === identity.collegeId && entry.userId === identity.userId)
    .slice(0, 25)
    .map(jobView));
}

export async function retryUploadJob(identity, jobId) {
  const job = await read((data) => (data.uploads || []).find((entry) => (
    entry.id === jobId && entry.collegeId === identity.collegeId && entry.userId === identity.userId
  )));
  if (!job) {
    const error = new Error("That upload does not exist.");
    error.statusCode = 404;
    throw error;
  }
  if (job.status === "done") {
    const error = new Error("That upload already succeeded.");
    error.statusCode = 409;
    throw error;
  }
  try {
    await readFile(path.join(UPLOAD_DIR, `${job.id}.bin`));
  } catch {
    const error = new Error("The original file is no longer on the server. Upload it again.");
    error.statusCode = 410;
    throw error;
  }
  await update(jobId, { status: "queued", stage: "queued", progress: 5, error: null, errorCode: null, retryable: false });
  enqueue(jobId);
  return getUploadJob(identity, jobId);
}

export async function cancelUploadJob(identity, jobId) {
  const job = await read((data) => (data.uploads || []).find((entry) => (
    entry.id === jobId && entry.collegeId === identity.collegeId && entry.userId === identity.userId
  )));
  if (!job) {
    const error = new Error("That upload does not exist.");
    error.statusCode = 404;
    throw error;
  }
  await rm(path.join(UPLOAD_DIR, `${job.id}.bin`), { force: true });
  await update(jobId, { status: "cancelled", stage: "cancelled", progress: 0, retryable: false });
  return getUploadJob(identity, jobId);
}
