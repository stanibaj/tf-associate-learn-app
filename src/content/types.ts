import type { Check } from '../engine';

export type Provider = 'docker' | 'gcp';
export type Objective = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface PlanCountsAnswer {
  add: number;
  change: number;
  destroy: number;
  import?: number;
}

/**
 * Questions. `planCounts` carries `expected`, recorded from a real run, so a
 * prediction can be scored (the spec's type had no answer field; see DECISIONS.md).
 */
export type Question =
  | { kind: 'single'; prompt: string; options: string[]; answer: number; explain: string }
  | { kind: 'multi'; prompt: string; options: string[]; answers: number[]; explain: string }
  | { kind: 'truefalse'; prompt: string; answer: boolean; explain: string }
  | { kind: 'planCounts'; prompt: string; expected: PlanCountsAnswer; explain: string };

/** A link to official documentation (provider resource pages, Terraform language and CLI docs). */
export interface DocLink {
  label: string;
  url: string;
}

/** Markdown bodies may contain {{token}}. `docs` are shown under the instruction. */
export type Step =
  | { kind: 'instruction'; body: string; docs?: DocLink[] }
  | { kind: 'predict'; id: string; question: Question }
  | { kind: 'paste'; id: string; label: string; command: string; format: 'json' | 'text'; checks: Check[] }
  | { kind: 'compare'; predictId: string; pasteId: string; explain: string };

export interface StarterFile {
  path: string;
  content: string;
}

export interface Variant {
  /** Set when the exercise works in the browser VM (src/vm/), with the ports it serves that can be previewed. */
  vm?: { previewPorts: number[] };
  /** Why a Docker variant runs on the learner's own machine only; shown on the page. */
  noVm?: string;
  prerequisites: string[];
  starterFiles?: StarterFile[];
  /** Reference docs for the syntax this variant needs; provider links pinned to the recorded provider version. */
  docs: DocLink[];
  steps: Step[];
  /** Markdown; always ends with terraform destroy. */
  cleanup: string;
}

export interface Exercise {
  id: string;
  objective: Objective;
  title: string;
  summary: string;
  minutes: number;
  concepts: string[];
  variants: Partial<Record<Provider, Variant>>;
  conceptQuestions: Question[];
  passRule: { allChecks: true; minConceptCorrect: number };
}

export const OBJECTIVES: Record<Objective, string> = {
  1: 'Infrastructure as Code (IaC) with Terraform',
  2: 'Terraform fundamentals',
  3: 'Core Terraform workflow',
  4: 'Terraform configuration',
  5: 'Terraform modules',
  6: 'Terraform state management',
  7: 'Maintain infrastructure with Terraform',
  8: 'HCP Terraform',
};
