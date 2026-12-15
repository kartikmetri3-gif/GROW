import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, type Part } from '@google/genai';
import type * as WebPushNS from 'web-push';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof WebPushNS;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB binary PDF limit
const VAPID_FILE = path.resolve(__dirname, '.vapid-keys.json');
const MAX_PUSH_JOBS = 300;
const MAX_TIMER_HORIZON_MS = 4 * 60 * 60 * 1000; // 4 hours max

function loadOrCreateVapidKeys(): { publicKey: string; privateKey: string } {
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (envPub && envPriv) {
    return { publicKey: envPub, privateKey: envPriv };
  }
  try {
    if (fs.existsSync(VAPID_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8')) as {
        publicKey?: string;
        privateKey?: string;
      };
      if (parsed.publicKey && parsed.privateKey) {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
      }
    }
  } catch {
    // Regenerate on corrupt file
  }
  const generated = webpush.generateVAPIDKeys();
  try {
    fs.writeFileSync(VAPID_FILE, JSON.stringify(generated, null, 2));
  } catch {
    // Non-fatal in read-only filesystem
  }
  return generated;
}

const vapidKeys = loadOrCreateVapidKeys();
webpush.setVapidDetails(
  'mailto:support@grow-study.app',
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

const scheduledPushJobs = new Map<string, NodeJS.Timeout>();

function scheduleSinglePushJob(
  jobId: string,
  subscription: WebPushNS.PushSubscription,
  fireAtMs: number,
  payload: { title: string; body: string; tag: string }
) {
  const existing = scheduledPushJobs.get(jobId);
  if (existing) {
    clearTimeout(existing);
    scheduledPushJobs.delete(jobId);
  }
  const delayMs = fireAtMs - Date.now();
  if (!Number.isFinite(delayMs) || delayMs <= 500 || delayMs > MAX_TIMER_HORIZON_MS) {
    return;
  }
  if (scheduledPushJobs.size >= MAX_PUSH_JOBS) {
    const oldestKey = scheduledPushJobs.keys().next().value;
    if (oldestKey) {
      clearTimeout(scheduledPushJobs.get(oldestKey));
      scheduledPushJobs.delete(oldestKey);
    }
  }

  const handle = setTimeout(() => {
    scheduledPushJobs.delete(jobId);
    void webpush
      .sendNotification(
        subscription,
        JSON.stringify({
          title: payload.title,
          body: payload.body,
          tag: payload.tag,
          url: '/',
        }),
        { TTL: 300, urgency: 'high' }
      )
      .catch(() => {
        // Subscription expired or closed; ignore gracefully
      });
  }, delayMs);
  scheduledPushJobs.set(jobId, handle);
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface IncomingPdfAttachment {
  name?: string;
  mimeType?: string;
  dataBase64?: string;
  fileUri?: string;
}

type ValidatedPdfAttachment =
  | {
      kind: 'fileUri';
      name: string;
      mimeType: 'application/pdf';
      fileUri: string;
    }
  | {
      kind: 'inlineData';
      name: string;
      mimeType: 'application/pdf';
      dataBase64: string;
    };

interface ChatRequestBody {
  messages?: IncomingMessage[];
  studyContext?: string;
  pdfAttachment?: IncomingPdfAttachment | null;
}

interface QuizRequestBody {
  topic?: string;
  questionCount?: number;
  difficulty?: 'easy' | 'medium' | 'hard';
  studyContext?: string;
  pdfAttachment?: IncomingPdfAttachment | null;
}

interface QuizQuestionPayload {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface QuizResponsePayload {
  title: string;
  questions: QuizQuestionPayload[];
}

const SYSTEM_BASE = `You are the GROW Study Assistant for a 1st PU student preparing for board exams (Physics, Chemistry, Mathematics, Computer Science, English, Hindi), JEE Mains, and learning Python.
Keep answers concise, practical, calm, and structured. When the user shares their study context (daily goals, XP, streaks, urge danger hours, or college test percentages) or attaches a PDF (notes, textbook chapter, or question paper), read it carefully—including formulas, tables, diagrams, and questions—and answer accurately without inventing missing data.`;

function unwrapNestedApiMessage(rawMsg: string): string {
  const trimmed = rawMsg.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { message?: string; status?: string };
        message?: string;
      };
      if (parsed?.error?.message) return parsed.error.message;
      if (parsed?.message) return parsed.message;
    } catch {
      // Ignore invalid JSON string
    }
  }
  return trimmed;
}

function extractErrorMessage(err: unknown): { status: number; message: string } {
  if (err && typeof err === 'object') {
    const anyErr = err as { status?: number; message?: string };
    const status = typeof anyErr.status === 'number' ? anyErr.status : 500;
    const rawMsg =
      typeof anyErr.message === 'string'
        ? unwrapNestedApiMessage(anyErr.message)
        : 'Unexpected Gemini API error.';

    if (
      status === 401 ||
      status === 403 ||
      rawMsg.includes('API_KEY_INVALID') ||
      rawMsg.includes('PERMISSION_DENIED')
    ) {
      return {
        status: 403,
        message:
          'Gemini API key is missing or invalid. Please check GEMINI_API_KEY in Settings > Secrets.',
      };
    }
    if (status === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
      return {
        status: 429,
        message:
          'Gemini API quota limit reached. Please wait a moment and try again, or upgrade your key in Settings > Secrets.',
      };
    }
    if (status === 503 || rawMsg.includes('UNAVAILABLE')) {
      return {
        status: 503,
        message:
          'Gemini is temporarily busy right now. Please try again in a few seconds.',
      };
    }
    return { status, message: rawMsg };
  }
  return { status: 500, message: 'Failed to reach Gemini AI service.' };
}

function isRetryableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { status?: number; message?: string };
  const status = typeof anyErr.status === 'number' ? anyErr.status : 0;
  const msg = typeof anyErr.message === 'string' ? anyErr.message : '';
  return (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT')
  );
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts || !isRetryableError(err)) {
        throw err;
      }
      const delayMs = attempt === 1 ? 900 : 2200;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function validatePdfAttachment(
  raw: IncomingPdfAttachment | null | undefined
): { ok: true; value: ValidatedPdfAttachment | null } | { ok: false; error: string } {
  if (!raw) return { ok: true, value: null };
  if (typeof raw !== 'object') {
    return { ok: false, error: 'Invalid PDF attachment format.' };
  }

  const cleanName =
    typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim().slice(0, 120)
      : 'document.pdf';

  if (typeof raw.fileUri === 'string' && raw.fileUri.trim().length > 0) {
    const uri = raw.fileUri.trim();
    if (!/^https:\/\/generativelanguage\.googleapis\.com\//i.test(uri)) {
      return { ok: false, error: 'Invalid uploaded PDF reference URI.' };
    }
    return {
      ok: true,
      value: {
        kind: 'fileUri',
        name: cleanName,
        mimeType: 'application/pdf',
        fileUri: uri,
      },
    };
  }

  if (
    raw.mimeType &&
    raw.mimeType !== 'application/pdf' &&
    raw.mimeType !== 'application/octet-stream' &&
    !cleanName.toLowerCase().endsWith('.pdf')
  ) {
    return { ok: false, error: 'Only PDF files (application/pdf) are supported.' };
  }

  if (typeof raw.dataBase64 !== 'string' || raw.dataBase64.trim().length === 0) {
    return { ok: false, error: 'Uploaded PDF data is empty.' };
  }

  const stripped = raw.dataBase64
    .replace(/^data:[^;]*;base64,/i, '')
    .replace(/\s+/g, '');

  if (!/^[A-Za-z0-9+/]+=*$/.test(stripped)) {
    return { ok: false, error: 'Uploaded PDF encoding is invalid.' };
  }

  const approxBytes = Math.floor((stripped.length * 3) / 4);
  if (approxBytes <= 0 || approxBytes > MAX_PDF_BYTES) {
    return {
      ok: false,
      error: 'PDF file must be 25 MB or smaller.',
    };
  }

  return {
    ok: true,
    value: {
      kind: 'inlineData',
      name: cleanName,
      mimeType: 'application/pdf',
      dataBase64: stripped,
    },
  };
}

function buildPdfPart(pdf: ValidatedPdfAttachment): Part {
  if (pdf.kind === 'fileUri') {
    return {
      fileData: {
        fileUri: pdf.fileUri,
        mimeType: pdf.mimeType,
      },
    };
  }
  return {
    inlineData: {
      mimeType: pdf.mimeType,
      data: pdf.dataBase64,
    },
  };
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function createApp() {
  const app = express();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Binary PDF upload route -> uploads directly to Gemini Files API once (avoids base64 bloat on every message)
  app.post(
    '/api/assistant/upload-pdf',
    express.raw({
      type: ['application/pdf', 'application/octet-stream'],
      limit: '26mb',
    }),
    async (req, res) => {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        res.status(400).json({
          error:
            'GEMINI_API_KEY is not configured yet. Add your key in Settings > Secrets to analyze PDFs.',
        });
        return;
      }

      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.length === 0) {
        res.status(400).json({ error: 'Uploaded PDF file is empty.' });
        return;
      }
      if (buf.length > MAX_PDF_BYTES) {
        res.status(400).json({ error: 'PDF file must be 25 MB or smaller.' });
        return;
      }

      const headerName = req.header('x-file-name');
      let fileName = 'document.pdf';
      if (typeof headerName === 'string' && headerName.trim()) {
        try {
          fileName = decodeURIComponent(headerName).trim().slice(0, 120) || 'document.pdf';
        } catch {
          fileName = headerName.trim().slice(0, 120) || 'document.pdf';
        }
      }

      try {
        const ai = createGeminiClient(apiKey);
        const blob = new Blob([new Uint8Array(buf)], { type: 'application/pdf' });
        let uploaded = await withGeminiRetry(() =>
          ai.files.upload({
            file: blob,
            config: {
              mimeType: 'application/pdf',
              displayName: fileName,
            },
          })
        );

        let checks = 0;
        while (uploaded.state === 'PROCESSING' && uploaded.name && checks < 10) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          uploaded = await ai.files.get({ name: uploaded.name });
          checks += 1;
        }

        if (uploaded.state === 'FAILED' || !uploaded.uri) {
          res.status(502).json({
            error:
              'Gemini could not process this PDF file. Please verify the PDF is not password-protected or corrupted.',
          });
          return;
        }

        res.json({
          fileUri: uploaded.uri,
          mimeType: 'application/pdf',
          name: fileName,
          sizeBytes: buf.length,
        });
      } catch (err) {
        const parsed = extractErrorMessage(err);
        res.status(parsed.status).json({ error: parsed.message });
      }
    }
  );

  app.use(express.json({ limit: '36mb' }));

  app.get('/api/push/public-key', (_req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  app.post('/api/timer-push/schedule', (req, res) => {
    const body = (req.body ?? {}) as {
      jobId?: string;
      subscription?: WebPushNS.PushSubscription;
      fireAtMs?: number;
      title?: string;
      body?: string;
      tag?: string;
      warningJobId?: string;
      warningAtMs?: number;
      warningTitle?: string;
      warningBody?: string;
    };

    if (
      !body.jobId ||
      typeof body.jobId !== 'string' ||
      !body.subscription ||
      typeof body.subscription.endpoint !== 'string' ||
      typeof body.fireAtMs !== 'number'
    ) {
      res.status(400).json({ error: 'Invalid timer push schedule payload.' });
      return;
    }

    scheduleSinglePushJob(body.jobId.slice(0, 100), body.subscription, body.fireAtMs, {
      title: String(body.title || 'Focus complete — GROW').slice(0, 120),
      body: String(body.body || 'Time is up! Return to GROW to save your XP.').slice(
        0,
        240
      ),
      tag: String(body.tag || 'grow-timer-done').slice(0, 60),
    });

    if (
      body.warningJobId &&
      typeof body.warningJobId === 'string' &&
      typeof body.warningAtMs === 'number' &&
      body.warningAtMs > Date.now() + 2000 &&
      body.warningAtMs < body.fireAtMs - 10_000
    ) {
      scheduleSinglePushJob(
        body.warningJobId.slice(0, 100),
        body.subscription,
        body.warningAtMs,
        {
          title: String(body.warningTitle || '5m left — GROW').slice(0, 120),
          body: String(
            body.warningBody || 'Final 5 minutes of your focus block!'
          ).slice(0, 240),
          tag: 'grow-timer-live',
        }
      );
    }

    res.json({ scheduled: true });
  });

  app.post('/api/timer-push/cancel', (req, res) => {
    const body = (req.body ?? {}) as { jobIds?: string[] };
    const jobIds = Array.isArray(body.jobIds) ? body.jobIds : [];
    for (const rawId of jobIds) {
      if (typeof rawId !== 'string') continue;
      const handle = scheduledPushJobs.get(rawId);
      if (handle) {
        clearTimeout(handle);
        scheduledPushJobs.delete(rawId);
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/assistant/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(400).json({
        error:
          'GEMINI_API_KEY is not configured yet. Add your key in Settings > Secrets to chat with the AI Assistant.',
      });
      return;
    }

    const body = (req.body ?? {}) as ChatRequestBody;
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const trimmedMessages = rawMessages
      .filter(
        (m) =>
          m &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.text === 'string' &&
          m.text.trim().length > 0
      )
      .slice(-16);

    const pdfCheck = validatePdfAttachment(body.pdfAttachment);
    if (!pdfCheck.ok) {
      res.status(400).json({ error: pdfCheck.error });
      return;
    }

    if (trimmedMessages.length === 0) {
      res.status(400).json({ error: 'Please enter a message before sending.' });
      return;
    }

    const studyContext =
      typeof body.studyContext === 'string'
        ? body.studyContext.trim().slice(0, 2000)
        : '';

    const systemInstruction = studyContext
      ? `${SYSTEM_BASE}\n\nCurrent Student Study Snapshot:\n${studyContext}`
      : SYSTEM_BASE;

    const lastUserIdx = trimmedMessages.reduce(
      (acc, m, idx) => (m.role === 'user' ? idx : acc),
      -1
    );

    const contents = trimmedMessages.map((msg, idx) => {
      const parts: Part[] = [{ text: msg.text.trim().slice(0, 4000) }];

      if (pdfCheck.value && idx === lastUserIdx) {
        parts.unshift(buildPdfPart(pdfCheck.value));
      }

      return {
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

    try {
      const ai = createGeminiClient(apiKey);
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction,
          },
        })
      );

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({
          error:
            'Gemini returned an empty response. Please try phrasing your question again.',
        });
        return;
      }

      res.json({ reply });
    } catch (err) {
      const parsed = extractErrorMessage(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/assistant/quiz', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(400).json({
        error:
          'GEMINI_API_KEY is not configured yet. Add your key in Settings > Secrets to generate practice quizzes.',
      });
      return;
    }

    const body = (req.body ?? {}) as QuizRequestBody;
    const topic =
      typeof body.topic === 'string' ? body.topic.trim().slice(0, 1500) : '';

    const pdfCheck = validatePdfAttachment(body.pdfAttachment);
    if (!pdfCheck.ok) {
      res.status(400).json({ error: pdfCheck.error });
      return;
    }

    if (!topic && !pdfCheck.value) {
      res.status(400).json({
        error: 'Upload a PDF or enter a topic to generate a practice quiz.',
      });
      return;
    }

    const countRaw = Number(body.questionCount);
    const questionCount = Number.isFinite(countRaw)
      ? Math.max(3, Math.min(10, Math.round(countRaw)))
      : 5;

    const difficulty =
      body.difficulty === 'easy' ||
      body.difficulty === 'medium' ||
      body.difficulty === 'hard'
        ? body.difficulty
        : 'medium';

    const studyContext =
      typeof body.studyContext === 'string'
        ? body.studyContext.trim().slice(0, 1500)
        : '';

    const promptLines = [
      `Create an interactive multiple-choice practice quiz with exactly ${questionCount} questions at ${difficulty} difficulty for a 1st PU / JEE Mains student.`,
      pdfCheck.value
        ? `Base the questions directly on the attached PDF ("${pdfCheck.value.name}"). Read the questions, concepts, equations, and diagrams carefully.`
        : '',
      topic ? `Focus instructions / topic: ${topic}` : '',
      'Each question must have exactly 4 distinct answer options (without A/B/C/D letter prefixes), one unambiguous correctIndex (0, 1, 2, or 3), and a clear step-by-step explanation.',
    ]
      .filter(Boolean)
      .join('\n\n');

    const parts: Part[] = [];
    if (pdfCheck.value) {
      parts.push(buildPdfPart(pdfCheck.value));
    }
    parts.push({ text: promptLines });

    try {
      const ai = createGeminiClient(apiKey);
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [{ role: 'user', parts }],
          config: {
            systemInstruction: studyContext
              ? `${SYSTEM_BASE}\n\nStudent Snapshot:\n${studyContext}`
              : SYSTEM_BASE,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description: 'Concise quiz title summarizing the PDF or topic.',
                },
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: {
                        type: Type.STRING,
                        description: 'Clear question stem.',
                      },
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                        description:
                          'Exactly 4 distinct MCQ choices without A/B/C/D prefixes.',
                      },
                      correctIndex: {
                        type: Type.INTEGER,
                        description: '0-based index (0 to 3) of the correct choice.',
                      },
                      explanation: {
                        type: Type.STRING,
                        description: 'Short, accurate step-by-step explanation.',
                      },
                    },
                    required: ['question', 'options', 'correctIndex', 'explanation'],
                  },
                },
              },
              required: ['title', 'questions'],
            },
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Gemini returned an empty quiz response. Please try again.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Partial<QuizResponsePayload>;
      const rawQuestions = Array.isArray(parsed.questions)
        ? parsed.questions
        : [];

      const questions: QuizQuestionPayload[] = rawQuestions
        .map((q) => {
          const opts = Array.isArray(q?.options)
            ? q.options.map((o) => String(o ?? '').trim()).filter(Boolean).slice(0, 4)
            : [];
          if (!q?.question || opts.length < 2) return null;
          while (opts.length < 4) {
            opts.push('None of the above');
          }
          const idxRaw = Number(q.correctIndex);
          const correctIndex =
            Number.isFinite(idxRaw) && idxRaw >= 0 && idxRaw < opts.length
              ? Math.floor(idxRaw)
              : 0;
          return {
            question: String(q.question).trim(),
            options: opts,
            correctIndex,
            explanation: String(
              q.explanation ?? 'Review the key formula or concept above.'
            ).trim(),
          };
        })
        .filter((q): q is QuizQuestionPayload => q !== null);

      if (questions.length === 0) {
        res.status(502).json({
          error: 'Could not parse valid quiz questions. Try a clearer topic or PDF.',
        });
        return;
      }

      res.json({
        quiz: {
          title:
            typeof parsed.title === 'string' && parsed.title.trim()
              ? parsed.title.trim().slice(0, 120)
              : pdfCheck.value?.name || topic.slice(0, 60) || 'Practice Quiz',
          difficulty,
          sourceName: pdfCheck.value?.name ?? null,
          questions,
        },
      });
    } catch (err) {
      const parsed = extractErrorMessage(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in preview */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          );
        res.type('application/javascript').send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GROW server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp();
