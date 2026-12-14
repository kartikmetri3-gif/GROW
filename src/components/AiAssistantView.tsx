import {
  CheckCircle2,
  ClipboardCheck,
  FileText,
  HelpCircle,
  Loader2,
  Paperclip,
  RotateCcw,
  Send,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';

export interface AttachedPdf {
  name: string;
  mimeType: 'application/pdf';
  dataBase64?: string;
  fileUri?: string;
  sizeBytes: number;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface PracticeQuiz {
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  sourceName: string | null;
  questions: QuizQuestion[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  attachedPdfName?: string;
  quiz?: PracticeQuiz;
}

export interface PendingAssistantPaper {
  id: string;
  title: string;
  trackLabel: string;
  subjectLabel: string;
  mode: 'chat' | 'quiz';
  pdf?: AttachedPdf;
}

interface AiAssistantViewProps {
  studyContextSummary: string;
  messages: ChatMessage[];
  onMessagesChange: (updater: (prev: ChatMessage[]) => ChatMessage[]) => void;
  attachedPdf: AttachedPdf | null;
  onAttachedPdfChange: (pdf: AttachedPdf | null) => void;
  pendingPaper?: PendingAssistantPaper | null;
  onConsumePendingPaper?: () => void;
}

const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB
const INLINE_FALLBACK_LIMIT_BYTES = 3.5 * 1024 * 1024;

const STARTER_PROMPTS = [
  'Analyze my weak subjects from my marks and suggest what to fix first.',
  'Build a calm 2-hour evening study plan balancing 1st PU and JEE Mains.',
  'How can I prevent distractions during my peak urge time?',
  'Explain Python functions and loops with 2 practice exercises.',
];

const PDF_STARTER_PROMPTS = [
  'Summarize the key concepts, formulas, and topics covered in this PDF.',
  'Solve the toughest questions in this PDF step by step.',
  'List common mistakes and exam traps tested in this PDF.',
  'Create quick revision flashcards from this PDF.',
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readBlobAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected PDF file.'));
    reader.readAsDataURL(blob);
  });
}

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const clean = base64.replace(/^data:[^;]*;base64,/i, '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function parseApiJson<T>(response: Response): Promise<T & { error?: string }> {
  const raw = await response.text();
  if (!raw) {
    return {
      error: response.ok
        ? 'Empty response from server.'
        : `Server returned status ${response.status}. Please try again.`,
    } as T & { error?: string };
  }
  try {
    return JSON.parse(raw) as T & { error?: string };
  } catch {
    return {
      error: response.ok
        ? 'Received an unexpected non-JSON response.'
        : `Server error (${response.status}). If uploading a very large PDF, please try a file under 25 MB.`,
    } as T & { error?: string };
  }
}

async function uploadPdfBinaryToServer(
  fileOrBytes: Blob | Uint8Array<ArrayBuffer>,
  name: string,
  sizeBytes: number
): Promise<AttachedPdf> {
  const bodyBlob =
    fileOrBytes instanceof Blob
      ? fileOrBytes
      : new Blob([fileOrBytes], { type: 'application/pdf' });

  const uploadRes = await fetch('/api/assistant/upload-pdf', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/pdf',
      'X-File-Name': encodeURIComponent(name),
    },
    body: bodyBlob,
  });

  const data = await parseApiJson<{
    fileUri?: string;
    mimeType?: string;
    name?: string;
    sizeBytes?: number;
  }>(uploadRes);

  if (uploadRes.ok && data.fileUri) {
    return {
      name: data.name || name,
      mimeType: 'application/pdf',
      fileUri: data.fileUri,
      sizeBytes: data.sizeBytes || sizeBytes,
    };
  }

  // Fallback to inline base64 for smaller PDFs if Files API upload failed transiently
  if (sizeBytes <= INLINE_FALLBACK_LIMIT_BYTES) {
    const dataBase64 = await readBlobAsBase64(bodyBlob);
    return {
      name,
      mimeType: 'application/pdf',
      dataBase64,
      sizeBytes,
    };
  }

  throw new Error(
    data.error || 'Could not upload this PDF for reading. Please try again.'
  );
}

function toRequestPdfPayload(pdf: AttachedPdf | null) {
  if (!pdf) return null;
  if (pdf.fileUri) {
    return {
      name: pdf.name,
      mimeType: pdf.mimeType,
      fileUri: pdf.fileUri,
    };
  }
  if (pdf.dataBase64) {
    return {
      name: pdf.name,
      mimeType: pdf.mimeType,
      dataBase64: pdf.dataBase64,
    };
  }
  return null;
}

function InteractiveQuizCard({
  quiz,
  onGenerateAnother,
}: {
  quiz: PracticeQuiz;
  onGenerateAnother: () => void;
}) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [checkedQuestions, setCheckedQuestions] = useState<Record<number, boolean>>({});
  const [submittedAll, setSubmittedAll] = useState(false);

  const total = quiz.questions.length;
  const answeredCount = Object.keys(selectedAnswers).length;
  const revealedAll = submittedAll || Object.keys(checkedQuestions).length === total;

  const correctCount = quiz.questions.reduce((sum, q, idx) => {
    const isRevealed = submittedAll || checkedQuestions[idx];
    if (!isRevealed) return sum;
    return selectedAnswers[idx] === q.correctIndex ? sum + 1 : sum;
  }, 0);

  const scorePct = total > 0 ? Math.round((correctCount / total) * 100) : 0;

  const handleSelectOption = (qIdx: number, optIdx: number) => {
    if (submittedAll || checkedQuestions[qIdx]) return;
    setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
  };

  const handleCheckSingle = (qIdx: number) => {
    if (selectedAnswers[qIdx] === undefined) return;
    setCheckedQuestions((prev) => ({ ...prev, [qIdx]: true }));
  };

  const handleSubmitAll = () => {
    setSubmittedAll(true);
  };

  const handleRetry = () => {
    setSelectedAnswers({});
    setCheckedQuestions({});
    setSubmittedAll(false);
  };

  return (
    <div className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] overflow-hidden">
      <div className="px-4 py-3.5 border-b border-[var(--border)] bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <ClipboardCheck
              className="h-4 w-4 text-[var(--primary)] shrink-0"
              aria-hidden="true"
            />
            <h3 className="text-sm font-semibold text-[var(--ink)] truncate">
              {quiz.title}
            </h3>
            <span className="text-[11px] font-medium capitalize px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]">
              {quiz.difficulty}
            </span>
          </div>
          {quiz.sourceName && (
            <p className="text-[11px] text-[var(--muted)] truncate pl-6">
              Source: {quiz.sourceName}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 font-mono-tabular text-xs">
          {revealedAll ? (
            <span
              className="font-semibold px-2.5 py-1 rounded-md"
              style={{
                backgroundColor:
                  scorePct >= 60 ? 'var(--success-tint)' : 'var(--warning-tint)',
                color: scorePct >= 60 ? 'var(--success)' : 'var(--warning)',
              }}
            >
              Score: {correctCount}/{total} ({scorePct}%)
            </span>
          ) : (
            <span className="text-[var(--muted)]">
              {answeredCount}/{total} answered
            </span>
          )}
        </div>
      </div>

      <div className="divide-y divide-[var(--border)]">
        {quiz.questions.map((q, qIdx) => {
          const picked = selectedAnswers[qIdx];
          const isRevealed = submittedAll || Boolean(checkedQuestions[qIdx]);
          const isCorrect = picked === q.correctIndex;

          return (
            <div key={qIdx} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium text-[var(--ink)] leading-snug">
                  <span className="font-mono-tabular text-xs text-[var(--muted-soft)] mr-2">
                    Q{qIdx + 1}.
                  </span>
                  {q.question}
                </p>
                {!isRevealed && picked !== undefined && (
                  <button
                    type="button"
                    onClick={() => handleCheckSingle(qIdx)}
                    className="shrink-0 px-2.5 py-1 rounded-md border border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[11px] font-semibold text-[var(--primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    Check
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {q.options.map((opt, optIdx) => {
                  const letter = String.fromCharCode(65 + optIdx);
                  const isPicked = picked === optIdx;
                  const isRightOption = optIdx === q.correctIndex;

                  let borderColor = 'var(--border)';
                  let bgColor = 'var(--surface)';
                  let textColor = 'var(--ink)';

                  if (isRevealed) {
                    if (isRightOption) {
                      borderColor = 'var(--success)';
                      bgColor = 'var(--success-tint)';
                      textColor = 'var(--success)';
                    } else if (isPicked && !isRightOption) {
                      borderColor = 'var(--danger)';
                      bgColor = 'var(--danger-tint)';
                      textColor = 'var(--danger)';
                    }
                  } else if (isPicked) {
                    borderColor = 'var(--primary)';
                    bgColor = 'var(--primary-tint)';
                    textColor = 'var(--primary)';
                  }

                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={isRevealed}
                      onClick={() => handleSelectOption(qIdx, optIdx)}
                      className="flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer disabled:cursor-default"
                      style={{
                        borderColor,
                        backgroundColor: bgColor,
                        color: textColor,
                      }}
                    >
                      <span className="font-mono-tabular font-bold shrink-0 mt-0.5">
                        {letter}.
                      </span>
                      <span className="flex-1 leading-relaxed">{opt}</span>
                      {isRevealed && isRightOption && (
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-[var(--success)]"
                          aria-hidden="true"
                        />
                      )}
                      {isRevealed && isPicked && !isRightOption && (
                        <XCircle
                          className="h-4 w-4 shrink-0 text-[var(--danger)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {isRevealed && (
                <div
                  className="rounded-lg border px-3 py-2 text-xs leading-relaxed"
                  style={{
                    borderColor: isCorrect ? 'var(--success)' : 'var(--border)',
                    backgroundColor: 'var(--surface-subtle)',
                  }}
                >
                  <span
                    className="font-semibold mr-1.5"
                    style={{
                      color: isCorrect ? 'var(--success)' : 'var(--danger)',
                    }}
                  >
                    {picked === undefined
                      ? `Answer: ${String.fromCharCode(65 + q.correctIndex)}.`
                      : isCorrect
                        ? 'Correct!'
                        : `Correct answer: ${String.fromCharCode(65 + q.correctIndex)}.`}
                  </span>
                  <span className="text-[var(--muted)]">{q.explanation}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="px-4 py-3 border-t border-[var(--border)] bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-2">
        {!revealedAll ? (
          <button
            type="button"
            onClick={handleSubmitAll}
            disabled={answeredCount === 0}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold hover:bg-[var(--primary-hover)] disabled:opacity-45 cursor-pointer"
          >
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Submit &amp; Score Quiz
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Retry Quiz
            </button>
            <button
              type="button"
              onClick={onGenerateAnother}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              New Quiz
            </button>
          </div>
        )}
        <span className="text-[11px] text-[var(--muted)]">
          Tap any option to test yourself before revealing
        </span>
      </div>
    </div>
  );
}

export function AiAssistantView({
  studyContextSummary,
  messages,
  onMessagesChange,
  attachedPdf,
  onAttachedPdfChange,
  pendingPaper,
  onConsumePendingPaper,
}: AiAssistantViewProps) {
  const [input, setInput] = useState('');
  const [includeContext, setIncludeContext] = useState(true);
  const [quizPanelOpen, setQuizPanelOpen] = useState(false);
  const [quizTopic, setQuizTopic] = useState('');
  const [quizCount, setQuizCount] = useState<number>(5);
  const [quizDifficulty, setQuizDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const handledPaperIdRef = useRef<string | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const ensureUploadedPdf = async (pdf: AttachedPdf | null): Promise<AttachedPdf | null> => {
    if (!pdf) return null;
    if (pdf.fileUri) return pdf;
    if (!pdf.dataBase64) return pdf;

    try {
      const bytes = base64ToUint8Array(pdf.dataBase64);
      const uploaded = await uploadPdfBinaryToServer(bytes, pdf.name, pdf.sizeBytes);
      onAttachedPdfChange(uploaded);
      return uploaded;
    } catch {
      return pdf;
    }
  };

  const generateQuiz = async (
    topicOverride?: string,
    pdfOverride?: AttachedPdf | null
  ) => {
    if (loading || uploadingPdf) return;
    const rawPdf = pdfOverride !== undefined ? pdfOverride : attachedPdf;
    const finalTopic = (topicOverride ?? quizTopic).trim();

    if (!finalTopic && !rawPdf) {
      setError('Attach a PDF or type a topic to generate a practice quiz.');
      return;
    }

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      text: rawPdf
        ? `Generate a ${quizCount}-question (${quizDifficulty}) practice quiz from ${rawPdf.name}${finalTopic ? ` — focus: ${finalTopic}` : ''}`
        : `Generate a ${quizCount}-question (${quizDifficulty}) practice quiz on: ${finalTopic}`,
      attachedPdfName: rawPdf?.name,
    };

    onMessagesChange((prev) => [...prev, userMsg]);
    setQuizPanelOpen(false);
    setError(null);
    setLoading(true);

    try {
      const readyPdf = await ensureUploadedPdf(rawPdf);
      const response = await fetch('/api/assistant/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: finalTopic,
          questionCount: quizCount,
          difficulty: quizDifficulty,
          studyContext: includeContext ? studyContextSummary : '',
          pdfAttachment: toRequestPdfPayload(readyPdf),
        }),
      });

      const data = await parseApiJson<{ quiz?: PracticeQuiz }>(response);
      if (!response.ok || !data.quiz) {
        throw new Error(
          data.error || 'Could not generate a practice quiz right now.'
        );
      }

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-quiz`,
        role: 'assistant',
        text: '',
        quiz: data.quiz,
      };
      onMessagesChange((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unexpected error generating quiz with Gemini.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!pendingPaper || handledPaperIdRef.current === pendingPaper.id) return;
    handledPaperIdRef.current = pendingPaper.id;

    if (pendingPaper.pdf) {
      onAttachedPdfChange(pendingPaper.pdf);
    }

    const topicText = `${pendingPaper.trackLabel} ${pendingPaper.subjectLabel}: ${pendingPaper.title}`;
    if (pendingPaper.mode === 'quiz') {
      setQuizTopic(topicText);
      void generateQuiz(topicText, pendingPaper.pdf ?? null);
    } else {
      setInput(
        pendingPaper.pdf
          ? `Analyze this ${pendingPaper.trackLabel} ${pendingPaper.subjectLabel} question paper ("${pendingPaper.title}") and highlight the key topics & toughest questions.`
          : `Help me practice ${topicText}.`
      );
    }

    onConsumePendingPaper?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPaper]);

  const handleSelectPdf = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      setError('Please select a valid PDF (.pdf) file.');
      return;
    }

    if (file.size === 0) {
      setError('The selected PDF file is empty.');
      return;
    }

    if (file.size > MAX_PDF_BYTES) {
      setError('PDF must be 25 MB or smaller.');
      return;
    }

    setError(null);
    setUploadingPdf(true);
    try {
      const prepared = await uploadPdfBinaryToServer(file, file.name, file.size);
      onAttachedPdfChange(prepared);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load PDF file.'
      );
    } finally {
      setUploadingPdf(false);
    }
  };

  const sendPrompt = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if ((!trimmed && !attachedPdf) || loading || uploadingPdf) return;

    const promptText =
      trimmed ||
      `Please read "${attachedPdf?.name ?? 'this PDF'}" and summarize the key concepts, formulas, and questions.`;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      text: promptText,
      attachedPdfName: attachedPdf?.name,
    };

    const nextHistory = [...messages, userMsg];
    onMessagesChange(() => nextHistory);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const readyPdf = await ensureUploadedPdf(attachedPdf);
      const apiMessages = nextHistory
        .filter((m) => m.text.trim().length > 0)
        .map((m) => ({ role: m.role, text: m.text }));

      const response = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: apiMessages,
          studyContext: includeContext ? studyContextSummary : '',
          pdfAttachment: toRequestPdfPayload(readyPdf),
        }),
      });

      const data = await parseApiJson<{ reply?: string }>(response);
      if (!response.ok || !data.reply) {
        throw new Error(
          data.error || 'Could not reach the AI Assistant right now.'
        );
      }

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        text: data.reply,
      };
      onMessagesChange((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unexpected error communicating with Gemini.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendPrompt(input);
    }
  };

  const activeStarterPrompts = attachedPdf
    ? PDF_STARTER_PROMPTS
    : STARTER_PROMPTS;

  return (
    <div className="max-w-3xl mx-auto flex flex-col h-[calc(100vh-11rem)] min-h-[540px] space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Sparkles
              className="h-4 w-4 text-[var(--primary)]"
              aria-hidden="true"
            />
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
              AI Assistant
            </h1>
          </div>
          <p className="text-sm text-[var(--muted)]">
            Upload PDFs (up to 25 MB) to read notes or papers, and generate
            interactive practice quizzes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQuizPanelOpen((v) => !v)}
            aria-expanded={quizPanelOpen}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
              quizPanelOpen
                ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Practice Quiz
          </button>

          <button
            type="button"
            onClick={() => setIncludeContext((v) => !v)}
            aria-pressed={includeContext}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
              includeContext
                ? 'border-[var(--primary)] bg-[var(--primary-tint)] text-[var(--primary)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
            }`}
          >
            {includeContext ? 'Using my study stats' : 'Stats hidden'}
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onMessagesChange(() => []);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Interactive Practice Quiz Builder */}
      {quizPanelOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void generateQuiz();
          }}
          className="rounded-xl border border-[var(--primary)]/40 bg-[var(--surface)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
              Interactive Practice Quiz Generator
            </h2>
            <button
              type="button"
              onClick={() => setQuizPanelOpen(false)}
              aria-label="Close quiz generator"
              className="p-1 text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={quizTopic}
              onChange={(e) => setQuizTopic(e.target.value)}
              maxLength={200}
              placeholder={
                attachedPdf
                  ? `Optional focus inside "${attachedPdf.name}" (or leave blank for full PDF)`
                  : 'Topic (e.g. 1st PU Thermodynamics, JEE Rotational Motion, Python Lists)'
              }
              className="sm:col-span-6 h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)] placeholder:text-[var(--muted-soft)]"
            />
            <select
              value={quizCount}
              onChange={(e) => setQuizCount(Number(e.target.value))}
              aria-label="Number of questions"
              className="sm:col-span-2 h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)]"
            >
              <option value={3}>3 Qs</option>
              <option value={5}>5 Qs</option>
              <option value={8}>8 Qs</option>
              <option value={10}>10 Qs</option>
            </select>
            <select
              value={quizDifficulty}
              onChange={(e) =>
                setQuizDifficulty(e.target.value as 'easy' | 'medium' | 'hard')
              }
              aria-label="Quiz difficulty"
              className="sm:col-span-2 h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)]"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <button
              type="submit"
              disabled={loading || uploadingPdf || (!quizTopic.trim() && !attachedPdf)}
              className="sm:col-span-2 h-9 px-3 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold hover:bg-[var(--primary-hover)] disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              Generate
            </button>
          </div>
        </form>
      )}

      {/* Chat & Quiz Viewport */}
      <section className="flex-1 min-h-0 flex flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col justify-center items-center text-center max-w-lg mx-auto space-y-5 py-6">
              <div className="space-y-1.5">
                <h2 className="text-base font-semibold text-[var(--ink)]">
                  {uploadingPdf
                    ? 'Uploading PDF for reading…'
                    : attachedPdf
                      ? `PDF ready: ${attachedPdf.name}`
                      : 'Ready whenever you need clarity'}
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  {attachedPdf
                    ? 'Tap any quick action below, type your own question, or click Quiz from PDF.'
                    : includeContext
                      ? 'Your daily goals, streak, urge times, and college test percentages are shared automatically. Attach any PDF to read it or create a quiz.'
                      : 'Ask any study question, attach a PDF, or generate an interactive practice quiz.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
                {activeStarterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={uploadingPdf || loading}
                    onClick={() => void sendPrompt(prompt)}
                    className="p-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] disabled:opacity-50 text-xs text-[var(--ink)] leading-relaxed cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.quiz) {
                return (
                  <InteractiveQuizCard
                    key={msg.id}
                    quiz={msg.quiz}
                    onGenerateAnother={() => setQuizPanelOpen(true)}
                  />
                );
              }
              return (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap space-y-1.5 ${
                      msg.role === 'user'
                        ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                        : 'border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink)]'
                    }`}
                  >
                    {msg.attachedPdfName && (
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-medium opacity-85">
                        <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{msg.attachedPdfName}</span>
                      </p>
                    )}
                    <p>{msg.text}</p>
                  </div>
                </div>
              );
            })
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 text-xs text-[var(--muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                {attachedPdf
                  ? `Reading ${attachedPdf.name} & preparing answer…`
                  : 'Thinking…'}
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-tint)] px-4 py-3 text-xs text-[var(--danger)]"
            >
              {error}
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Uploading PDF Status Bar */}
        {uploadingPdf && (
          <div className="border-t border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5 flex items-center gap-2 text-xs text-[var(--muted)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--primary)]" aria-hidden="true" />
            <span>Uploading and indexing your PDF so Gemini can read every page…</span>
          </div>
        )}

        {/* Attached PDF Bar */}
        {!uploadingPdf && attachedPdf && (
          <div className="border-t border-[var(--border)] bg-[var(--surface-subtle)] px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 text-xs">
              <FileText
                className="h-4 w-4 text-[var(--primary)] shrink-0"
                aria-hidden="true"
              />
              <span className="font-medium text-[var(--ink)] truncate">
                {attachedPdf.name}
              </span>
              <span className="font-mono-tabular text-[11px] text-[var(--muted)] shrink-0">
                ({formatFileSize(attachedPdf.sizeBytes)})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  void sendPrompt(
                    `Read "${attachedPdf.name}" and summarize the main concepts, formulas, and key topics.`
                  )
                }
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-45 cursor-pointer"
              >
                Summarize PDF
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void generateQuiz('', attachedPdf)}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-[var(--primary)] text-[var(--on-primary)] text-[11px] font-semibold hover:bg-[var(--primary-hover)] disabled:opacity-45 cursor-pointer"
              >
                <ClipboardCheck className="h-3 w-3" aria-hidden="true" />
                Quiz from PDF
              </button>
              <button
                type="button"
                onClick={() => onAttachedPdfChange(null)}
                aria-label="Remove attached PDF"
                className="p-1 rounded text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Input bar */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-[var(--border)] p-3 sm:p-4 flex items-end gap-2 bg-[var(--surface)]"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => void handleSelectPdf(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading || uploadingPdf}
            title="Attach PDF (notes or question paper, max 25 MB)"
            aria-label="Upload PDF"
            className="inline-flex h-[42px] px-3 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-45 shrink-0 cursor-pointer"
          >
            <Paperclip className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
            <span className="hidden sm:inline">PDF</span>
          </button>

          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              attachedPdf
                ? `Ask anything about ${attachedPdf.name}…`
                : 'Ask about a chapter, your marks, uploaded PDF, or Python code…'
            }
            className="flex-1 min-h-[42px] max-h-32 resize-y rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted-soft)]"
          />
          <button
            type="submit"
            disabled={loading || uploadingPdf || (!input.trim() && !attachedPdf)}
            aria-label="Send message"
            className="inline-flex h-[42px] px-4 items-center justify-center gap-1.5 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:bg-[var(--primary-hover)] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            Send
          </button>
        </form>
      </section>
    </div>
  );
}
