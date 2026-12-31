import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Silently reload once when an updated PWA service worker replaces an existing one
if ('serviceWorker' in navigator) {
  let refreshing = false;
  const hadController = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) {
      return;
    }
    refreshing = true;
    window.location.reload();
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
