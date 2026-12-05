import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initFontsReadySignal } from './utils/fontsReadySignal';

initFontsReadySignal();

createRoot(document.getElementById('root')!).render(<App />);
