// Written by Thomas Conway
// Entry point: loads the fonts and styles, then hands the page to the app shell.

// ---- Typefaces, self-hosted so nothing is fetched from a font CDN ----
import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/fraunces/opsz-italic.css';
import '@fontsource/dm-mono/latin-400.css';
import '@fontsource/dm-mono/latin-500.css';

// ---- Styles, in cascade order ----
import './styles/tokens.css';
import './styles/base.css';
import './styles/landing.css';
import './styles/player.css';
import './styles/viz.css';

import { startApp } from './ui/app';

startApp(document.getElementById('app')!);
