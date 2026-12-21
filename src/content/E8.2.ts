import type { Exercise } from './types';

export const E8_2: Exercise = {
  id: 'E8.2',
  objective: 8,
  title: 'HCP Terraform: projects, variable sets, policies',
  summary: 'How HCP Terraform organises workspaces, shares variables and enforces policy.',
  minutes: 10,
  concepts: ['HCP Terraform organization', 'projects', 'workspaces', 'variable sets', 'Sentinel and OPA policies', 'run workflows'],
  variants: {},
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'What is a project in HCP Terraform?',
      options: [
        'Another name for a workspace',
        'A group of workspaces in an organization, used to organize them and grant teams access together',
        'A Git repository connected to a workspace',
        'A policy set',
      ],
      answer: 1,
      explain: 'Organizations contain projects, and projects contain workspaces. Team permissions and variable sets can be scoped to a project.',
    },
    {
      kind: 'truefalse',
      prompt: 'An HCP Terraform workspace is the same thing as a CLI workspace created with `terraform workspace new`.',
      answer: false,
      explain: 'An HCP Terraform workspace has its own state, variables, run history and permissions, and usually its own configuration. CLI workspaces only split the state of one working directory.',
    },
    {
      kind: 'single',
      prompt: 'What is a variable set for?',
      options: [
        'Declaring input variables in HCL',
        'Sharing the same variables, such as cloud credentials, across many workspaces or projects',
        'Storing state outputs',
        'Overriding provider versions',
      ],
      answer: 1,
      explain: 'Variable sets let you define variables once and apply them to several workspaces, a project, or the whole organization.',
    },
    {
      kind: 'single',
      prompt: 'A workspace sets `region`, and a non-priority variable set applied to it also sets `region`. Which value wins?',
      options: ['The variable set', 'The workspace-specific variable', 'Whichever was created last', 'The run fails'],
      answer: 1,
      explain: 'Workspace-specific variables overwrite variables from variable sets with the same key, unless the variable set is marked as priority.',
    },
    {
      kind: 'single',
      prompt: 'When do Sentinel or OPA policies run in an HCP Terraform run?',
      options: ['Before the plan', 'After the plan and before the apply', 'After the apply', 'Only when the run fails'],
      answer: 1,
      explain: 'Policies evaluate the plan, so a non-compliant change can be stopped before anything is applied.',
    },
    {
      kind: 'multi',
      prompt: 'Which are Sentinel enforcement levels? Select all that apply.',
      options: ['advisory', 'soft-mandatory', 'hard-mandatory', 'optional'],
      answers: [0, 1, 2],
      explain: 'Sentinel has advisory (warn only), soft-mandatory (an authorized user can override) and hard-mandatory. OPA policies use advisory and mandatory.',
    },
    {
      kind: 'single',
      prompt: 'Which run workflows does HCP Terraform support?',
      options: ['Only VCS-driven', 'VCS-driven, CLI-driven and API-driven', 'Only API-driven', 'Only runs started in the web UI'],
      answer: 1,
      explain: 'Runs can start from commits to a connected repository, from `terraform plan`/`apply` with a cloud block, or from the API.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 5 },
};
