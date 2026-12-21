import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Markdown } from './markdown';

describe('Markdown links', () => {
  it('leaves sentence punctuation after a URL out of the link', () => {
    render(<Markdown text="Open http://localhost:8080: you should see nginx. Docs at https://developer.hashicorp.com/terraform." />);
    expect(screen.getByRole('link', { name: 'http://localhost:8080' })).toHaveAttribute('href', 'http://localhost:8080');
    expect(screen.getByRole('link', { name: 'https://developer.hashicorp.com/terraform' })).toHaveAttribute('href', 'https://developer.hashicorp.com/terraform');
  });
  it('keeps paths and anchors', () => {
    render(<Markdown text="See https://developer.hashicorp.com/terraform/cli/commands/plan#planning-modes for modes." />);
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://developer.hashicorp.com/terraform/cli/commands/plan#planning-modes');
  });
});
