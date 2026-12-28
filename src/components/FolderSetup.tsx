import { folderCommands, starterCommand } from '../lib/shell';
import { CommandLine } from './CommandLine';
import { OsSwitch, useOs } from './OsContext';

interface Props {
  exerciseId: string;
  provider: string;
  token: string;
  zipName: string;
  hasFiles: boolean;
  onDownload: () => void;
}

/** How to make a fresh folder for this exercise and get the starter files into it. */
export function FolderSetup({ exerciseId, provider, token, zipName, hasFiles, onDownload }: Props) {
  const { os } = useOs();
  const c = folderCommands(os, exerciseId, zipName);
  const prompt = os === 'windows' ? 'PS>' : '$';
  return (
    <div className="folder-setup">
      <h3>{hasFiles ? 'Get the starter files' : 'Make a folder for this exercise'}</h3>
      <p className="hint">
        Use one fresh folder per exercise. Terraform keeps state per folder, so leftovers from another exercise would change your plans and fail the checks.
      </p>
      <OsSwitch name={`os-${exerciseId}`} />
      {hasFiles ? (
        <>
          <p>Run this to create the folder, move into it, and download and unpack the starter files with your token filled in:</p>
          <CommandLine command={starterCommand(os, { origin: window.location.origin, exerciseId, provider, token })} prompt={prompt} label="Copy starter download command" />
          <p className="hint setup-note">
            Running it again replaces your edited starter files with fresh ones.
            {os === 'windows' && (
              <>
                {' '}
                <code>curl.exe</code> and <code>tar.exe</code> come with Windows 10 (version 1803) and later.
              </>
            )}
          </p>
          <details className="help">
            <summary>Use a zip file instead</summary>
            <div className="help-body">
              <ol className="setup-steps">
                <li>
                  Create the folder and move into it:
                  <CommandLine command={c.makeFolder} prompt={prompt} />
                </li>
                <li>
                  Download the starter files, then unzip them into the folder:
                  <div className="setup-action">
                    <button type="button" onClick={onDownload}>
                      Download starter as zip
                    </button>
                  </div>
                  <CommandLine command={c.unzip} prompt={prompt} />
                  <p className="hint setup-note">
                    If your browser saves downloads somewhere else, change the path, or copy each file below into the folder.
                    {os === 'unix' && (
                      <>
                        {' '}
                        No <code>unzip</code> command? Install it, on Debian or Ubuntu with <code>sudo apt install unzip</code>.
                      </>
                    )}
                  </p>
                </li>
              </ol>
            </div>
          </details>
        </>
      ) : (
        <CommandLine command={c.makeFolder} prompt={prompt} />
      )}
    </div>
  );
}
