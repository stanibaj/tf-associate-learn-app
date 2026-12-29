import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../src/content';

const SET_PROJECT = 'gcloud config set project YOUR_PROJECT_ID';

describe('issue 33: gcloud commands need a project', () => {
  it('every GCP variant that runs gcloud says to set its project', () => {
    for (const ex of EXERCISES) {
      const gcp = ex.variants.gcp;
      if (gcp && JSON.stringify([gcp.steps, gcp.cleanup]).includes('gcloud ')) expect(gcp.prerequisites.join('\n'), ex.id).toContain(SET_PROJECT);
    }
  });

  it('E4.6 says so where it gives the command that creates the network', () => {
    const steps = EXERCISES.find((e) => e.id === 'E4.6')?.variants.gcp?.steps ?? [];
    const create = steps.flatMap((s) => (s.kind === 'instruction' && s.body.includes('gcloud compute networks create') ? [s.body] : []));
    expect(create).toHaveLength(1);
    expect(create[0]).toContain(SET_PROJECT);
  });
});
