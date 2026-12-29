import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../content';
import { emptyProgress } from '../storage/progress';
import { ExercisePage } from './ExercisePage';
import { OsProvider } from './OsContext';
import { ProgressProvider } from './ProgressContext';

const notStarted = (id: string) => {
  const exercise = EXERCISES.find((e) => e.id === id);
  if (!exercise) throw new Error(`no ${id}`);
  render(
    <ProgressProvider initial={emptyProgress()}>
      <OsProvider>
        <ExercisePage exercise={exercise} />
      </OsProvider>
    </ProgressProvider>,
  );
};

describe('issue 24: prerequisites before “Start exercise”', () => {
  it('says the browser needs none of them where it is offered', () => {
    notStarted('E3.1');
    expect(screen.getByText(/These are for your own machine\. “Run in browser”/)).toBeInTheDocument();
  });

  it('says nothing about the browser where it isn’t', () => {
    notStarted('E6.4');
    expect(screen.queryByText(/Run in browser/)).not.toBeInTheDocument();
  });
});
