import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/app.css';
import App from './App.jsx';

// No StrictMode: the page logic keeps its state in plain objects (see dc/runtime.jsx), and StrictMode's
// double-invoked initialisers would create two instances in development.
createRoot(document.getElementById('root')).render(<App />);
