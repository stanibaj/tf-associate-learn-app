import { folderCommands } from '../lib/shell';
import { CommandLine } from './CommandLine';
import { OsSwitch, useOs } from './OsContext';

/** How to make a fresh folder for this exercise and get the starter files into it. */
export function FolderSetup({ exerciseId, zipName, hasFiles, onDownload }: { exerciseId: string; zipName: string; hasFiles: boolean; onDownload: () => void }) {
  const { os } = useOs();
  const c = folderCommands(os, exerciseId, zipName);
  const prompt = os === 'windows' ? 'PS>' : '$';
  return (
    <div className="folder-setup">
      <h3>Make a folder for this exercise</h3>
      <p className="hint">
        Use one fresh folder per exercise. Terraform keeps state per folder, so leftovers from another exercise would change your plans and fail the checks.
      </p>
      <OsSwitch name={`os-${exerciseId}`} />
      <ol className="setup-steps">
        <li>
          Create the folder and move into it:
          <CommandLine command={c.makeFolder} prompt={prompt} />
        </li>
        {hasFiles && (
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
        )}
      </ol>
    </div>
  );
}
