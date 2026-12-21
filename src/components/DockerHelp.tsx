import { DOCS } from '../content/docs';
import { CommandLine } from './CommandLine';
import { DocLinks } from './DocLinks';
import { OsSwitch, useOs } from './OsContext';

/** Help for the most common Docker setup problem: docker only works with sudo. */
export function DockerHelp() {
  const { os } = useOs();
  return (
    <details className="help">
      <summary>
        <code>docker ps</code> says “permission denied”, or Terraform can’t reach the Docker daemon?
      </summary>
      <div className="help-body">
        <p>
          Terraform talks to Docker as your user, not through sudo. If <code>docker ps</code> only works with <code>sudo</code>, Terraform fails with
          “permission denied while trying to connect to the Docker daemon socket”.
        </p>
        <OsSwitch name="os-docker-help" />
        {os === 'unix' ? (
          <>
            <ol className="setup-steps">
              <li>
                Add yourself to the <code>docker</code> group (once):
                <CommandLine command="sudo usermod -aG docker $USER" />
              </li>
              <li>
                Log out and back in, so your session picks up the new group. Or, for the current terminal only:
                <CommandLine command="newgrp docker" />
              </li>
              <li>
                Check that it works without sudo:
                <CommandLine command="docker ps" />
              </li>
            </ol>
            <p className="hint">
              Members of the <code>docker</code> group can control the Docker daemon, which is as powerful as root. On macOS, Docker Desktop needs none of this.
            </p>
            <DocLinks links={[DOCS.dockerNonRoot, DOCS.dockerEngineInstall, DOCS.dockerDesktop]} compact />
          </>
        ) : (
          <>
            <p>On Windows, install Docker Desktop and make sure it is running; it needs no sudo. Then check in PowerShell:</p>
            <CommandLine command="docker ps" prompt="PS>" />
            <DocLinks links={[DOCS.dockerDesktop]} compact />
          </>
        )}
      </div>
    </details>
  );
}
