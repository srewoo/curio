import type { ChapterMastery, Concept } from '@/types/mastery';
import type { LearningPath, PathStep, Recommendation, StepStatus } from '@/types/path';
import { isMastered, isStruggling, masteryOf } from '@/lib/mastery/mastery';
import { isDue } from '@/lib/mastery/scheduler';

// Pure path logic: repair a model-proposed path, then derive each step's status
// and the single next thing to do from local mastery data. Re-planning is
// local and free — no LLM call when the child's progress changes.

export interface RawStep {
  readonly conceptId: string;
  readonly objective: string;
  readonly prerequisites: readonly string[];
}

// Keep only known concepts, once each, in the proposed order; append any the
// model forgot; and keep only prerequisites that come EARLIER, which makes the
// graph acyclic by construction.
export function repairPath(raw: readonly RawStep[], concepts: readonly Concept[]): PathStep[] {
  const known = new Map(concepts.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const steps: PathStep[] = [];
  const push = (id: string, objective: string, prereqs: readonly string[]): void => {
    const earlier = [...new Set(prereqs.filter((p) => seen.has(p) && p !== id))];
    steps.push({ conceptId: id, objective, prerequisites: earlier });
    seen.add(id);
  };
  for (const s of raw) {
    if (!known.has(s.conceptId) || seen.has(s.conceptId)) continue;
    push(s.conceptId, s.objective.trim() || `I can explain ${known.get(s.conceptId)!.name}.`, s.prerequisites);
  }
  for (const c of concepts) if (!seen.has(c.id)) push(c.id, `I can explain ${c.name}.`, []);
  return steps;
}

export function stepStatus(step: PathStep, chapter: ChapterMastery | null, now: Date): StepStatus {
  const st = chapter?.states[step.conceptId];
  if (st && isDue(st, now)) return 'due';
  if (isMastered(st)) return 'mastered';
  if (st && st.attempts.length > 0) return 'learning';
  const prereqsStarted = step.prerequisites.every((p) => masteryOf(chapter?.states[p]) >= 0.5);
  return prereqsStarted ? 'ready' : 'later';
}

// One recommendation, in priority order:
// 1. a struggling concept's weakest unmastered prerequisite (fix the foundation),
// 2. anything due for review, 3. a concept already in progress,
// 4. the first ready step, 5. the first step at all; else done.
export function recommend(path: LearningPath, chapter: ChapterMastery | null, now: Date): Recommendation {
  const states = chapter?.states ?? {};
  for (const step of path.steps) {
    if (!isStruggling(states[step.conceptId])) continue;
    const weak = step.prerequisites
      .filter((p) => !isMastered(states[p]))
      .sort((a, b) => masteryOf(states[a]) - masteryOf(states[b]))[0];
    return { conceptId: weak ?? step.conceptId, reason: 'shore-up' };
  }
  const statuses = path.steps.map((s) => ({ id: s.conceptId, status: stepStatus(s, chapter, now) }));
  const pick = (status: StepStatus): string | undefined => statuses.find((s) => s.status === status)?.id;
  const due = pick('due');
  if (due) return { conceptId: due, reason: 'due' };
  const learning = pick('learning');
  if (learning) return { conceptId: learning, reason: 'continue' };
  const ready = pick('ready') ?? pick('later');
  return ready ? { conceptId: ready, reason: 'next' } : { conceptId: null, reason: 'done' };
}

export function pathPercent(path: LearningPath, chapter: ChapterMastery | null): number {
  if (path.steps.length === 0) return 0;
  const done = path.steps.filter((s) => isMastered(chapter?.states[s.conceptId])).length;
  return Math.round((done / path.steps.length) * 100);
}

// The tutor request behind every "Learn" action (path step, placement results).
export function teachPrompt(conceptName: string): string {
  return `Teach me about "${conceptName}" from this chapter, step by step.`;
}
