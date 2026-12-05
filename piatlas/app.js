import { createSpiral } from './spiral.js';
import { createSharing } from './share-card.js';

const byId = (id) => document.getElementById(id);
const format = new Intl.NumberFormat('tr-TR');
const localLimit = 10_000_000;
const deepLimit = 1_000_000_000;
const deepAvailable = /^https?:$/.test(location.protocol);
const input = byId('query');
const scope = byId('search-scope');
const localMode = scope.querySelector('[value="local"]');
const deepMode = scope.querySelector('[value="deep"]');
const errorMessage = byId('search-error');
const plotTag = byId('plot-tag');
const lens = byId('digit-lens');
const strip = byId('digit-strip');
const status = byId('result-state');
const results = byId('result-grid');
const emptyResult = byId('empty-result');
const copy = byId('copy');
const help = byId('help');
const fly = byId('fly');
const shareButton = byId('open-share');
const countButton = byId('count-all');
const openShare = createSharing({
  dialog: byId('share'), canvas: byId('share-image'), reveal: byId('share-exact'),
  palette: byId('card-color'), download: byId('download-share'), share: byId('send-share'), feedback: byId('share-feedback')
});
const sequenceNote = 'Aradığın sayı ve çevresindeki π basamakları';
let request = 0;
let match = null;
let selectedDigit;
let zoomed = false;

function setActiveDigit(digit, focus = false) {
  if (!digit) return;
  if (selectedDigit) {
    selectedDigit.tabIndex = -1;
    selectedDigit.setAttribute('aria-pressed', 'false');
  }
  selectedDigit = digit;
  digit.tabIndex = 0;
  digit.setAttribute('aria-pressed', 'true');
  byId('digit-readout').textContent = `${format.format(Number(digit.dataset.position))}. basamak · ${digit.textContent}`;
  const scroller = strip.parentElement;
  scroller.scrollLeft = digit.offsetLeft - (scroller.clientWidth - digit.offsetWidth) / 2;
  if (focus) digit.focus({ preventScroll: true });
}

function showLens(show) {
  if (zoomed === show) return;
  zoomed = show;
  lens.hidden = !show;
  byId('plot-mode').textContent = show ? 'BASAMAK MERCEĞİ' : 'π SPİRALİ';
  byId('plot-legend').hidden = show;
  byId('zoom-in').disabled = show;
  if (show) {
    const highlighted = strip.querySelectorAll('[data-match]');
    setActiveDigit(highlighted[Math.floor((highlighted.length - 1) / 2)], true);
  }
}

const plot = createSpiral(byId('spiral'), plotTag, showLens);
const worker = new Worker('./search-worker.js');

function prepareLens(value) {
  strip.replaceChildren();
  selectedDigit = undefined;
  const digits = value.nearBefore + value.query + value.nearAfter;
  const start = value.position - value.nearBefore.length;
  const end = start + digits.length - 1;
  byId('lens-range').textContent = `π’nin ${format.format(start)}–${format.format(end)}. basamakları`;
  for (let index = 0; index < digits.length; index += 1) {
    const button = document.createElement('button');
    const position = start + index;
    const inMatch = position >= value.position && position < value.position + value.query.length;
    button.type = 'button';
    button.textContent = digits[index];
    button.dataset.position = position;
    button.tabIndex = -1;
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', `${format.format(position)}. basamak: ${digits[index]}${inMatch ? ', eşleşme içinde' : ''}`);
    if (inMatch) button.dataset.match = '';
    strip.append(button);
  }
}

strip.addEventListener('click', (event) => {
  const digit = event.target.closest('button');
  if (digit) setActiveDigit(digit, true);
});
strip.addEventListener('keydown', (event) => {
  const digit = event.target.closest('button');
  if (!digit || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const target = {
    ArrowLeft: digit.previousElementSibling,
    ArrowRight: digit.nextElementSibling,
    Home: strip.firstElementChild,
    End: strip.lastElementChild
  }[event.key];
  setActiveDigit(target, true);
});

function showState(state, title, message = '', offerDeep = false) {
  status.dataset.state = state;
  status.textContent = title;
  results.hidden = fly.hidden = shareButton.hidden = state !== 'found';
  byId('open-lens').hidden = state !== 'found';
  byId('scale-legend').hidden = state === 'found';
  emptyResult.hidden = !message;
  byId('empty-note').textContent = message;
  byId('deeper-option').hidden = !offerDeep;
}

function render(value, limit = localLimit) {
  match = value;
  byId('plot-limit').textContent = format.format(limit);
  const canvas = byId('spiral');
  if (!value) {
    canvas.setAttribute('aria-label', 'π’nin basamaklarını merkezden dışa doğru gösteren spiral');
    plot.setMatch(null, limit);
    return;
  }

  const position = format.format(value.position);
  byId('position').textContent = position;
  byId('plot-number').textContent = value.query;
  byId('plot-position').textContent = `${position}. basamak`;
  canvas.setAttribute('aria-label', `π spirali. ${value.query} dizisi ilk kez ${position}. basamakta başlıyor.`);
  byId('occurrences').textContent = value.count === null
    ? '1 milyarlık aralıkta ilk eşleşme'
    : `${format.format(limit)} basamakta ${format.format(value.count)} eşleşme`;
  countButton.hidden = value.count !== null;
  countButton.disabled = false;
  byId('before').textContent = (value.nearBefore.length > 12 ? '…' : '') + value.nearBefore.slice(-12);
  byId('match').textContent = value.query;
  byId('after').textContent = value.nearAfter.slice(0, 12) + (value.nearAfter.length > 12 ? '…' : '');
  byId('sequence-note').textContent = sequenceNote;
  copy.querySelector('use').setAttribute('href', '#icon-copy');
  prepareLens(value);
  plot.setMatch(value, limit);
  showState('found', 'EŞLEŞME BULUNDU');
}

function clearFeedback() {
  errorMessage.hidden = true;
  input.removeAttribute('aria-invalid');
}

function syncScope() {
  byId('privacy-text').textContent = deepMode.checked
    ? 'Arama tarayıcında yapılır. Uzun diziler daha çok π verisi indirebilir.'
    : '10 milyonluk arama bu cihazda yapılır.';
}
scope.addEventListener('change', () => {
  syncScope();
  clearFeedback();
});
if (deepAvailable) {
  deepMode.checked = true;
} else {
  scope.hidden = true;
  localMode.checked = true;
}
syncScope();

function showMatch(value, limit, query) {
  if (value) {
    render(value, limit);
    return;
  }
  const offerDeep = deepAvailable && limit === localLimit ;
  const note = offerDeep ? ' Aramayı 1 milyar basamağa genişletebilirsin.' : ' Örneğin telefon numaranın son birkaç rakamını deneyebilirsin.';
  showState('empty', 'EŞLEŞME BULUNAMADI', `Bu dizi π’nin ilk ${format.format(limit)} basamağında bulunamadı.${note}`, offerDeep);
}

function search({ surprise = false, deep = deepMode.checked } = {}) {
  const query = input.value.replace(/[\s().+\-/]/g, '');
  if (!surprise && !/^\d{1,40}$/.test(query)) {
    errorMessage.textContent = query.length > 40 ? 'En fazla 40 rakam girebilirsin.' : 'Aramak için 0–9 arasındaki rakamları gir.';
    errorMessage.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    return;
  }
  clearFeedback();
  const id = ++request;
  const limit = deep ? deepLimit : localLimit;
  render(null, limit);
  showState('loading', 'ARANIYOR', surprise ? 'Bir koordinat seçiliyor…' : `π’nin ilk ${format.format(limit)} basamağında aranıyor…`);
  worker.postMessage({ id, query, surprise, deep });
}

worker.onerror = () => {
  showState('empty', 'ARAMA BAŞLATILAMADI', 'Aramayı başlatmak için sayfayı yeniden yükle.');
};
worker.onmessage = ({ data }) => {
  if (data.id !== request) return;
  if (data.scanned) {
    const progress = `${format.format(data.scanned)} / 1.000.000.000 basamak tarandı`;
    byId(data.countAll ? 'occurrences' : 'empty-note').textContent = progress;
    return;
  }
  if (data.error) {
    if (data.countAll) {
      byId('occurrences').textContent = 'Sayım tamamlanamadı. Tekrar deneyebilirsin.';
      countButton.disabled = false;
    } else {
      showState('empty', 'VERİ YÜKLENEMEDİ', 'π basamakları yüklenemedi. Yeniden denemek için π’de ara düğmesine bas.');
    }
    return;
  }
  if (data.surprise && data.match) input.value = data.match.query;
  showMatch(data.match, data.deep ? deepLimit : localLimit, data.query);
};

countButton.addEventListener('click', () => {
  if (!match || match.count !== null) return;
  countButton.disabled = true;
  byId('occurrences').textContent = 'Tüm eşleşmeler sayılıyor…';
  worker.postMessage({ id: ++request, query: match.query, deep: true, countAll: true });
});

byId('search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  search();
});
input.addEventListener('input', () => {
  clearFeedback();
  byId('deeper-option').hidden = true;
});

for (const example of document.querySelectorAll('[data-query]')) {
  example.addEventListener('click', () => {
    input.value = example.textContent;
    search();
  });
}
byId('surprise').addEventListener('click', () => {
  search({ surprise: true });
});
byId('search-deeper').addEventListener('click', () => {
  deepMode.checked = true;
  syncScope();
  search();
});

byId('zoom-in').addEventListener('click', () => plot.adjustZoom(1.35));
byId('zoom-out').addEventListener('click', () => plot.adjustZoom(1 / 1.35));
byId('zoom-reset').addEventListener('click', () => plot.adjustZoom(0));
function startFlight() {
  byId('spiral').closest('figure').scrollIntoView({
    block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  });
  plot.fly();
}
fly.addEventListener('click', startFlight);
byId('open-lens').addEventListener('click', startFlight);
shareButton.addEventListener('click', () => {
  if (match) openShare(match);
});

copy.addEventListener('click', async () => {
  const current = match;
  if (!current) return;
  let notice;
  try {
    await navigator.clipboard.writeText(current.nearBefore.slice(-12) + current.query + current.nearAfter.slice(0, 12));
    notice = 'Basamak dizisi kopyalandı.';
    if (current === match) copy.querySelector('use').setAttribute('href', '#icon-check');
  } catch {
    notice = 'Tarayıcı panoya erişemedi. Basamakları seçerek kopyalayabilirsin.';
  }
  if (current === match) byId('sequence-note').textContent = notice;
});

byId('show-help').addEventListener('click', () => help.showModal());
help.addEventListener('click', (event) => {
  if (event.target !== help) return;
  const { left, right, top, bottom } = help.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) help.close();
});

search();
