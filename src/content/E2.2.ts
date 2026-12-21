import type { Exercise } from './types';

export const E2_2: Exercise = {
  id: 'E2.2',
  objective: 2,
  title: 'How Terraform talks to providers',
  summary: 'The plugin model, registry addresses and tiers, and provider aliases.',
  minutes: 10,
  concepts: ['provider plugins', 'Terraform Registry', 'provider tiers', 'provider alias', 'providers in modules'],
  variants: {},
  conceptQuestions: [
    {
      kind: 'single',
      prompt: 'How does Terraform core work with a provider such as kreuzwerker/docker?',
      options: [
        'The provider is compiled into the Terraform binary',
        'The provider is a separate plugin binary that Terraform starts and talks to over RPC',
        'Terraform calls the provider’s REST API on the registry',
        'Terraform runs the provider inside Docker',
      ],
      answer: 1,
      explain: 'Providers are plugins. Init downloads them, and Terraform core runs them as separate processes. Core builds the graph and the plan; providers translate resources into API calls.',
    },
    {
      kind: 'single',
      prompt: 'Where does `terraform init` put downloaded providers?',
      options: ['~/.terraform.d/plugins, always', '.terraform/providers in the working directory', '/usr/local/bin', 'Inside the state file'],
      answer: 1,
      explain: 'Init installs providers into `.terraform/providers` in the working directory, unless a plugin cache directory is configured. Keep `.terraform` out of version control.',
    },
    {
      kind: 'single',
      prompt: 'You need a second configuration of the google provider for another region. How do you declare it and use it?',
      options: [
        'A second `provider "google"` block with `alias = "eu"`; resources choose it with `provider = google.eu`',
        'A second `required_providers` entry named google2',
        'A variable named provider_region',
        'It isn’t possible: one provider, one configuration',
      ],
      answer: 0,
      explain: 'An alias makes an additional configuration. Resources without a `provider` argument use the default, unaliased one.',
    },
    {
      kind: 'truefalse',
      prompt: 'Every provider needs a `provider` block in the configuration.',
      answer: false,
      explain: 'If a provider needs no settings, Terraform uses an empty default configuration. The Docker exercises have no provider block: the docker provider connects to the local socket by default.',
    },
    {
      kind: 'single',
      prompt: 'On the Terraform Registry, which tier is kreuzwerker/docker?',
      options: ['Official, maintained by HashiCorp', 'Partner', 'Community', 'Archived'],
      answer: 2,
      explain: 'kreuzwerker/docker is a community provider, published by its maintainers. hashicorp/google and hashicorp/random are official. Tier says who maintains it, not whether it works.',
    },
    {
      kind: 'single',
      prompt: 'A module needs the aliased `google.eu` configuration. How does the caller pass it?',
      options: [
        'providers = { google = google.eu } in the module block',
        'provider = google.eu in the module block',
        'The module reads it automatically',
        'With a variable of type provider',
      ],
      answer: 0,
      explain: 'The `providers` map in a module block assigns the caller’s provider configurations to the names the module uses. Without it, the module inherits the default configurations.',
    },
  ],
  passRule: { allChecks: true, minConceptCorrect: 4 },
};
