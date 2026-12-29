import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EXERCISES } from '../content';
import { emptyProgress } from '../storage/progress';
import { RUN_MODE_KEY } from '../storage/runMode';
import { ExercisePage } from './ExercisePage';
import { Home } from './Home';
import { OsProvider } from './OsContext';
import { ProgressProvider } from './ProgressContext';

// The one-line switch in src/lib/vmFlag.ts, turned off.
vi.mock('../lib/vmFlag', () => ({ vmEnabled: false, vmTestedIn: () => true }));

const attempt = { provider: 'docker' as const, token: 'tfx-vm001', status: 'in-progress' as const, stepsPassed: [], predictions: {}, conceptCorrect: 0 };
const page = (children: React.ReactNode) =>
  render(
    <ProgressProvider initial={{ ...emptyProgress(), exercises: { 'E3.1': attempt } }}>
      <OsProvider>{children}</OsProvider>
    </ProgressProvider>,
  );

describe('issue 24: with the browser VM switched off', () => {
  afterEach(() => vi.restoreAllMocks());

  it('“Reset all progress” does not mention the VM’s files', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    page(<Home />);
    fireEvent.click(screen.getByRole('button', { name: 'Reset all progress' }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Reset all progress?'));
    expect(confirm).not.toHaveBeenCalledWith(expect.stringContaining('browser VM'));
  });

  it('E3.1 has no VM option, whatever was chosen before', () => {
    localStorage.setItem(RUN_MODE_KEY, 'browser');
    const exercise = EXERCISES.find((e) => e.id === 'E3.1');
    if (!exercise) throw new Error('no E3.1');
    page(<ExercisePage exercise={exercise} />);
    expect(screen.getByRole('heading', { name: 'Prerequisites' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Run in browser' })).not.toBeInTheDocument();
  });
});
