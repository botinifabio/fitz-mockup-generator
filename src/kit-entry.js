import { KitDesigner } from './fitz-kit-designer.js';

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

function boot(root) {
  if (root.dataset.fkdBooted) return;
  root.dataset.fkdBooted = '1';
  const cfgEl = root.querySelector('script[type="application/json"]');
  const cfg = cfgEl ? JSON.parse(cfgEl.textContent) : {};
  const app = new KitDesigner(root, cfg);
  root.__fkd = app;
  app.init().catch((e) => {
    console.error('[Fitz kit designer]', e);
    root.classList.add('is-error');
    const msg = document.createElement('p');
    msg.className = 'fkd-fatal';
    msg.textContent = 'The 3D designer could not start in this browser. Please try a recent version of Chrome, Safari, Edge or Firefox.';
    root.appendChild(msg);
  });
}

function bootAll() {
  document.querySelectorAll('[data-fitz-kit-designer]').forEach(boot);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootAll);
else bootAll();
document.addEventListener('shopify:section:load', bootAll);
