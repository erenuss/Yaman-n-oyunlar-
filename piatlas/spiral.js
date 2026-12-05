const TAU = 2 * Math.PI;
const LIMIT = 10_000_000;
export const spiralScale = (index, limit) => Math.log1p((index - 1) / 1000) / Math.log1p((limit - 1) / 1000);
export const spiralAngle = (t, limit) => -0.68 + (t - spiralScale(176451, limit)) * TAU * 6.45;

function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function createSpiral(canvas, tag, setLens) {
  const ctx = canvas.getContext('2d');
  const next = random(7);
  const stars = Array.from({ length: 350 }, () => [next(), next(), next(), next()]);
  const dust = Array.from({ length: 4500 }, () => [next() ** .8, next(), next(), next()]);
  let match = null;
  let zoom = 1;
  let limit = LIMIT;
  let flight = null;
  let animation = 0;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function draw() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const small = width < 480;
    const baseX = width * .495;
    const baseY = height * .505;
    const radius = Math.min(width * (small ? .441 : .398), height * (small ? .39 : .406));
    const minRadius = radius * .071;
    const selected = match ? spiralScale(match.position, limit) : 0;
    const angle = (t) => spiralAngle(t, limit);
    const focusX = match ? Math.cos(angle(selected)) * (minRadius + (radius - minRadius) * selected) : 0;
    const focusY = match ? Math.sin(angle(selected)) * (minRadius + (radius - minRadius) * selected) : 0;
    const centerX = baseX - (zoom - 1) * focusX;
    const centerY = baseY - (zoom - 1) * focusY;

    function point(t, offset = 0, phase = 0) {
      const rad = (minRadius + (radius - minRadius) * t) * zoom + offset;
      return [centerX + Math.cos(angle(t) + phase) * rad, centerY + Math.sin(angle(t) + phase) * rad];
    }

    const background = ctx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, '#0c1426');
    background.addColorStop(.52, '#090f1c');
    background.addColorStop(1, '#10172c');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    function haze(x, y, size, color) {
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, size);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, 'transparent');
      ctx.fillStyle = gradient;
      ctx.fillRect(x - size, y - size, size * 2, size * 2);
    }
    haze(width * .28, height * .35, radius * 1.25, '#3756a045');
    haze(width * .72, height * .65, radius * 1.2, '#163c665f');
    haze(baseX, baseY, radius, '#186a7337');
    haze(width * .28, height * .79, radius * .71, '#3a287332');

    for (const [x, y, brightness, hue] of stars) {
      ctx.fillStyle = hue > .76 ? '#a3a6f5' : '#adcce4';
      ctx.globalAlpha = .12 + brightness ** 3 * .67;
      const size = brightness > .95 ? 1.45 : brightness > .64 ? .95 : .58;
      ctx.fillRect(x * width, y * height, size, size);
    }
    ctx.globalAlpha = 1;

    ctx.lineWidth = 1;
    ctx.strokeStyle = '#6b91b42b';
    ctx.setLineDash([2, 5]);
    ctx.beginPath();
    for (const fraction of [.26, .51, .76, 1.035]) {
      const rad = radius * fraction * zoom;
      ctx.moveTo(centerX + rad, centerY);
      ctx.arc(centerX, centerY, rad, 0, TAU);
    }
    ctx.moveTo(baseX, height * .11);
    ctx.lineTo(baseX, height * .89);
    ctx.moveTo(width * .10, baseY);
    ctx.lineTo(width * .90, baseY);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const [t, spread, brightness, widthFactor] of dust) {
      const offset = (spread - .5) ** 3 * radius * .7;
      const [x, y] = point(t, offset, (widthFactor - .5) * .07);
      const hue = t > .72 && Math.sin(angle(t) - 1) > .05 ? 216 + t * 30 : 178 + (1 - t) * 13;
      ctx.fillStyle = `hsla(${hue}, 88%, ${49 + brightness * 35}%, ${(.1 + brightness ** 2 * .74) * (1 - Math.abs(spread - .5))})`;
      const size = .43 + brightness ** 4 * (small ? 1.15 : 1.65);
      ctx.fillRect(x, y, size, size);
    }

    const ink = ctx.createLinearGradient(baseX - radius, baseY - radius, baseX + radius, baseY + radius);
    ink.addColorStop(0, '#a09cf0');
    ink.addColorStop(.33, '#6baad9');
    ink.addColorStop(.53, '#78f9e3');
    ink.addColorStop(.79, '#56c9e2');
    ink.addColorStop(1, '#7d85de');
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 1250; i += 1) {
      const [x, y] = point(i / 1250);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#61cbe0';
    ctx.globalAlpha = .18;
    ctx.lineWidth = 4;
    ctx.shadowColor = '#57dccf';
    ctx.shadowBlur = small ? 8 : 14;
    ctx.stroke();
    ctx.globalAlpha = .78;
    ctx.lineWidth = small ? .85 : 1.17;
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;

    if (zoom === 1) {
      ctx.font = `italic ${small ? 13 : 17}px Georgia`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#a4e5e2';
      ctx.fillText('π', centerX, centerY);
    }

    if (!match) return;
    if (flight !== null) {
      ctx.beginPath();
      for (let sample = 0; sample <= 40; sample += 1) {
        const progress = Math.max(0, flight * selected - (40 - sample) * .0024);
        const [trailX, trailY] = point(progress);
        if (sample === 0) ctx.moveTo(trailX, trailY);
        else ctx.lineTo(trailX, trailY);
      }
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#93ffef';
      ctx.shadowColor = '#6df3df';
      ctx.shadowBlur = 19;
      ctx.stroke();
      ctx.shadowBlur = 0;
      const [cometX, cometY] = point(flight * selected);
      haze(cometX, cometY, 32, '#8effed90');
      ctx.fillStyle = '#e4fff8';
      ctx.beginPath();
      ctx.arc(cometX, cometY, 4, 0, TAU);
      ctx.fill();
      return;
    }
    const [x, y] = point(selected);
    haze(x, y, 38, '#65f6d755');
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, TAU);
    ctx.strokeStyle = '#8bfbe28c';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, TAU);
    ctx.strokeStyle = '#80ffec';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 3.8, 0, TAU);
    ctx.fillStyle = '#d9fff6';
    ctx.fill();

    if (tag.hidden) return;
    const pad = 12;
    const tagWidth = tag.offsetWidth;
    const tagHeight = tag.offsetHeight;
    const putRight = x + tagWidth + 32 < width - pad;
    const left = Math.max(pad, putRight ? x + 25 : x - tagWidth - 25);
    const top = Math.min(height - tagHeight - 50, Math.max(49, y - tagHeight - 11));
    tag.style.left = `${left}px`;
    tag.style.top = `${top}px`;
    ctx.beginPath();
    ctx.moveTo(x + (putRight ? 10 : -10), y - 10);
    ctx.lineTo(putRight ? left : left + tagWidth, top + tagHeight / 2);
    ctx.strokeStyle = '#69e5d186';
    ctx.stroke();
  }

  function refresh() {
    const lensOpen = Boolean(match && zoom >= 3.8);
    setLens(lensOpen);
    tag.hidden = !match || lensOpen || flight !== null;
    draw();
  }

  function stopFlight() {
    cancelAnimationFrame(animation);
    flight = null;
  }

  new ResizeObserver(draw).observe(canvas.parentElement);
  return {
    setMatch(value, currentLimit) {
      stopFlight();
      match = value;
      limit = currentLimit;
      zoom = 1;
      refresh();
    },
    adjustZoom(multiplier) {
      stopFlight();
      zoom = multiplier ? Math.min(match ? 4 : 3.5, Math.max(.65, zoom * multiplier)) : 1;
      refresh();
    },
    fly() {
      if (!match) return;
      stopFlight();
      if (reduceMotion.matches) {
        zoom = 4;
        refresh();
        return;
      }
      zoom = 1;
      flight = 0;
      refresh();
      const started = performance.now();
      function animate(now) {
        const progress = Math.min(1, (now - started) / 1450);
        if (progress === 1) {
          flight = null;
          zoom = 4;
          refresh();
          return;
        }
        flight = progress * progress * (3 - 2 * progress);
        if (progress > .66) zoom = 1 + 2.6 * ((progress - .66) / .34) ** 2;
        draw();
        animation = requestAnimationFrame(animate);
      }
      animation = requestAnimationFrame(animate);
    }
  };
}
