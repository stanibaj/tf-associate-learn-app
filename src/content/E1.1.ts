import type { Exercise } from './types';

export const E1_1: Exercise = {
  id: 'E1.1',
  objective: 1,
  title: 'Infrastructure as Code concepts',
  summary: 'Declarative vs imperative, idempotency, multi-cloud workflows and why Terraform keeps state.',
  minutes: 10,
  concepts: ['Infrastructure as Code', 'declarative', 'idempotency', 'multi-cloud', 'state'],
  variants: {},
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'Terraform configuration is declarative. What does that mean?',
      options: [
        'You list the commands to run, in order',
        'You describe the end state you want, and Terraform works out the steps to reach it',
        'Terraform asks for confirmation before every API call',
        'Configuration files are declared in a central registry',
      ],
      answer: 1,
      explain: 'Declarative code says what should exist. Terraform compares that with the current state and plans the creates, updates and deletes. An imperative script says how, step by step.',
    },
    {
      kind: 'truefalse',
      prompt: 'If you run `terraform apply` twice in a row with no changes to the configuration or the infrastructure, the second run creates everything again.',
      answer: false,
      explain: 'Applying is idempotent: once reality matches the configuration, the next plan is “No changes”. You saw this after every apply in the hands-on exercises.',
    },
    {
      kind: 'multi',
      prompt: 'Which are benefits of managing infrastructure as code? Select all that apply.',
      options: [
        'Changes can be reviewed and versioned like application code',
        'The same configuration can build identical environments again',
        'No one ever needs to test infrastructure changes',
        'The code documents what exists and how it’s configured',
      ],
      answers: [0, 1, 3],
      explain: 'IaC brings review, history, repeatability and living documentation. It doesn’t remove the need for testing; plans, validation and tests still matter.',
    },
    {
      kind: 'single',
      prompt: 'What is the main purpose of Terraform state?',
      options: [
        'To back up the configuration files',
        'To map each resource in the configuration to the real object it manages, with its attributes',
        'To store provider credentials',
        'To record who ran each command',
      ],
      answer: 1,
      explain: 'State binds `docker_container.web` to one real container ID. It also stores attributes and dependencies, so Terraform can plan changes and destroy in the right order.',
    },
    {
      kind: 'single',
      prompt: 'What does Terraform offer a team that uses several clouds?',
      options: [
        'One configuration that deploys the same resources to any cloud unchanged',
        'One language and workflow (init, plan, apply) across all providers',
        'Automatic translation of resources between clouds',
        'A single API that replaces each cloud’s API',
      ],
      answer: 1,
      explain: 'Each cloud still has its own resource types, such as google_storage_bucket or aws_s3_bucket. What carries over is the language, the workflow, state and modules.',
    },
    {
      kind: 'single',
      prompt: 'A change can’t be made in place, so Terraform destroys the old object and creates a new one. Which approach is that?',
      options: ['Mutable infrastructure', 'Immutable infrastructure', 'Configuration drift', 'Imperative provisioning'],
      answer: 1,
      explain: 'Replacing instead of modifying is the immutable approach. It avoids drift between servers that were changed by hand over time.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 4 },
};
