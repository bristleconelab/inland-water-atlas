// The guided tour (loaded only when started): a card that walks through CHAPTERS, moving the map and opening panels
// through a small host interface from main.ts. #tour=N in the address opens chapter N.
import { CHAPTERS } from './tour-chapters';
import type { Mode } from './modes';

export interface TourHost {
  setMode(m: Mode): void;
  setGauges(on: boolean): void;
  fly(center: [number, number], zoom: number): void;
  openLake(id: number, lon: number, lat: number, zoom: number): void;
  openRiver(id: number): void;
  openReach(id: number, lon: number, lat: number, zoom: number): void;
  closePanel(): void;
}

let card: HTMLElement | null = null;

export function startTour(host: TourHost, at = 0) {
  card?.remove();
  card = document.createElement('section');
  card.id = 'tour';
  card.setAttribute('aria-live', 'polite');
  card.setAttribute('aria-label', 'Guided tour');
  document.body.append(card);
  document.body.classList.add('touring');
  show(host, Math.max(0, Math.min(CHAPTERS.length - 1, at)));
}

export function stopTour(host: TourHost) {
  card?.remove();
  card = null;
  document.body.classList.remove('touring');
  host.setMode('evidence');
  host.setGauges(false);
  if (/tour=/.test(location.hash)) history.replaceState(null, '', location.pathname);
}

function show(host: TourHost, i: number) {
  if (!card) return;
  const c = CHAPTERS[i];
  host.closePanel();
  host.setMode(c.mode);
  host.setGauges(!!c.gauges);
  if (c.lake) host.openLake(c.lake.id, c.lake.lon, c.lake.lat, c.lake.zoom);
  else if (c.river) host.openRiver(c.river);
  else if (c.reach) host.openReach(c.reach.id, c.reach.lon, c.reach.lat, c.reach.zoom);
  else if (c.camera) host.fly(c.camera.center, c.camera.zoom);
  history.replaceState(null, '', `#tour=${i + 1}`);
  card.replaceChildren();
  const h = document.createElement('h2'); h.textContent = c.title;
  const p = document.createElement('p'); p.textContent = c.text;
  const nav = document.createElement('div'); nav.className = 'tour-nav';
  const step = document.createElement('span'); step.className = 'fine'; step.textContent = `${i + 1} of ${CHAPTERS.length}`;
  const btn = (label: string, cls: string, on: () => void, disabled = false) => {
    const b = document.createElement('button'); b.className = cls; b.textContent = label; b.disabled = disabled;
    b.addEventListener('click', on); return b;
  };
  const last = i === CHAPTERS.length - 1;
  nav.append(step, btn('Exit', 'link', () => stopTour(host)), btn('Back', 'btn-small ghost', () => show(host, i - 1), i === 0),
    btn(last ? 'Explore' : 'Next', 'btn-small', () => (last ? stopTour(host) : show(host, i + 1))));
  card.append(h, p, nav);
  (nav.lastElementChild as HTMLButtonElement).focus({ preventScroll: true });
}

document.addEventListener('keydown', (e) => {
  if (!card || (e.target instanceof HTMLInputElement)) return;
  const next = card.querySelector<HTMLButtonElement>('.tour-nav .btn-small:not(.ghost)');
  const back = card.querySelector<HTMLButtonElement>('.tour-nav .ghost');
  if (e.key === 'ArrowRight') next?.click();
  if (e.key === 'ArrowLeft' && !back?.disabled) back?.click();
});
