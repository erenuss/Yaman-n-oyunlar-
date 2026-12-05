import { spiralAngle, spiralScale } from './spiral.js';

const cardNumber = new Intl.NumberFormat('tr-TR');
const shades = [174, 253, 325, 200];

export function paintCard(canvas, match, exact, hue) {
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#0b1730');
  bg.addColorStop(.55, '#090e1d');
  bg.addColorStop(1, '#182441');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  function haze(x, y, size, ink) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, size);
    glow.addColorStop(0, ink);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
  }

  const accent = `hsl(${hue}, 90%, 74%)`;
  const centerX = 540;
  const centerY = 676;
  const point = (t, spread = 0) => {
    const angle = spiralAngle(t, match.limit);
    const radius = 22 + 310 * t + spread;
    return [centerX + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius];
  };
  haze(378, 572, 450, '#4c47ad55');
  haze(687, 772, 459, `hsla(${hue}, 70%, 50%, .24)`);

  let seed = 9142;
  const next = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let index = 0; index < 2200; index += 1) {
    const [x, y] = index < 380 ? [next() * width, next() * height] : point(next(), (next() - .5) ** 3 * 110);
    const brightness = next();
    ctx.fillStyle = `rgba(206, 234, 255, ${.12 + brightness ** 2 * .65})`;
    ctx.fillRect(x, y, .7 + brightness ** 3 * 2.5, .7 + brightness ** 3 * 2.5);
  }

  ctx.beginPath();
  for (let index = 0; index <= 1100; index += 1) {
    const [x, y] = point(index / 1100);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  const line = ctx.createLinearGradient(230, 370, 850, 970);
  line.addColorStop(0, '#8e8bfa');
  line.addColorStop(.44, accent);
  line.addColorStop(1, '#70c9fd');
  ctx.strokeStyle = line;
  ctx.lineWidth = 2.8;
  ctx.shadowColor = accent;
  ctx.shadowBlur = 17;
  ctx.stroke();
  ctx.shadowBlur = 0;

  if (exact) {
    const [x, y] = point(spiralScale(match.position, match.limit));
    haze(x, y, 57, `hsla(${hue}, 100%, 75%, .53)`);
    ctx.beginPath();
    ctx.arc(x, y, 19, 0, Math.PI * 2);
    ctx.strokeStyle = accent;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#effffa';
    ctx.fill();
  }

  function text(value, y, font, ink) {
    ctx.textAlign = 'center';
    ctx.font = font;
    ctx.fillStyle = ink;
    ctx.fillText(value, centerX, y);
  }
  ctx.strokeStyle = '#7596b370';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(32, 32, width - 64, height - 64, 34);
  ctx.stroke();
  text('π   P i A t l a s', 118, '600 31px system-ui', accent);
  text('π’de bir iz buldum.', 218, '750 76px system-ui', '#f1f7ff');
  if (exact) {
    const label = `${match.query}`;
    const size = Math.min(62, 1310 / label.length);
    text(label, 313, `600 ${size}px monospace`, accent);
    text(`${cardNumber.format(match.position)}. basamak`, 1072, '720 52px system-ui', '#f1f7ff');
  } else {
    text('K O Z M İ K   K E Ş İ F', 304, '600 24px monospace', accent);
    text('Şimdi sıra sende.', 1072, '720 52px system-ui', '#f1f7ff');
  }
  text('Senin sayın kaçıncı basamakta?', 1172, '600 36px system-ui', accent);
  text(`π’NİN İLK ${match.limit === 1_000_000_000 ? '1 MİLYAR' : '10 MİLYON'} BASAMAĞINDA BİR KEŞİF`, 1250, '24px monospace', '#b2c3d9');
}

export function createSharing({ dialog, canvas, reveal, palette, download, share, feedback }) {
  let current;
  let file;
  let revision = 0;
  let hueIndex = 0;

  function update() {
    const version = ++revision;
    file = null;
    download.disabled = true;
    share.hidden = true;
    feedback.textContent = '';
    paintCard(canvas, current, reveal.checked, shades[hueIndex]);
    canvas.setAttribute('aria-label', reveal.checked
      ? `Keşif kartı. ${current.query}, π’nin ${cardNumber.format(current.position)}. basamağında.`
      : 'Keşif kartı. Aranan sayı ve tam konum gizli.');
    canvas.toBlob((blob) => {
      if (version !== revision) return;
      if (!blob) {
        feedback.textContent = 'Kart oluşturulamadı.';
        return;
      }
      file = new File([blob], 'piatlas-kesif.png', { type: 'image/png' });
      download.disabled = false;
      share.hidden = !navigator.canShare?.({ files: [file] });
    }, 'image/png');
  }

  reveal.addEventListener('change', update);
  palette.addEventListener('click', () => {
    hueIndex = (hueIndex + 1) % shades.length;
    update();
  });
  download.addEventListener('click', () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  });
  share.addEventListener('click', async () => {
    if (!file) return;
    try {
      await navigator.share({
        files: [file],
        text: 'π’de bir iz buldum. PiAtlas’ta senin sayın kaçıncı basamakta?'
      });
    } catch (error) {
      if (error.name !== 'AbortError') feedback.textContent = 'Paylaşım açılamadı. Kartı PNG olarak indirebilirsin.';
    }
  });
  return (match) => {
    current = match;
    reveal.checked = false;
    hueIndex = 0;
    update();
    dialog.showModal();
  };
}
