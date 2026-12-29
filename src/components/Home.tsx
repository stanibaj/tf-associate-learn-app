import { useRef, useState, type ChangeEvent } from 'react';
import { EXERCISES, OBJECTIVES, type Objective, type Provider } from '../content';
import { downloadBlob } from '../lib/download';
import { href } from '../lib/router';
import { PROVIDER_LABEL, exerciseStatus } from '../lib/status';
import { applyImport, emptyProgress, exportProgress, importProgress, resetProgress, type ImportMode, type SavedProgress } from '../storage/progress';
import { DOCS } from '../content/docs';
import { pluginCacheCommand } from '../lib/shell';
import { vmEnabled } from '../lib/vmFlag';
import { DocLinks } from './DocLinks';
import { CommandLine } from './CommandLine';
import { ImportDialog } from './ImportDialog';
import { OsSwitch, useOs } from './OsContext';
import { useProgress } from './ProgressContext';

const SETUP: { id: string; text: string; links?: { label: string; url: string }[] }[] = [
  { id: 'tf', text: 'Install Terraform 1.12 from developer.hashicorp.com/terraform/install. The exam tests 1.12; newer versions mostly work, but output can differ.' },
  { id: 'docker', text: 'For Docker exercises: install Docker and check that `docker ps` works without sudo. On Linux, add yourself to the `docker` group, then log out and back in.', links: [DOCS.dockerEngineInstall, DOCS.dockerNonRoot, DOCS.dockerDesktop] },
  { id: 'gcp', text: 'For GCP exercises: install the gcloud CLI and run `gcloud auth application-default login`.' },
  { id: 'version', text: 'Run `terraform version` and check it says v1.12.' },
  { id: 'folders', text: 'Make a `tf-practice` folder in your home directory. Each exercise gets its own subfolder, e.g. `tf-practice/E3.1`; the exercise page shows the commands.' },
];

export function Home() {
  const { progress, update, replace } = useProgress();
  const { os } = useOs();
  const [message, setMessage] = useState('');
  const [incoming, setIncoming] = useState<SavedProgress | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // Setup ticks are a convenience for this visit only; they are not progress.
  const [ticked, setTicked] = useState<string[]>([]);

  const total = EXERCISES.length;
  const passed = EXERCISES.filter((e) => exerciseStatus(progress, e.id) === 'passed').length;
  const objectives = (Object.keys(OBJECTIVES).map(Number) as Objective[]).map((o) => {
    const list = EXERCISES.filter((e) => e.objective === o);
    return { o, total: list.length, passed: list.filter((e) => exerciseStatus(progress, e.id) === 'passed').length };
  });

  const setProvider = (p: Provider) => update((x) => ({ ...x, defaultProvider: p }));

  const onImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const r = importProgress(await file.text());
    if (!r.ok) return setMessage(`Import failed: ${r.reason}`);
    setMessage('');
    setIncoming(r.progress);
  };

  const onConfirmImport = (mode: ImportMode, selected: string[]) => {
    if (!incoming) return;
    update((p) => applyImport(p, incoming, mode, selected));
    setIncoming(null);
    setMessage(`Import done: ${selected.length} ${selected.length === 1 ? 'exercise' : 'exercises'} taken from the file.`);
  };

  const onReset = () => {
    const vmNote = vmEnabled ? ' The browser VM’s files are not deleted. To delete them, use “Reset environment” next to the terminal, on an exercise that runs in the browser (such as E3.1).' : '';
    if (!window.confirm(`Reset all progress? Every exercise goes back to not started. This can’t be undone, so export first if you want a copy.${vmNote}`)) return;
    resetProgress();
    replace(emptyProgress());
    setMessage('All progress was reset.');
  };

  return (
    <div>
      <h1>Terraform Associate (004) practice</h1>
      <p className="lede">
        Hands-on exercises you run {vmEnabled ? 'on your own machine or, for most Docker exercises, in a Linux terminal in your browser' : 'in your own terminal'}. Predict what Terraform will do, run it, paste the real output back, and
        the page checks it. Nothing you paste leaves this browser.
      </p>

      <div className="overall">
        <div className="meter-label">
          <span id="overall-label">Overall</span>
          <span>
            {passed} of {total} passed
          </span>
        </div>
        <progress max={total || 1} value={passed} aria-labelledby="overall-label" />
      </div>

      <div className="two-col">
        <section aria-labelledby="obj-h">
          <h2 id="obj-h">Progress by objective</h2>
          <ul className="objectives">
            {objectives.map(({ o, total: t, passed: p }) => (
              <li key={o}>
                <span className="objective-num" aria-hidden="true">
                  {o}
                </span>
                <span>
                  <span className="visually-hidden">Objective {o}: </span>
                  {OBJECTIVES[o]}
                </span>
                <span className="objective-count">{t ? `${p} of ${t} passed` : 'Coming soon'}</span>
              </li>
            ))}
          </ul>
          <p>
            <a href={href.exercises}>Go to the exercises</a>
          </p>
        </section>

        <div className="side-stack">
          <section className="panel" aria-labelledby="prov-h">
            <h2 id="prov-h">Default provider</h2>
            <fieldset>
              <legend className="hint">Exercises open with this provider. You can switch per exercise.</legend>
              <div className="segmented">
                {(['docker', 'gcp'] as const).map((p) => (
                  <label key={p}>
                    <input type="radio" name="default-provider" value={p} checked={progress.defaultProvider === p} onChange={() => setProvider(p)} />
                    {PROVIDER_LABEL[p]}
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="hint">Docker is free and runs locally. GCP uses only free or near-free resources; always destroy afterwards.</p>
          </section>

          <section className="panel" aria-labelledby="setup-h">
            <h2 id="setup-h">Setup checklist</h2>
            {vmEnabled && (
              <p className="hint">
                Docker and Terraform need installing only for “Use my own machine”. Most Docker exercises can also use “Run in browser”, under Set up, on a computer with a recent browser. Files in the browser VM stay in this browser,
                can be cleared by the browser, and are never sent.
              </p>
            )}
            <ul className="checklist">
              {SETUP.map((s) => (
                <li key={s.id}>
                  <label>
                    <input type="checkbox" checked={ticked.includes(s.id)} onChange={(e) => setTicked((t) => (e.target.checked ? [...t, s.id] : t.filter((x) => x !== s.id)))} />
                    <span>{s.text.split('`').map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))}</span>
                  </label>
                  {s.links && (
                    <div className="checklist-links">
                      <DocLinks links={s.links} compact />
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <h3 className="tip-h">Optional: download providers once</h3>
            <p className="hint">Every exercise folder runs <code>terraform init</code>. A plugin cache shares the downloaded providers between folders. Run this once, then open a new terminal{os === 'unix' ? ' (on macOS with zsh, use ~/.zshrc instead of ~/.bashrc)' : ''}:</p>
            <OsSwitch name="os-home" />
            <CommandLine command={pluginCacheCommand(os)} prompt={os === 'windows' ? 'PS>' : '$'} />
          </section>

          <section className="panel" aria-labelledby="data-h">
            <h2 id="data-h">Your progress data</h2>
            <p className="hint">Progress is saved in this browser only. Move it to another browser with export and import. Import shows what will change and lets you keep what you have. Page visits and load times are measured without cookies; what you paste is never sent.</p>
            <div className="row">
              <button type="button" onClick={() => downloadBlob('tf-associate-progress.json', new Blob([exportProgress(progress)], { type: 'application/json' }))}>
                Export progress
              </button>
              <button type="button" onClick={() => fileInput.current?.click()}>
                Import progress
              </button>
              <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => void onImport(e)} aria-label="Progress file to import" />
              <button type="button" onClick={onReset}>
                Reset all progress
              </button>
            </div>
            <p role="status" className="hint">
              {message}
            </p>
            {incoming && <ImportDialog current={progress} incoming={incoming} onImport={onConfirmImport} onCancel={() => setIncoming(null)} />}
          </section>
        </div>
      </div>
    </div>
  );
}
