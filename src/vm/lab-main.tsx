import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { getPracticeVm, type PracticeVm } from './index';
import { Lab } from './Lab';
import '../styles.css';
import './lab.css';

declare global {
  interface Window {
    /** The VM's API, for npm run test:vm. */
    vmLab?: PracticeVm;
  }
}
window.vmLab = getPracticeVm();

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');
createRoot(root).render(
  <StrictMode>
    <Lab />
  </StrictMode>,
);
