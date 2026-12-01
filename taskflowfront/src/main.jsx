import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import logoIcon from './assets/logo.png';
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

    // Crisp white rounded tile so the dark navy icon is clearly visible on dark Chrome tabs
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, radius);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    // Crop out empty outer margins from the source PNG so the mark fills the tab icon
    const cropRatio = 0.16;
    const sx = img.width * cropRatio;
    const sy = img.height * cropRatio;
    const sw = img.width * (1 - cropRatio * 2);
    const sh = img.height * (1 - cropRatio * 2);

    ctx.drawImage(img, sx, sy, sw, sh, 4, 4, size - 8, size - 8);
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