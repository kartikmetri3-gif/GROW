import {
  ClipboardCheck,
  Download,
  FileText,
  Paperclip,
  Plus,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  computeGoalsXpSeries,
  computeMarksSeries,
  EXAM_SUBJECT_MAP,
  EXAM_SUBJECT_OPTIONS,
  formatReadableDate,
  QUESTION_PAPER_SUBJECT_MAP,
  QUESTION_PAPER_SUBJECT_OPTIONS,
  QUESTION_PAPER_TRACK_MAP,
  QUESTION_PAPER_TRACK_OPTIONS,
  type ChartGranularity,
  type DayAggregate,
  type SeriesPoint,
} from '../domain/studyLogic';
import type {
  DailyGoal,
  ExamSubject,
  QuestionPaperEntry,
  QuestionPaperSubject,
  QuestionPaperTrack,
  TestMarkEntry,
} from '../domain/types';

interface ProgressMarksViewProps {
  todayKey: string;
  dailyGoalsByDate: Record<string, DailyGoal[]>;
  aggregates?: Map<string, DayAggregate>;
  testMarks: TestMarkEntry[];
  questionPapers: QuestionPaperEntry[];
  onAddTestMark: (payload: {
    subject: ExamSubject;
    testName: string;
    scoredMarks: number;
    maxMarks: number;
    dateKey: string;
  }) => void;
  onDeleteTestMark: (id: string) => void;
  onAddQuestionPaper: (payload: {
    track: QuestionPaperTrack;
    subject: QuestionPaperSubject;
    title: string;
    dateKey: string;
    pdfFile: File | null;
  }) => Promise<void> | void;
  onDeleteQuestionPaper: (id: string) => void;
  onDownloadQuestionPaper: (paper: QuestionPaperEntry) => void;
  onOpenQuestionPaperInAi: (
    paper: QuestionPaperEntry,
    mode: 'chat' | 'quiz'
  ) => void;
}

const GRANULARITY_TABS: { id: ChartGranularity; label: string; lineLabel: string }[] = [
  { id: 'line', label: 'Weeks', lineLabel: 'Tests' },
  { id: 'daily', label: 'Daily', lineLabel: 'Daily' },
  { id: 'monthly', label: 'Monthly', lineLabel: 'Monthly' },
  { id: 'yearly', label: 'Yearly', lineLabel: 'Yearly' },
];

interface StockLineChartProps {
  points: SeriesPoint[];
  minY?: number;
  maxY: number;
  unitSuffix: string;
  accentVar: string;
  emptyText: string;
}

function StockLineChart({
  points,
  minY = 0,
  maxY,
  unitSuffix,
  accentVar,
  emptyText,
}: StockLineChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="py-12 border border-dashed border-[var(--border)] rounded-lg text-center">
        <p className="text-sm text-[var(--muted)]">{emptyText}</p>
      </div>
    );
  }

  const width = 680;
  const height = 220;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const safeMin = Math.min(0, minY);
  const safeMax = Math.max(1, maxY);
  const span = Math.max(1, safeMax - safeMin);
  const valToY = (val: number) => {
    const clamped = Math.min(safeMax, Math.max(safeMin, val));
    return padTop + plotH - ((clamped - safeMin) / span) * plotH;
  };
  const zeroY = valToY(0);

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (points.length - 1)) * plotW;
    const y = valToY(pt.value);
    return { x, y, pt };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${zeroY.toFixed(1)} Z`
      : '';

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const hovered =
    activeIndex !== null && coords[activeIndex] ? coords[activeIndex] : null;

  return (
    <div className="space-y-2">
      <div className="h-5 flex items-center justify-between text-xs">
        <span className="text-[var(--muted)]">
          {hovered ? (
            <span className="font-medium text-[var(--ink)]">{hovered.pt.tooltip}</span>
          ) : (
            'Hover or tap a point for exact values'
          )}
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[460px] h-56 select-none"
          role="img"
          aria-label="Trend line chart"
        >
          {/* Horizontal gridlines + Y labels */}
          {ticks.map((t) => {
            const labelVal = Math.round(safeMin + t * span);
            const y = valToY(labelVal);
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="var(--border)"
                  strokeDasharray={labelVal === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--muted-soft)"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {labelVal}
                  {unitSuffix}
                </text>
              </g>
            );
          })}

          {safeMin < 0 && (
            <line
              x1={padLeft}
              y1={zeroY}
              x2={width - padRight}
              y2={zeroY}
              stroke="var(--border-strong)"
              strokeWidth="1"
            />
          )}

          {/* Subtle shaded area */}
          {coords.length > 1 && (
            <path d={areaPath} fill={accentVar} fillOpacity="0.10" />
          )}

          {/* Line path */}
          {coords.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke={accentVar}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Data nodes + X labels */}
          {coords.map((c, idx) => {
            const isActive = activeIndex === idx;
            const nodeColor = c.pt.value < 0 ? 'var(--danger)' : accentVar;
            return (
              <g
                key={c.pt.key}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseLeave={() => setActiveIndex(null)}
                onClick={() => setActiveIndex(idx)}
              >
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isActive ? 6 : 4}
                  fill="var(--surface)"
                  stroke={nodeColor}
                  strokeWidth={isActive ? 3 : 2.2}
                />
                <text
                  x={c.x}
                  y={height - 14}
                  textAnchor="middle"
                  fill="var(--muted)"
                  fontSize="10"
                  fontFamily="DM Sans, sans-serif"
                >
                  {c.pt.label.length > 12
                    ? `${c.pt.label.slice(0, 11)}…`
                    : c.pt.label}
                </text>
                {c.pt.sublabel && (
                  <text
                    x={c.x}
                    y={height - 3}
                    textAnchor="middle"
                    fill="var(--muted-soft)"
                    fontSize="9"
                    fontFamily="DM Sans, sans-serif"
                  >
                    {c.pt.sublabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function ProgressMarksView({
  todayKey,
  dailyGoalsByDate,
  aggregates,
  testMarks,
  questionPapers,
  onAddTestMark,
  onDeleteTestMark,
  onAddQuestionPaper,
  onDeleteQuestionPaper,
  onDownloadQuestionPaper,
  onOpenQuestionPaperInAi,
}: ProgressMarksViewProps) {
  const [xpGranularity, setXpGranularity] = useState<ChartGranularity>('line');
  const [marksGranularity, setMarksGranularity] =
    useState<ChartGranularity>('line');
  const [subjectFilter, setSubjectFilter] = useState<'all' | ExamSubject>('all');

  // Form state for inserting test marks
  const [formSubject, setFormSubject] = useState<ExamSubject>('physics');
  const [formTestName, setFormTestName] = useState('');
  const [formScored, setFormScored] = useState('');
  const [formMax, setFormMax] = useState('50');
  const [formDate, setFormDate] = useState(todayKey);
  const [formError, setFormError] = useState('');

  // Question Papers state (Strictly JEE or 1st PU; ONLY Physics, Maths, Chemistry, CS, English, Hindi)
  const [paperTrack, setPaperTrack] = useState<QuestionPaperTrack>('jee');
  const [paperSubject, setPaperSubject] =
    useState<QuestionPaperSubject>('physics');
  const [paperTitle, setPaperTitle] = useState('');
  const [paperDate, setPaperDate] = useState(todayKey);
  const [paperFile, setPaperFile] = useState<File | null>(null);
  const [paperError, setPaperError] = useState('');
  const [paperFilterTrack, setPaperFilterTrack] = useState<
    'all' | QuestionPaperTrack
  >('all');
  const [paperFilterSubject, setPaperFilterSubject] = useState<
    'all' | QuestionPaperSubject
  >('all');
  const paperFileInputRef = useRef<HTMLInputElement | null>(null);

  const xpPoints = useMemo(
    () => computeGoalsXpSeries(dailyGoalsByDate, todayKey, xpGranularity, aggregates),
    [dailyGoalsByDate, todayKey, xpGranularity, aggregates]
  );

  const xpMaxY = useMemo(() => {
    const peak = Math.max(0, ...xpPoints.map((p) => p.value));
    if (xpGranularity === 'daily') return Math.max(75, peak);
    if (xpGranularity === 'line') return Math.max(200, Math.ceil(peak / 50) * 50);
    return Math.max(250, Math.ceil(peak / 100) * 100);
  }, [xpPoints, xpGranularity]);

  const xpMinY = useMemo(() => {
    const lowest = Math.min(0, ...xpPoints.map((p) => p.value));
    if (lowest >= 0) return 0;
    if (xpGranularity === 'daily') return Math.min(-30, Math.floor(lowest / 30) * 30);
    return Math.floor(lowest / 50) * 50;
  }, [xpPoints, xpGranularity]);

  const xpDelta = useMemo(() => {
    if (xpPoints.length < 2) return null;
    const latest = xpPoints[xpPoints.length - 1].value;
    const prev = xpPoints[xpPoints.length - 2].value;
    return latest - prev;
  }, [xpPoints]);

  const marksPoints = useMemo(
    () => computeMarksSeries(testMarks, subjectFilter, marksGranularity),
    [testMarks, subjectFilter, marksGranularity]
  );

  const livePreviewPct = useMemo(() => {
    const s = Number(formScored);
    const m = Number(formMax);
    if (!Number.isFinite(s) || !Number.isFinite(m) || m <= 0 || s < 0 || s > m) {
      return null;
    }
    return Math.round((s / m) * 1000) / 10;
  }, [formScored, formMax]);

  const sortedMarks = useMemo(
    () =>
      [...testMarks].sort((a, b) =>
        b.dateKey === a.dateKey
          ? b.createdAt - a.createdAt
          : b.dateKey.localeCompare(a.dateKey)
      ),
    [testMarks]
  );

  const handleSubmitMark = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = formTestName.trim();
    const scored = Number(formScored);
    const max = Number(formMax);

    if (!trimmedName) {
      setFormError('Enter the unit test or exam name.');
      return;
    }
    if (!Number.isFinite(max) || max <= 0 || max > 1000) {
      setFormError('Total marks must be between 1 and 1000.');
      return;
    }
    if (!Number.isFinite(scored) || scored < 0 || scored > max) {
      setFormError('Scored marks must be between 0 and total marks.');
      return;
    }
    if (!formDate || formDate > todayKey) {
      setFormError('Choose today or an earlier date.');
      return;
    }

    setFormError('');
    onAddTestMark({
      subject: formSubject,
      testName: trimmedName.slice(0, 48),
      scoredMarks: Math.round(scored * 10) / 10,
      maxMarks: Math.round(max * 10) / 10,
      dateKey: formDate,
    });
    setFormTestName('');
    setFormScored('');
  };

  const filteredPapers = useMemo(
    () =>
      [...questionPapers]
        .filter(
          (p) =>
            (paperFilterTrack === 'all' || p.track === paperFilterTrack) &&
            (paperFilterSubject === 'all' || p.subject === paperFilterSubject)
        )
        .sort((a, b) =>
          b.dateKey === a.dateKey
            ? b.createdAt - a.createdAt
            : b.dateKey.localeCompare(a.dateKey)
        ),
    [questionPapers, paperFilterTrack, paperFilterSubject]
  );

  const handlePaperFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) return;
    if (
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      setPaperError('Only PDF files (.pdf) can be attached to question papers.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setPaperError('PDF file must be 25 MB or smaller.');
      return;
    }
    setPaperError('');
    setPaperFile(file);
    if (!paperTitle.trim()) {
      setPaperTitle(file.name.replace(/\.pdf$/i, '').slice(0, 80));
    }
  };

  const handleSubmitPaper = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = paperTitle.trim();
    if (!trimmed) {
      setPaperError('Enter a name for this question paper.');
      return;
    }
    if (!paperDate || paperDate > todayKey) {
      setPaperError('Choose today or an earlier date.');
      return;
    }
    setPaperError('');
    await onAddQuestionPaper({
      track: paperTrack,
      subject: paperSubject,
      title: trimmed.slice(0, 80),
      dateKey: paperDate,
      pdfFile: paperFile,
    });
    setPaperTitle('');
    setPaperFile(null);
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
          Progress &amp; exam marks
        </h1>
        <p className="text-sm text-[var(--muted)]">
          Track your 3-goal XP momentum alongside college and JEE test percentages.
        </p>
      </div>

      {/* Graph 1: 3-Goals XP Stock Line + Daily / Monthly / Yearly Bars */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <TrendingUp
                className="h-4 w-4 text-[var(--success)]"
                aria-hidden="true"
              />
              <h2 className="text-base font-semibold text-[var(--ink)]">
                3-Goals XP trend
              </h2>
              {xpDelta !== null && (
                <span
                  className="font-mono-tabular text-xs font-semibold"
                  style={{
                    color:
                      xpDelta > 0
                        ? 'var(--success)'
                        : xpDelta < 0
                          ? 'var(--danger)'
                          : 'var(--muted)',
                  }}
                >
                  {xpDelta >= 0 ? `+${xpDelta}` : xpDelta} XP vs previous
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--muted)]">
              {xpGranularity === 'line'
                ? 'Weekly settled Loss Aversion XP stock line (each day settles next day)'
                : `Settled ${xpGranularity} Loss Aversion Goal XP stock line (including missed-day penalties)`}
            </p>
          </div>

          <div
            role="group"
            aria-label="3-Goals XP chart view"
            className="flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] self-start sm:self-auto"
          >
            {GRANULARITY_TABS.map((tab) => {
              const active = xpGranularity === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setXpGranularity(tab.id)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink)] border border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <StockLineChart
          points={xpPoints}
          minY={xpMinY}
          maxY={xpMaxY}
          unitSuffix=""
          accentVar="var(--success)"
          emptyText="Complete daily goals on Today to build your XP stock line."
        />
      </section>

      {/* Graph 2: College & Exam Marks (% on Y, Unit Test & Subject on X) */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                College &amp; JEE marks (%)
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Normalized to percentage (0–100%) so tests with different total
                marks compare cleanly
              </p>
            </div>

            <div
              role="group"
              aria-label="Marks chart view"
              className="flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] self-start sm:self-auto"
            >
              {GRANULARITY_TABS.map((tab) => {
                const active = marksGranularity === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMarksGranularity(tab.id)}
                    aria-pressed={active}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                        : 'text-[var(--muted)] hover:text-[var(--ink)] border border-transparent'
                    }`}
                  >
                    {tab.lineLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Top Subject Switcher: All + Maths, Chemistry, Physics, Computer Science, JEE */}
          <div
            role="group"
            aria-label="Filter marks by subject"
            className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] self-start"
          >
            <button
              type="button"
              onClick={() => setSubjectFilter('all')}
              aria-pressed={subjectFilter === 'all'}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                subjectFilter === 'all'
                  ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)] border border-transparent'
              }`}
            >
              All Subjects
            </button>
            {EXAM_SUBJECT_OPTIONS.map((subj) => {
              const active = subjectFilter === subj.id;
              return (
                <button
                  key={subj.id}
                  type="button"
                  onClick={() => setSubjectFilter(subj.id)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink)] border border-transparent'
                  }`}
                >
                  {subj.label}
                </button>
              );
            })}
          </div>
        </div>

        <StockLineChart
          points={marksPoints}
          maxY={100}
          unitSuffix="%"
          accentVar="var(--primary)"
          emptyText="No test scores logged for this filter yet. Add your marks below."
        />
      </section>

      {/* Insert College / Exam Marks Form + Recorded Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSubmitMark}
          className="lg:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Add test marks
            </h2>
            {livePreviewPct !== null && (
              <span className="font-mono-tabular text-xs font-semibold text-[var(--primary)]">
                {livePreviewPct}%
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="mark-subject"
              className="block text-xs font-medium text-[var(--muted)]"
            >
              Subject
            </label>
            <select
              id="mark-subject"
              value={formSubject}
              onChange={(e) => setFormSubject(e.target.value as ExamSubject)}
              className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
            >
              {EXAM_SUBJECT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="mark-test-name"
              className="block text-xs font-medium text-[var(--muted)]"
            >
              Unit test / exam name
            </label>
            <input
              id="mark-test-name"
              type="text"
              maxLength={48}
              value={formTestName}
              onChange={(e) => setFormTestName(e.target.value)}
              placeholder="e.g. Unit Test 1, Midterm, JEE Mock 2"
              className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted-soft)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="mark-scored"
                className="block text-xs font-medium text-[var(--muted)]"
              >
                Marks scored
              </label>
              <input
                id="mark-scored"
                type="number"
                step="0.5"
                min={0}
                max={1000}
                value={formScored}
                onChange={(e) => setFormScored(e.target.value)}
                placeholder="42"
                className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono-tabular text-sm text-[var(--ink)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="mark-max"
                className="block text-xs font-medium text-[var(--muted)]"
              >
                Out of
              </label>
              <input
                id="mark-max"
                type="number"
                step="0.5"
                min={1}
                max={1000}
                value={formMax}
                onChange={(e) => setFormMax(e.target.value)}
                placeholder="50"
                className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono-tabular text-sm text-[var(--ink)]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="mark-date"
              className="block text-xs font-medium text-[var(--muted)]"
            >
              Test date
            </label>
            <input
              id="mark-date"
              type="date"
              max={todayKey}
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-[var(--danger)]">
              {formError}
            </p>
          )}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:bg-[var(--primary-hover)] cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Save Test Marks
          </button>
        </form>

        {/* Recorded tests list */}
        <section className="lg:col-span-7 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[var(--border)]">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Recorded test scores
            </h2>
            <span className="font-mono-tabular text-xs text-[var(--muted)]">
              {sortedMarks.length} {sortedMarks.length === 1 ? 'test' : 'tests'}
            </span>
          </div>

          {sortedMarks.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm text-[var(--muted)]">
                Your college unit tests and JEE mock scores will appear here once
                added.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {sortedMarks.map((entry) => (
                <li
                  key={entry.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--surface-hover)]/60"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-[var(--ink)] truncate">
                      {entry.testName}
                    </p>
                    <p className="text-xs text-[var(--muted)]">
                      <span>{EXAM_SUBJECT_MAP[entry.subject]}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{formatReadableDate(entry.dateKey)}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <p className="font-mono-tabular text-sm font-semibold text-[var(--ink)]">
                        {Math.round(entry.percentage * 10) / 10}%
                      </p>
                      <p className="font-mono-tabular text-xs text-[var(--muted)]">
                        {entry.scoredMarks} / {entry.maxMarks}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteTestMark(entry.id)}
                      aria-label={`Delete ${entry.testName}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted-soft)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Question Papers Library (below Recorded test scores) */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-[var(--ink)] flex items-center gap-2">
              <FileText
                className="h-4 w-4 text-[var(--primary)]"
                aria-hidden="true"
              />
              Question papers
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Organize JEE &amp; 1st PU papers by subject and name, attach PDFs,
              and launch interactive AI practice quizzes. Paper names &amp;
              details sync to your account; attached PDF files stay saved
              locally in this browser.
            </p>
          </div>
          <span className="font-mono-tabular text-xs text-[var(--muted)] shrink-0">
            {questionPapers.length}{' '}
            {questionPapers.length === 1 ? 'paper' : 'papers'}
          </span>
        </div>

        {/* Add Question Paper Form */}
        <form
          onSubmit={(e) => void handleSubmitPaper(e)}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/55 p-4 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-3 space-y-1.5">
              <span className="block text-xs font-medium text-[var(--muted)]">
                Exam / Track
              </span>
              <div
                role="group"
                aria-label="Question paper exam track"
                className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--surface)] border border-[var(--border)]"
              >
                {QUESTION_PAPER_TRACK_OPTIONS.map((opt) => {
                  const active = paperTrack === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaperTrack(opt.id)}
                      aria-pressed={active}
                      className={`h-8 rounded-md text-xs font-medium cursor-pointer ${
                        active
                          ? 'bg-[var(--primary)] text-[var(--on-primary)] font-semibold'
                          : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sm:col-span-3 space-y-1.5">
              <label
                htmlFor="paper-subject"
                className="block text-xs font-medium text-[var(--muted)]"
              >
                Subject
              </label>
              <select
                id="paper-subject"
                value={paperSubject}
                onChange={(e) =>
                  setPaperSubject(e.target.value as QuestionPaperSubject)
                }
                className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)]"
              >
                {QUESTION_PAPER_SUBJECT_OPTIONS.map((subj) => (
                  <option key={subj.id} value={subj.id}>
                    {subj.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4 space-y-1.5">
              <label
                htmlFor="paper-title"
                className="block text-xs font-medium text-[var(--muted)]"
              >
                Question paper name
              </label>
              <input
                id="paper-title"
                type="text"
                maxLength={80}
                value={paperTitle}
                onChange={(e) => setPaperTitle(e.target.value)}
                placeholder="e.g. 1st PU Midterm Set A, JEE Shift 1 Physics"
                className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted-soft)]"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label
                htmlFor="paper-date"
                className="block text-xs font-medium text-[var(--muted)]"
              >
                Date
              </label>
              <input
                id="paper-date"
                type="date"
                max={todayKey}
                value={paperDate}
                onChange={(e) => setPaperDate(e.target.value)}
                className="w-full h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={paperFileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handlePaperFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => paperFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                <Paperclip className="h-3.5 w-3.5 text-[var(--muted)]" aria-hidden="true" />
                {paperFile ? 'Change PDF' : 'Attach PDF (optional)'}
              </button>
              {paperFile && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ink)] bg-[var(--surface)] border border-[var(--border)] rounded-md px-2.5 py-1">
                  <span className="truncate max-w-[200px]">{paperFile.name}</span>
                  <button
                    type="button"
                    onClick={() => setPaperFile(null)}
                    aria-label="Remove PDF"
                    className="text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              )}
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Save Question Paper
            </button>
          </div>

          {paperError && (
            <p role="alert" className="text-xs font-medium text-[var(--danger)]">
              {paperError}
            </p>
          )}
        </form>

        {/* Track & Subject Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Filter question papers by exam track"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] self-start"
          >
            <button
              type="button"
              onClick={() => setPaperFilterTrack('all')}
              className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                paperFilterTrack === 'all'
                  ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              All
            </button>
            {QUESTION_PAPER_TRACK_OPTIONS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPaperFilterTrack(t.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  paperFilterTrack === t.id
                    ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Filter question papers by subject"
            className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] self-start"
          >
            <button
              type="button"
              onClick={() => setPaperFilterSubject('all')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                paperFilterSubject === 'all'
                  ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              All Subjects
            </button>
            {QUESTION_PAPER_SUBJECT_OPTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setPaperFilterSubject(s.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  paperFilterSubject === s.id
                    ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold border border-[var(--border)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Saved Question Papers List */}
        {filteredPapers.length === 0 ? (
          <div className="py-10 border border-dashed border-[var(--border)] rounded-lg text-center">
            <p className="text-sm text-[var(--muted)]">
              No question papers saved for this filter yet. Add a JEE or 1st PU
              paper above.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
            {filteredPapers.map((paper) => (
              <li
                key={paper.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[var(--primary-tint)] text-[var(--primary)]">
                      {QUESTION_PAPER_TRACK_MAP[paper.track]}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink)]">
                      {QUESTION_PAPER_SUBJECT_MAP[paper.subject]}
                    </span>
                    <p className="text-sm font-medium text-[var(--ink)] truncate">
                      {paper.title}
                    </p>
                  </div>
                  <p className="text-xs text-[var(--muted)] flex flex-wrap items-center gap-2">
                    <span>{formatReadableDate(paper.dateKey)}</span>
                    {paper.fileName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-[var(--ink)]">
                          <FileText className="h-3 w-3 text-[var(--primary)]" aria-hidden="true" />
                          {paper.fileName}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenQuestionPaperInAi(paper, 'quiz')}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold hover:bg-[var(--primary-hover)] cursor-pointer"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Practice Quiz
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenQuestionPaperInAi(paper, 'chat')}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                    Ask AI
                  </button>
                  {paper.hasLocalPdf && (
                    <button
                      type="button"
                      onClick={() => onDownloadQuestionPaper(paper)}
                      aria-label={`Download ${paper.title} PDF`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteQuestionPaper(paper.id)}
                    aria-label={`Delete ${paper.title}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted-soft)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
