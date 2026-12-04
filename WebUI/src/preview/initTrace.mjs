// Traza visible del arranque: cada hito de init() queda en un badge fijo del DOM y en window.__abdmInitTrace.
const MARK = '[abdm-init]';
const steps = [];
const BADGE_ID = 'abdm-init-trace';

const badge = () => {
  if (typeof document === 'undefined') return null;
  const found = document.getElementById(BADGE_ID);
  if (found) return found;
  const node = document.createElement('div');
  node.id = BADGE_ID;
  node.setAttribute('role', 'status');
  node.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;max-width:60vw;padding:4px 8px;'
    + 'border:2px solid CanvasText;background:Canvas;color:CanvasText;font:12px/1.4 monospace;white-space:pre-wrap;pointer-events:none';
  (document.body || document.documentElement).append(node);
  return node;
};

export const traceInit = (stage, detail) => {
  const entry = detail === undefined ? String(stage) : `${stage} (${detail})`;
  steps.push(entry);
  window.__abdmInitTrace = { ok: !String(stage).startsWith('FAILED'), steps: [...steps], last: entry };
  const node = badge();
  if (node) node.textContent = steps.join(' > ');
  console.log(`${MARK} ${entry}`);
  return entry;
};

export const failInit = (error) => {
  const reason = error && error.message ? error.message : String(error);
  traceInit('FAILED', reason);
  const node = badge();
  if (node) {
    node.setAttribute('data-state', 'failed');
    node.style.outline = '4px solid CanvasText';
  }
  if (typeof document !== 'undefined') document.title = `INIT FAILED: ${reason}`;
  console.error(`${MARK} FAILED`, error);
  return new Error(`${MARK} init() fallo en el arranque: ${reason}`);
};
