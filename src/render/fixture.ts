/**
 * Built-in demo portrait for `?test=1` (design.md §8.1). Painted entirely in code,
 * deterministic, no randomness and no external image data.
 */

function ellipse(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot = 0,
): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

/**
 * Paint a demo face (dark background, pale oval face, hair, eyes, nose, mouth, soft shading)
 * on a new square canvas. Pure function of `size`.
 */
export function paintFixturePortrait(size = 1024): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  const u = size / 1024;
  g.scale(u, u);

  // Background: deep teal-black with a faint glow behind the head
  const bg = g.createRadialGradient(512, 430, 60, 512, 512, 760);
  bg.addColorStop(0, '#2a3340');
  bg.addColorStop(0.55, '#141821');
  bg.addColorStop(1, '#07070b');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1024, 1024);

  // Shoulders
  const sh = g.createLinearGradient(0, 800, 0, 1024);
  sh.addColorStop(0, '#2c2a33');
  sh.addColorStop(1, '#17161c');
  g.fillStyle = sh;
  ellipse(g, 512, 1080, 430, 260);
  g.fill();

  // Neck
  const neck = g.createLinearGradient(380, 0, 640, 0);
  neck.addColorStop(0, '#9c7f6c');
  neck.addColorStop(0.5, '#cfae98');
  neck.addColorStop(1, '#8e7260');
  g.fillStyle = neck;
  g.fillRect(400, 700, 224, 200);

  // Hair back
  g.fillStyle = '#1b1411';
  ellipse(g, 512, 440, 300, 360);
  g.fill();

  // Face
  const face = g.createRadialGradient(470, 400, 40, 512, 480, 340);
  face.addColorStop(0, '#f1d9c6');
  face.addColorStop(0.6, '#d9b8a2');
  face.addColorStop(1, '#a98671');
  g.fillStyle = face;
  ellipse(g, 512, 480, 240, 305);
  g.fill();

  // Hair fringe
  g.fillStyle = '#241a15';
  g.beginPath();
  g.moveTo(262, 430);
  g.bezierCurveTo(270, 190, 760, 160, 770, 430);
  g.bezierCurveTo(700, 320, 560, 260, 420, 300);
  g.bezierCurveTo(340, 320, 290, 380, 262, 430);
  g.fill();

  // Cheek shading and blush
  const blush = g.createRadialGradient(0, 0, 0, 0, 0, 90);
  blush.addColorStop(0, 'rgba(196,110,110,0.35)');
  blush.addColorStop(1, 'rgba(196,110,110,0)');
  for (const cx of [390, 634]) {
    g.save();
    g.translate(cx, 560);
    g.fillStyle = blush;
    g.fillRect(-100, -100, 200, 200);
    g.restore();
  }

  // Eyebrows
  g.strokeStyle = '#2a1d16';
  g.lineWidth = 14;
  g.lineCap = 'round';
  for (const [x0, x1, y0, y1] of [
    [350, 450, 426, 410],
    [574, 674, 410, 426],
  ] as const) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo((x0 + x1) / 2, Math.min(y0, y1) - 16, x1, y1);
    g.stroke();
  }

  // Eyes
  for (const ex of [400, 624]) {
    g.fillStyle = '#f4efe8';
    ellipse(g, ex, 478, 52, 26);
    g.fill();
    const iris = g.createRadialGradient(ex, 478, 4, ex, 478, 26);
    iris.addColorStop(0, '#2c4a5a');
    iris.addColorStop(1, '#12222b');
    g.fillStyle = iris;
    ellipse(g, ex, 478, 25, 25);
    g.fill();
    g.fillStyle = '#05070a';
    ellipse(g, ex, 478, 10, 10);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)';
    ellipse(g, ex - 8, 469, 5, 5);
    g.fill();
    g.strokeStyle = '#3a271d';
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(ex, 478, 52, 26, 0, Math.PI * 1.05, Math.PI * 1.95);
    g.stroke();
  }

  // Nose
  g.strokeStyle = 'rgba(120,80,64,0.55)';
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(512, 490);
  g.quadraticCurveTo(488, 580, 478, 606);
  g.quadraticCurveTo(512, 626, 546, 606);
  g.stroke();
  g.fillStyle = 'rgba(90,55,45,0.35)';
  ellipse(g, 492, 612, 9, 6);
  g.fill();
  ellipse(g, 532, 612, 9, 6);
  g.fill();

  // Mouth
  g.fillStyle = '#a5585c';
  g.beginPath();
  g.moveTo(430, 692);
  g.quadraticCurveTo(470, 676, 512, 686);
  g.quadraticCurveTo(554, 676, 594, 692);
  g.quadraticCurveTo(512, 748, 430, 692);
  g.fill();
  g.strokeStyle = '#6b2f36';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(430, 692);
  g.quadraticCurveTo(512, 708, 594, 692);
  g.stroke();

  // Soft side shadow for depth
  const shade = g.createLinearGradient(272, 0, 760, 0);
  shade.addColorStop(0, 'rgba(10,8,12,0.38)');
  shade.addColorStop(0.3, 'rgba(10,8,12,0)');
  shade.addColorStop(0.75, 'rgba(10,8,12,0)');
  shade.addColorStop(1, 'rgba(10,8,12,0.3)');
  g.fillStyle = shade;
  ellipse(g, 512, 480, 240, 305);
  g.fill();

  return canvas;
}
