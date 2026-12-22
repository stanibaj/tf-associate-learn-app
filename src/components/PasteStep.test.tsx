import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { runChecks, type CheckResult } from '../engine';
import { PasteStep } from './PasteStep';

const step = {
  kind: 'paste' as const,
  id: 'lock',
  label: 'Lock file',
  command: 'cat x',
  format: 'text' as const,
  checks: [{ kind: 'textMatches' as const, regex: 'good', describe: 'The word good', hint: 'Fix it.' }],
};

function Harness() {
  const [text, setText] = useState('');
  const [results, setResults] = useState<CheckResult[]>();
  return <PasteStep step={step} token="tfx-abcde" text={text} results={results} passedEarlier={false} onText={setText} onCheck={() => setResults(runChecks(text, step.checks, { token: 'tfx-abcde', format: 'text' }))} />;
}

describe('PasteStep', () => {
  it('shows that every check ran, and says when the paste is the same as last time', () => {
    render(<Harness />);
    const box = screen.getByRole('textbox');
    const check = screen.getByRole('button', { name: 'Check' });
    fireEvent.change(box, { target: { value: 'bad' } });
    fireEvent.click(check);
    expect(screen.getByText(/^Check 1, /)).toBeInTheDocument();
    expect(screen.queryByText(/same text/)).not.toBeInTheDocument();

    // Pasting the same output again: the result can't change, so say why.
    fireEvent.click(check);
    expect(screen.getByText(/^Check 2, .*same text as the check before/)).toBeInTheDocument();

    // Editing marks the result as old; checking again replaces it.
    fireEvent.change(box, { target: { value: 'good' } });
    expect(screen.getByText(/text has changed since this check/)).toBeInTheDocument();
    fireEvent.click(check);
    expect(screen.getByText(/^Check 3, /)).not.toHaveTextContent(/same text|has changed/);
    expect(screen.getByText('Pass:')).toBeInTheDocument();
  });
});
