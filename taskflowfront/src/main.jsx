import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import logoIcon from './assets/taskflow_logo_mark.jpg';
import './index.css';
import App from './App.jsx';

function updateFaviconLink(href) {
  let link = document.querySelector("link[rel~='icon']");
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.type = 'image/png';
  link.href = href;
}

function setHighContrastFavicon(src) {
  const img = new Image();
  img.onload = () => {
    const size = 64;
    const radius = 16;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      updateFaviconLink(src);
      return;
    }

    // Crisp dark rounded tile so the coral-pink hexagonal mark stands out on any tab bar
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, radius);
    ctx.fillStyle = '#09090B';
    ctx.fill();
    ctx.clip();

    // Trim outer margin from source artwork so the hexagonal emblem fills the 64x64 favicon clearly
    const cropRatio = 0.14;
    const sx = img.width * cropRatio;
    const sy = img.height * cropRatio;
    const sw = img.width * (1 - cropRatio * 2);
    const sh = img.height * (1 - cropRatio * 2);

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
    updateFaviconLink(canvas.toDataURL('image/png'));
  };
  img.onerror = () => updateFaviconLink(src);
  img.src = src;
}

setHighContrastFavicon(logoIcon);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);