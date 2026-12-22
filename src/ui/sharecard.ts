/** 1200 x 630 result card: a page from the notebook, drawn on a canvas. */
import type { EndingInfo } from '../contracts';
import { rng } from './dom';
import { drawNote } from './handwriting';
import { ENDINGS } from './ending-copy';

const SANS = "'Familjen Grotesk Variable', sans-serif";
const HEAVY = "'Bagel Fat One', sans-serif";

function wordmark(g: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  g.save();
  g.font = `${size}px ${HEAVY}`;
  g.lineJoin = 'round';
  const put = (ch: string, face: string, a = 0) => {
    g.strokeStyle = '#10211f'; g.lineWidth = size * 0.1;
    g.strokeText(ch, Math.sin(a) * size * 0.05, Math.cos(a) * size * 0.05);
    g.fillStyle = face; g.fillText(ch, 0, 0);
  };
  g.translate(x, y);
  for (const ch of 'HALF') { put(ch, '#fbf5e2'); g.translate(g.measureText(ch).width + size * 0.02, 0); }
  g.translate(size * 0.24, 0);
  let lean = 0;
  for (const [i, ch] of [...'ASLEEP'].entries()) {
    const a = [0.03, 0.09, 0.18, 0.34, 0.62, 1.571][i];
    const w = g.measureText(ch).width * 0.95;
    g.translate(w * Math.cos(a) + w * Math.sin(a) * Math.tan(Math.min(lean, 1.2)), 0);
    lean = a;
    g.save(); g.rotate(a); g.translate(-w, 0); put(ch, '#ff9e7a', a); g.restore();
  }
  g.restore();
}

export function drawShareCard(e: EndingInfo): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1200; c.height = 630;
  const g = c.getContext('2d');
  if (!g) return c;
  const copy = ENDINGS[e.id];
  // Desk, then a slightly crooked page.
  g.fillStyle = copy.desk; g.fillRect(0, 0, 1200, 630);
  const r = rng(e.id);
  g.strokeStyle = 'rgba(0,0,0,.13)'; g.lineWidth = 3;
  for (let y = -20; y < 660; y += 26) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(400, y + r() * 26 - 8, 800, y - r() * 22, 1200, y + r() * 14); g.stroke(); }
  g.save();
  g.translate(600, 392); g.rotate(-0.014);
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 34; g.shadowOffsetY = 14;
  g.fillStyle = '#f6f0dc'; g.fillRect(-545, -232, 1090, 452);
  g.shadowColor = 'transparent';
  g.strokeStyle = '#b9c5ea'; g.lineWidth = 1.6;
  for (let y = -160; y < 215; y += 44) { g.beginPath(); g.moveTo(-545, y); g.lineTo(545, y); g.stroke(); }
  g.strokeStyle = '#e58d86'; g.beginPath(); g.moveTo(-478, -232); g.lineTo(-478, 220); g.moveTo(-472, -232); g.lineTo(-472, 220); g.stroke();

  g.fillStyle = '#17302f'; g.textBaseline = 'alphabetic';
  g.font = `66px ${HEAVY}`; g.fillText(copy.title, -446, -136);
  g.font = `600 30px ${SANS}`; g.fillText(copy.share, -446, -82);

  g.fillStyle = '#1f3fd1'; g.strokeStyle = '#1f3fd1'; g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round';
  const lines = [
    `Slept ${e.totalSleepBlocks * 2} hours all week`,
    `Dreamed ${Math.round(e.dreamSeconds)} seconds of class`,
    `Slapped myself ${e.slaps} times`,
    e.bluffsWon ? `Bluffed ${e.bluffsWon} ${e.bluffsWon === 1 ? 'time' : 'times'} and got away with it` : 'Never bluffed. Was never belie',
  ];
  g.save(); g.beginPath(); g.rect(-545, -232, 1090, 452); g.clip();
  lines.forEach((text, i) => drawNote(g, { factId: `s${i}`, text, heard: [1, 1, 0.93, 0.58][i], done: true }, { left: -446, right: 150, top: 9 + i * 44, pitch: 44, size: 34, maxLines: 1 }));
  g.restore();

  g.strokeStyle = g.fillStyle = '#c2211c'; g.lineWidth = 4.4;
  g.save(); g.translate(346, 66); g.rotate(-0.06); g.scale(2, 1.6);
  g.stroke(new Path2D('M50 -61Q-14 -79 -64 -41T-70 47Q-8 89 58 49T66 -45Q40 -67 -8 -63'));
  g.restore();
  g.textAlign = 'center';
  g.font = `118px ${HEAVY}`; g.fillText(e.grade, 350, 80);
  g.font = `700 27px Kalam, sans-serif`; g.fillText(`${Math.round(e.examPct)}% in the exam`, 350, 128);
  g.textAlign = 'left';
  g.restore();
  wordmark(g, 60, 128, 96);
  return c;
}

export const shareText = (e: EndingInfo): string =>
  `HALF-ASLEEP: ${ENDINGS[e.id].title}, grade ${e.grade}, ${Math.round(e.examPct)}% in the exam.\n${ENDINGS[e.id].share}\n${e.totalSleepBlocks * 2} hours of sleep all week, ${e.slaps} slaps, ${e.bluffsWon} successful lies.\n${location.origin}`;
