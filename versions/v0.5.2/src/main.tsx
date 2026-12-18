import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/inter/wght-italic.css';
import '@fontsource-variable/source-serif-4';
import '@fontsource-variable/source-serif-4/wght-italic.css';
import '@fontsource-variable/noto-sans-sc';
import '@fontsource-variable/noto-serif-sc';
import '@fontsource/jetbrains-mono';
import './styles/app.css';
import './styles/slides.css';
import './styles/print.css';
import './styles/viewer.css';
import App from './App';
import { PresenterApp } from './components/PresenterApp';
import { ensureFontRuntimeLoaded } from './fonts/runtime';

const params = new URLSearchParams(window.location.search);
const isPresenter = params.get('presenter') === '1';
const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

// Imported fonts come from the local library and must be registered before
// slides measure/lock their final layout. A failure is reported by the font
// library UI and never blocks the app shell.
await ensureFontRuntimeLoaded();

createRoot(rootElement).render(isPresenter ? <PresenterApp /> : <App />);
