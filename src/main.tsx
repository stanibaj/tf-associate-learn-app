import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { OsProvider } from './components/OsContext';
import { ProgressProvider } from './components/ProgressContext';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');
createRoot(root).render(
  <StrictMode>
    <ProgressProvider>
      <OsProvider>
        <App />
      </OsProvider>
    </ProgressProvider>
  </StrictMode>,
);
