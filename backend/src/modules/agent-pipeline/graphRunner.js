/**
 * Lightweight, zero-dependency, Postgres-checkpointed cyclic StateGraph runner (Option B).
 * Supports directed transitions, conditional feedback loops (Critic -> Fix), and step-level reruns.
 */

export const AGENT_PIPELINE_STEPS = [
  { id: 'manager_init', number: 0, label: 'Manager & Anti-Repeat Audit', formats: ['TEXT', 'GRAPHIC', 'CAROUSEL', 'VIDEO'] },
  { id: 'novelty_scout', number: 1, label: 'Novelty & Angle Scout', formats: ['TEXT', 'GRAPHIC', 'CAROUSEL', 'VIDEO'] },
  { id: 'story_concept', number: 2, label: 'Analogy & Story Concept', formats: ['TEXT', 'GRAPHIC', 'CAROUSEL', 'VIDEO'] },
  { id: 'script_writer', number: 3, label: 'Copy, Script & Pacing Writer', formats: ['TEXT', 'GRAPHIC', 'CAROUSEL', 'VIDEO'] },
  { id: 'art_director', number: 4, label: 'Visual Theme & Art Director', formats: ['GRAPHIC', 'CAROUSEL', 'VIDEO'] },
  { id: 'custom_illustrator', number: 5, label: 'Custom SVG Prop Illustrator', formats: ['GRAPHIC', 'CAROUSEL', 'VIDEO'] },
  { id: 'voice_timing', number: 6, label: 'Voice & Word-Sync Planner', formats: ['VIDEO'] },
  { id: 'thumbnail_designer', number: 7, label: 'Clickbait Thumbnail Designer', formats: ['CAROUSEL', 'VIDEO'] },
  { id: 'qa_critic', number: 8, label: 'Anti-Hallucination & Diversity Critic', formats: ['TEXT', 'GRAPHIC', 'CAROUSEL', 'VIDEO'] },
];

export function buildInitialAgentTrace({ format = 'VIDEO', existingTrace = null, startFromStep = null } = {}) {
  const activeDefs = AGENT_PIPELINE_STEPS.filter((s) => s.formats.includes(format));
  const prevSteps = Array.isArray(existingTrace?.steps) ? existingTrace.steps : [];
  const startIdx = startFromStep ? activeDefs.findIndex((s) => s.id === startFromStep) : 0;
  const resetFromIdx = startIdx >= 0 ? startIdx : 0;

  return {
    version: 1,
    format,
    status: 'RUNNING',
    currentStep: activeDefs[resetFromIdx]?.id || 'manager_init',
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    completedAt: null,
    revisionCount: Number(existingTrace?.revisionCount || 0),
    antiRepeatSummary: existingTrace?.antiRepeatSummary || null,
    steps: activeDefs.map((def, idx) => {
      const prior = prevSteps.find((p) => p.id === def.id);
      if (startFromStep && idx < resetFromIdx && prior && prior.status === 'DONE') {
        return prior;
      }
      return {
        id: def.id,
        number: def.number,
        label: def.label,
        status: 'PENDING',
        attemptCount: 0,
        summary: '',
        output: null,
        instruction: idx === resetFromIdx ? prior?.instruction || '' : '',
        startedAt: null,
        finishedAt: null,
        durationMs: null,
        error: null,
      };
    }),
  };
}

function updateStepInTrace(trace, stepId, patch) {
  return {
    ...trace,
    updatedAt: new Date().toISOString(),
    steps: trace.steps.map((step) => (step.id === stepId ? { ...step, ...patch } : step)),
  };
}

/**
 * Execute a stateful directed graph with cycle retries and Postgres checkpoint hooks.
 */
export async function runAgentGraph({
  nodes,
  edges,
  startNode = 'manager_init',
  initialState = {},
  trace,
  onCheckpoint,
  maxSteps = 22,
}) {
  let state = { ...initialState };
  let currentTrace = trace;
  let currentNode = startNode;
  let executionCount = 0;

  while (currentNode && currentNode !== 'END') {
    executionCount += 1;
    if (executionCount > maxSteps) {
      throw new Error(`Agent graph exceeded maximum step budget (${maxSteps})`);
    }

    const nodeFn = nodes[currentNode];
    if (typeof nodeFn !== 'function') {
      throw new Error(`Missing agent graph node: ${currentNode}`);
    }

    const existingStep = currentTrace.steps.find((s) => s.id === currentNode);
    const attemptCount = Number(existingStep?.attemptCount || 0) + 1;
    const stepStartedAt = Date.now();

    currentTrace = {
      ...updateStepInTrace(currentTrace, currentNode, {
        status: attemptCount > 1 ? 'RETRYING' : 'RUNNING',
        attemptCount,
        startedAt: new Date(stepStartedAt).toISOString(),
        error: null,
      }),
      currentStep: currentNode,
      status: 'RUNNING',
    };
    if (onCheckpoint) {
      await onCheckpoint(currentTrace, state);
    }

    try {
      const result = await nodeFn(state);
      state = { ...state, ...(result?.statePatch || {}) };

      const durationMs = Math.max(1, Date.now() - stepStartedAt);
      currentTrace = updateStepInTrace(currentTrace, currentNode, {
        status: 'DONE',
        summary: String(result?.summary || '').slice(0, 260),
        output: result?.output !== undefined ? result.output : null,
        finishedAt: new Date().toISOString(),
        durationMs,
        error: null,
      });

      if (result?.tracePatch) {
        currentTrace = { ...currentTrace, ...result.tracePatch };
      }
      if (onCheckpoint) {
        await onCheckpoint(currentTrace, state);
      }

      const edge = edges[currentNode];
      currentNode = typeof edge === 'function' ? edge(state) : edge || 'END';
    } catch (err) {
      const durationMs = Math.max(1, Date.now() - stepStartedAt);
      currentTrace = {
        ...updateStepInTrace(currentTrace, currentNode, {
          status: 'FAILED',
          finishedAt: new Date().toISOString(),
          durationMs,
          error: String(err?.message || 'Agent step failed').slice(0, 300),
        }),
        status: 'FAILED',
      };
      if (onCheckpoint) {
        await onCheckpoint(currentTrace, state);
      }
      throw err;
    }
  }

  currentTrace = {
    ...currentTrace,
    status: 'DONE',
    currentStep: 'COMPLETED',
    completedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (onCheckpoint) {
    await onCheckpoint(currentTrace, state);
  }

  return { state, trace: currentTrace };
}
