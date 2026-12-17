import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, MemoryRouter } from 'react-router-dom';
import { StoreProvider } from './app/store';
import { DemoProvider } from './demo/DemoContext';
import { Layout } from './ui/Layout';
import '@fontsource/onest/cyrillic-300.css';
import '@fontsource/onest/latin-300.css';
import '@fontsource/onest/cyrillic-400.css';
import '@fontsource/onest/latin-400.css';
import '@fontsource/onest/cyrillic-500.css';
import '@fontsource/onest/latin-500.css';
import '@fontsource/onest/cyrillic-600.css';
import '@fontsource/onest/latin-600.css';
import '@fontsource/pixelify-sans/cyrillic-500.css';
import '@fontsource/pixelify-sans/latin-500.css';
import './fonts.css';
import './styles.css';

// На GitHub Pages и в локальном файле адрес нормальный — используем HashRouter (ссылки на экраны работают).
// В изолированной рамке (например, страница claude.ai) у документа нет пригодного адреса:
// там маршруты живут в памяти, иначе роутер падает на `new URL(...)`.
function canUseHash(): boolean {
  try {
    const base = window.location.origin !== 'null' ? window.location.origin : window.location.href;
    new URL('/probe', base);
    return true;
  } catch {
    return false;
  }
}

function Router({ children }: { children: ReactNode }) {
  return canUseHash() ? <HashRouter>{children}</HashRouter> : <MemoryRouter>{children}</MemoryRouter>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <StoreProvider>
        <DemoProvider>
          <Layout />
        </DemoProvider>
      </StoreProvider>
    </Router>
  </StrictMode>,
);
