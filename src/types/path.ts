// Learning path for one chapter (inspired by DeepTutor's mastery path): the
// chapter's concepts in teaching order, each with a learner-facing objective and
// the concepts it builds on. Generated once; progress comes from mastery.

export interface PathStep {
  readonly conceptId: string;
  readonly objective: string; // "I can explain why…" — shown to the child
  readonly prerequisites: readonly string[]; // concept ids that come earlier
}

export interface LearningPath {
  readonly chapterKey: string;
  readonly steps: readonly PathStep[];
  readonly createdAt: string;
}

export type StepStatus = 'mastered' | 'due' | 'learning' | 'ready' | 'later';

export type RecommendationReason = 'shore-up' | 'due' | 'continue' | 'next' | 'done';

export interface Recommendation {
  readonly conceptId: string | null; // null when everything is mastered
  readonly reason: RecommendationReason;
}
