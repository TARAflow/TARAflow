import React from 'react';
import ReactDOM from 'react-dom/client';
import "./styles/index.css"; // Tailwind (built, postcss.config.cjs)
import "./i18n";
import App from "./app/app";

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);

root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

