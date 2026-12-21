import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { DockerHelp } from './DockerHelp';
import { OsProvider } from './OsContext';

describe('DockerHelp', () => {
  it('explains the permission denied error with the fix and the official guides', async () => {
    render(<OsProvider><DockerHelp /></OsProvider>);
    await userEvent.click(screen.getByText(/permission denied/, { selector: 'summary' }));
    expect(screen.getByText('sudo usermod -aG docker $USER')).toBeInTheDocument();
    expect(screen.getByText('newgrp docker')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /non-root user/ })).toHaveAttribute('href', 'https://docs.docker.com/engine/install/linux-postinstall/#manage-docker-as-a-non-root-user');
    expect(screen.getByRole('link', { name: /install Docker Engine/ })).toHaveAttribute('href', 'https://docs.docker.com/engine/install/');
  });
  it('points Windows users to Docker Desktop instead', async () => {
    render(<OsProvider><DockerHelp /></OsProvider>);
    await userEvent.click(screen.getByLabelText('Windows (PowerShell)'));
    await userEvent.click(screen.getByText(/permission denied/, { selector: 'summary' }));
    expect(screen.getByRole('link', { name: /Docker Desktop/ })).toHaveAttribute('href', 'https://docs.docker.com/desktop/');
    expect(screen.queryByText('newgrp docker')).not.toBeInTheDocument();
  });
});
