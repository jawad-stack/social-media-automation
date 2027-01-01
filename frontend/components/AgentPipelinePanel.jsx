'use client';

import { useState } from 'react';
import { Bot, CheckCircle2, Clock, Loader2, RefreshCw, Sparkles, XCircle } from 'lucide-react';

function StatusBadge({ status }) {
  if (status === 'DONE') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
        <CheckCircle2 className="h-3 w-3" /> Done
      </span>
    );
  }
  if (status === 'RUNNING' || status === 'RETRYING') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-[#0a66c2]">
        <Loader2 className="h-3 w-3 animate-spin" /> {status === 'RETRYING' ? 'Revising' : 'Running'}
      </span>
    );
  }
  if (status === 'FAILED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
        <XCircle className="h-3 w-3" /> Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
      <Clock className="h-3 w-3" /> Pending
    </span>
  );
}

export default function AgentPipelinePanel({ agentTrace, onRerunStep, busy }) {
  const [expandedStepId, setExpandedStepId] = useState('custom_illustrator');
  const [instructionsByStep, setInstructionsByStep] = useState({});

  if (!agentTrace || !Array.isArray(agentTrace.steps)) {
    return null;
  }

  const isRunning = agentTrace.status === 'RUNNING';
  const antiRepeat = agentTrace.antiRepeatSummary;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0a66c2]/10 text-[#0a66c2]">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-900">
              Agentic Pipeline · {agentTrace.format || 'CONTENT'}
            </h3>
            <p className="text-[11px] text-slate-500">
              {antiRepeat
                ? `Manager checked ${antiRepeat.checkedPosts || 0} recent posts · Banned ${antiRepeat.bannedAnalogiesCount || 0} repeated analogies & ${(antiRepeat.bannedThemes || []).length} recent themes`
                : 'Manager enforcing per-post visual & story uniqueness'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {Number(agentTrace.revisionCount) > 0 && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
              QA Revised ×{agentTrace.revisionCount}
            </span>
          )}
          <StatusBadge status={agentTrace.status} />
        </div>
      </div>

      {agentTrace.error && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {agentTrace.error}
        </div>
      )}

      <div className="mt-3 space-y-2">
        {agentTrace.steps.map((step) => {
          const isOpen = expandedStepId === step.id || step.status === 'RUNNING';
          const palette = step.output?.palettePreview;
          const illustrations = Array.isArray(step.output?.illustrations)
            ? step.output.illustrations
            : [];
          const canRerun = step.id !== 'manager_init' && !isRunning;

          return (
            <div
              key={step.id}
              className={`rounded-lg border transition ${
                step.status === 'RUNNING' || step.status === 'RETRYING'
                  ? 'border-blue-300 bg-blue-50/40'
                  : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <button
                  type="button"
                  onClick={() => setExpandedStepId(isOpen ? '' : step.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-bold text-white">
                    {step.number}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900">{step.label}</span>
                      {step.durationMs && (
                        <span className="text-[10px] text-slate-400">
                          {(step.durationMs / 1000).toFixed(1)}s
                        </span>
                      )}
                    </div>
                    {step.summary && (
                      <p className="truncate text-[11px] text-slate-600">{step.summary}</p>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-2">
                  <StatusBadge status={step.status} />
                  {canRerun && onRerunStep && (
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() =>
                        onRerunStep(step.id, (instructionsByStep[step.id] || '').trim())
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      title="Re-run from this agent downstream"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Re-run
                    </button>
                  )}
                </div>
              </div>

              {isOpen && (
                <div className="space-y-2 border-t border-slate-200/80 bg-white px-3 py-2.5 text-[11px] text-slate-700">
                  {step.id === 'story_concept' && step.output && (
                    <div className="space-y-1">
                      <p>
                        <strong className="text-slate-900">Metaphor:</strong>{' '}
                        {step.output.everydayMetaphor}
                      </p>
                      {Array.isArray(step.output.metaphorProps) && (
                        <div className="flex flex-wrap gap-1">
                          {step.output.metaphorProps.map((p, idx) => (
                            <span
                              key={idx}
                              className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 border border-amber-200"
                            >
                              {p}
                            </span>
                          ))}
                        </div>
                      )}
                      {step.output.binaryDebateQuestion && (
                        <p>
                          <strong className="text-slate-900">Debate Hook:</strong>{' '}
                          {step.output.binaryDebateQuestion}
                        </p>
                      )}
                    </div>
                  )}

                  {step.id === 'art_director' && step.output && (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {step.output.chosenEngine && (
                          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                            Engine: {step.output.chosenEngine}
                          </span>
                        )}
                        {step.output.targetVisualCount && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            Custom Visuals: {step.output.targetVisualCount}
                          </span>
                        )}
                        <span className="font-semibold text-slate-900">
                          {step.output.themeName} ({step.output.themeId})
                        </span>
                        {palette && (
                          <span className="inline-flex items-center gap-1">
                            {[palette.bg, palette.accent, palette.secondary, palette.highlight].map(
                              (col, i) => (
                                <span
                                  key={i}
                                  className="inline-block h-3.5 w-3.5 rounded-full border border-slate-300"
                                  style={{ backgroundColor: col }}
                                  title={col}
                                />
                              )
                            )}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600">{step.output.visualRationale}</p>
                    </div>
                  )}

                  {step.id === 'custom_illustrator' && illustrations.length > 0 && (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {illustrations.map((ill, idx) => (
                        <div
                          key={ill.slotKey || idx}
                          className="overflow-hidden rounded-lg border border-slate-200 bg-slate-900 p-1.5"
                        >
                          <div
                            className="aspect-[16/10] w-full overflow-hidden rounded bg-slate-950"
                            dangerouslySetInnerHTML={{ __html: ill.svgMarkup }}
                          />
                          <p className="mt-1 truncate text-[10px] font-medium text-slate-200">
                            {ill.slotKey}: {ill.conceptTitle}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {step.id === 'thumbnail_designer' && step.output && (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                          Style: {step.output.stylePreset}
                        </span>
                        <span className="font-bold text-slate-900">
                          {step.output.topLine} / {step.output.accentLine}
                        </span>
                      </div>
                      <p className="text-slate-600">
                        <strong>Banner:</strong> {step.output.bottomBanner} · <strong>Stamps:</strong> {step.output.leftStamp} / {step.output.rightStamp}
                      </p>
                    </div>
                  )}

                  {step.output &&
                    step.id !== 'story_concept' &&
                    step.id !== 'art_director' &&
                    step.id !== 'custom_illustrator' &&
                    step.id !== 'thumbnail_designer' && (
                      <pre className="max-h-32 overflow-auto rounded bg-slate-50 p-2 text-[10px] text-slate-600">
                        {JSON.stringify(step.output, null, 2)}
                      </pre>
                    )}

                  {canRerun && onRerunStep && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        value={instructionsByStep[step.id] || ''}
                        onChange={(e) =>
                          setInstructionsByStep((prev) => ({ ...prev, [step.id]: e.target.value }))
                        }
                        placeholder="Optional instruction to steer this step (e.g. 'Use airport gate analogy')..."
                        className="flex-1 rounded-md border border-slate-300 px-2 py-1 text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() =>
                          onRerunStep(step.id, (instructionsByStep[step.id] || '').trim())
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        <Sparkles className="h-3 w-3" />
                        Re-run From Step {step.number}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
