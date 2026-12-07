const DEFAULT_APP_URL = 'https://criarstudio3d.vercel.app';
const FALLBACK_DEV_URL =
  'https://ais-dev-sz6cfdrq3f2gpdtzuipudb-682875553486.us-west2.run.app';
const FALLBACK_PRE_URL =
  'https://ais-pre-sz6cfdrq3f2gpdtzuipudb-682875553486.us-west2.run.app';

const FIREBASE_PROJECT_ID = 'gen-lang-client-0622469739';
const FIREBASE_DATABASE_ID = 'ai-studio-316fc7ec-73c4-4b8c-9b5e-ce8209a67a69';

const DEFAULT_CATEGORIES = [
  { id: 'Natal', label: 'Natal', order: 0 },
  { id: 'Playstation', label: 'Acessórios Playstation', order: 1 },
  { id: 'Starlink', label: 'Acessórios Starlink', order: 2 },
  { id: 'DJI', label: 'Acessórios DJI', order: 3 },
  { id: 'FIMI', label: 'Acessórios FIMI', order: 4 },
];

const DEFAULT_PRICING = {
  plaPerKg: 120,
  petgPerKg: 145,
  cuiabaKwhRate: 1.05,
  printerWatts: 150,
  machinePerHour: 1.3,
  errorRatePercent: 10,
  marginPercent: 60,
  packaging: 2,
};

const COLOR_OPTIONS = [
  { name: 'Preto', hex: '#18181b' },
  { name: 'Branco', hex: '#ffffff' },
  { name: 'Cinza', hex: '#71717a' },
  { name: 'Prata', hex: '#cbd5e1' },
  { name: 'Grafite', hex: '#3f3f46' },
  { name: 'Azul', hex: '#2563eb' },
  { name: 'Azul Marinho', hex: '#1e3a8a' },
  { name: 'Azul Bebê', hex: '#7dd3fc' },
  { name: 'Vermelho', hex: '#dc2626' },
  { name: 'Verde', hex: '#16a34a' },
  { name: 'Verde Limão', hex: '#84cc16' },
  { name: 'Amarelo', hex: '#facc15' },
  { name: 'Laranja', hex: '#f97316' },
  { name: 'Roxo', hex: '#7c3aed' },
  { name: 'Rosa', hex: '#ec4899' },
  { name: 'Marrom', hex: '#78350f' },
  { name: 'Dourado', hex: '#d97706' },
  { name: 'Transparente', hex: '#e0f2fe' },
];

let appUrl = DEFAULT_APP_URL;
let authState = null;
let categories = [...DEFAULT_CATEGORIES];
let pricingSettings = { ...DEFAULT_PRICING };
let selectedColors = [];
let photos = [];
let coverIndex = 0;
let prevHoursStr = '';
let lastCategoriesSyncAt = 0;

const RESERVED_SECTION_NAMES = new Set([
  'destaques',
  'ofertas',
  'meus pedidos',
  'pedidos recebidos',
]);

function normalizeSectionName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

const el = (id) => document.getElementById(id);

function formatBRL(val) {
  const safe = Number.isFinite(val) ? val : 0;
  return safe.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function parseNum(val) {
  const n = Number(String(val || '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : 0;
}

function parseDurationToHours(val) {
  const trimmed = String(val || '').trim();
  if (!trimmed) return 0;
  if (trimmed.includes(':')) {
    const [rawH = '0', rawM = '0'] = trimmed.split(':');
    const hh = Number(rawH.replace(/\D/g, '')) || 0;
    const mm = Math.min(59, Number(rawM.replace(/\D/g, '').slice(0, 2)) || 0);
    return Math.round((hh + mm / 60) * 1000) / 1000;
  }
  const norm = trimmed.replace(',', '.');
  if (norm.includes('.')) {
    const dec = Number(norm);
    return Number.isFinite(dec) && dec > 0 ? dec : 0;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return 0;
  if (digits.length <= 2) return Number(digits) || 0;
  const hh = Number(digits.slice(0, -2)) || 0;
  const mm = Math.min(59, Number(digits.slice(-2)) || 0);
  return Math.round((hh + mm / 60) * 1000) / 1000;
}

function formatHoursToHHMM(hours) {
  if (!Number.isFinite(hours) || hours <= 0) return '';
  const totalMin = Math.round(hours * 60);
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function calculateSuggestedOldPrice(currentPrice) {
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) return 0;
  const rawOld = currentPrice * 1.25;
  let oldRounded = Math.ceil(rawOld - 0.9 - 1e-9) + 0.9;
  if (oldRounded <= currentPrice + 0.5) {
    oldRounded = Math.ceil(currentPrice + 2 - 0.9 - 1e-9) + 0.9;
  }
  return Math.round(oldRounded * 100) / 100;
}

function calculatePricing(hours, grams, material) {
  const safeHours = Math.max(0, Number.isFinite(hours) ? hours : 0);
  const safeGrams = Math.max(0, Number.isFinite(grams) ? grams : 0);
  const estimatedByTime = safeGrams <= 0;
  const usedWeightGrams = estimatedByTime ? safeHours * 12 : safeGrams;
  const kgPrice =
    material === 'PETG' ? pricingSettings.petgPerKg : pricingSettings.plaPerKg;

  const materialCost = (usedWeightGrams / 1000) * kgPrice;
  const energyCost =
    safeHours *
    (pricingSettings.printerWatts / 1000) *
    pricingSettings.cuiabaKwhRate;
  const machineCost = safeHours * pricingSettings.machinePerHour;
  const packagingCost = pricingSettings.packaging;

  const subtotal = materialCost + energyCost + machineCost + packagingCost;
  const errorCost = subtotal * (pricingSettings.errorRatePercent / 100);
  const cost = subtotal + errorCost;

  const rawSuggested = cost * (1 + pricingSettings.marginPercent / 100);
  const suggestedPrice =
    Math.round(Math.max(1.9, Math.ceil(rawSuggested - 0.9 - 1e-9) + 0.9) * 100) /
    100;
  const suggestedOldPrice = calculateSuggestedOldPrice(suggestedPrice);

  return {
    cost: Math.round(cost * 100) / 100,
    suggestedPrice,
    suggestedOldPrice,
    materialCost: Math.round(materialCost * 100) / 100,
    energyCost: Math.round(energyCost * 100) / 100,
    machineCost: Math.round(machineCost * 100) / 100,
    errorCost: Math.round(errorCost * 100) / 100,
    packagingCost: Math.round(packagingCost * 100) / 100,
    usedWeightGrams: Math.round(usedWeightGrams * 10) / 10,
    estimatedByTime,
  };
}

function sanitizeIdSlug(name) {
  const base = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base || 'peca'}-${suffix}`;
}

function getContactKey(email) {
  const e = String(email || '').trim().toLowerCase();
  if (e === 'johny.f.melo@gmail.com') return 'johny';
  if (e === 'karoll06araujo@gmail.com') return 'karol';
  return null;
}

function setSubmitStatus(text, type) {
  const node = el('submit-status');
  if (!text) {
    node.className = 'submit-status hidden';
    node.textContent = '';
    return;
  }
  node.textContent = text;
  node.className = `submit-status ${type === 'ok' ? 'ok' : 'err'}`;
}

function renderCategories() {
  const select = el('field-section');
  const current = select.value;
  select.innerHTML = '';
  const sorted = [...categories].sort(
    (a, b) =>
      (a.order ?? 0) - (b.order ?? 0) ||
      String(a.label || '').localeCompare(String(b.label || ''), 'pt-BR'),
  );
  for (const cat of sorted) {
    const opt = document.createElement('option');
    opt.value = cat.id;
    opt.textContent = cat.label;
    select.appendChild(opt);
  }
  if (current && sorted.some((c) => c.id === current)) {
    select.value = current;
  }
}

function renderColors() {
  const grid = el('colors-grid');
  grid.innerHTML = '';
  for (const color of COLOR_OPTIONS) {
    const active = selectedColors.includes(color.name);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `color-chip${active ? ' active' : ''}`;
    btn.innerHTML = `<span class="color-dot" style="background:${color.hex}"></span><span>${color.name}</span>`;
    btn.addEventListener('click', () => {
      if (selectedColors.includes(color.name)) {
        selectedColors = selectedColors.filter((c) => c !== color.name);
      } else if (selectedColors.length < 20) {
        selectedColors = [...selectedColors, color.name];
      }
      renderColors();
    });
    grid.appendChild(btn);
  }
  el('colors-count').textContent =
    selectedColors.length > 0 ? `(${selectedColors.length})` : '';
  el('btn-clear-colors').classList.toggle('hidden', selectedColors.length === 0);
}

function renderPhotos() {
  const grid = el('photos-grid');
  grid.innerHTML = '';
  el('photos-count').textContent = String(photos.length);

  photos.forEach((src, idx) => {
    const item = document.createElement('div');
    item.className = `photo-item${idx === coverIndex ? ' cover' : ''}`;

    const img = document.createElement('img');
    img.src = src;
    img.alt = `Foto ${idx + 1}`;
    item.appendChild(img);

    const actions = document.createElement('div');
    actions.className = 'photo-actions';

    const coverBtn = document.createElement('button');
    coverBtn.type = 'button';
    coverBtn.className = `cover-btn${idx === coverIndex ? ' active' : ''}`;
    coverBtn.textContent = idx === coverIndex ? '★ Capa' : 'Usar capa';
    coverBtn.addEventListener('click', () => {
      coverIndex = idx;
      renderPhotos();
    });

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'remove-btn';
    removeBtn.textContent = '✕';
    removeBtn.title = 'Remover foto';
    removeBtn.addEventListener('click', () => {
      photos = photos.filter((_, i) => i !== idx);
      if (coverIndex >= photos.length) coverIndex = 0;
      renderPhotos();
    });

    actions.appendChild(coverBtn);
    actions.appendChild(removeBtn);
    item.appendChild(actions);
    grid.appendChild(item);
  });
}

function updateLiveCalc() {
  const hours = parseDurationToHours(el('field-hours').value);
  const grams = parseNum(el('field-grams').value);
  const material = el('field-material').value === 'PETG' ? 'PETG' : 'PLA';
  const price = parseNum(el('field-price').value);
  const card = el('calc-card');

  if (hours <= 0 && grams <= 0) {
    card.classList.add('hidden');
    return;
  }

  const calc = calculatePricing(hours, grams, material);
  card.classList.remove('hidden');
  el('calc-summary').textContent = `Custo: ${formatBRL(calc.cost)} · Sugerido: ${formatBRL(calc.suggestedPrice)}`;
  el('calc-breakdown').textContent =
    `${material} (${calc.usedWeightGrams}g): ${formatBRL(calc.materialCost)} · Energia: ${formatBRL(calc.energyCost)} · Máquina: ${formatBRL(calc.machineCost)} · Erros/Emb.: ${formatBRL(calc.errorCost + calc.packagingCost)}`;

  const profitBox = el('profit-box');
  if (price > 0) {
    const profit = Math.round((price - calc.cost) * 100) / 100;
    const margin = Math.round((profit / price) * 1000) / 10;
    const markup = calc.cost > 0 ? Math.round((profit / calc.cost) * 1000) / 10 : 0;
    profitBox.classList.remove('hidden', 'positive', 'negative', 'neutral');
    profitBox.classList.add(
      profit > 0 ? 'positive' : profit < 0 ? 'negative' : 'neutral',
    );
    el('profit-value').textContent = `${profit >= 0 ? '+' : ''}${formatBRL(profit)}`;
    el('profit-margin').textContent = `Margem: ${margin.toFixed(1)}%`;
    el('profit-markup').textContent = `S/ custo: ${markup.toFixed(1)}%`;
  } else {
    profitBox.classList.add('hidden');
  }
}

async function compressDataUrl(sourceUrl) {
  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Imagem inválida'));
    image.src = sourceUrl;
  });

  const maxDim = 640;
  let w = img.naturalWidth || img.width || 640;
  let h = img.naturalHeight || img.height || 640;
  if (w > maxDim || h > maxDim) {
    if (w >= h) {
      h = Math.round((h / w) * maxDim);
      w = maxDim;
    } else {
      w = Math.round((w / h) * maxDim);
      h = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, w);
  canvas.height = Math.max(1, h);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  let dataUrl = canvas.toDataURL('image/jpeg', 0.72);
  for (const q of [0.72, 0.58, 0.45, 0.34]) {
    dataUrl = canvas.toDataURL('image/jpeg', q);
    if (dataUrl.length <= 70000) break;
  }

  if (dataUrl.length > 70000) {
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(canvas.width * 0.65));
    small.height = Math.max(1, Math.round(canvas.height * 0.65));
    const sCtx = small.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(canvas, 0, 0, small.width, small.height);
      for (const q of [0.52, 0.4, 0.28]) {
        dataUrl = small.toDataURL('image/jpeg', q);
        if (dataUrl.length <= 75000) break;
      }
    }
  }

  return dataUrl;
}

async function addImagesFromUrls(urls) {
  for (const url of urls) {
    if (photos.length >= 10) break;
    if (!url) continue;
    try {
      let rawDataUrl = url;
      if (!url.startsWith('data:image/')) {
        const res = await chrome.runtime.sendMessage({
          type: 'CRIAR_EXT_FETCH_IMAGE',
          url,
        });
        if (!res || !res.ok || !res.dataUrl) continue;
        rawDataUrl = res.dataUrl;
      }
      const compressed = await compressDataUrl(rawDataUrl);
      if (!photos.includes(compressed) && photos.length < 10) {
        photos.push(compressed);
      }
    } catch {
      // Ignore individual image errors
    }
  }
  renderPhotos();
}

async function ensureFreshToken() {
  if (!authState || !authState.refreshToken || !authState.apiKey) {
    throw new Error('Conecte sua conta Google antes de publicar.');
  }

  const age = Date.now() - (authState.obtainedAt || 0);
  if (authState.idToken && age < 45 * 60 * 1000) {
    return authState.idToken;
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: authState.refreshToken,
  });

  const res = await fetch(
    `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(authState.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    },
  );
  const data = await res.json();
  if (!res.ok || !data.id_token) {
    throw new Error('Sessão expirada. Clique em "Conectar com Google" novamente.');
  }

  authState = {
    ...authState,
    idToken: data.id_token,
    refreshToken: data.refresh_token || authState.refreshToken,
    obtainedAt: Date.now(),
  };
  await chrome.storage.local.set({ firebaseAuth: authState });
  return authState.idToken;
}

function firestoreBaseUrl() {
  const proj = authState?.projectId || FIREBASE_PROJECT_ID;
  const dbId = authState?.databaseId || FIREBASE_DATABASE_ID;
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(proj)}/databases/${encodeURIComponent(dbId)}/documents`;
}

function readNumField(field, fallback) {
  if (!field) return fallback;
  if (typeof field.doubleValue === 'number') return field.doubleValue;
  if (typeof field.integerValue !== 'undefined') return Number(field.integerValue);
  return fallback;
}

const METADATA_CACHE_TTL_MS = 10 * 60 * 1000;

async function syncPublicCategories(force = false) {
  const now = Date.now();
  if (!force && now - lastCategoriesSyncAt < METADATA_CACHE_TTL_MS) return;
  lastCategoriesSyncAt = now;

  try {
    const base = firestoreBaseUrl();
    const res = await fetch(`${base}:runQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'categories' }],
          limit: 100,
        },
      }),
    });
    if (!res.ok) return;
    const rows = await res.json();
    if (!Array.isArray(rows)) return;

    const loaded = rows
      .map((row) => row?.document)
      .filter((d) => d && typeof d.name === 'string')
      .map((d) => {
        const id = d.name.split('/').pop();
        const f = d.fields || {};
        return {
          id,
          label: f.label?.stringValue || id,
          order: readNumField(f.order, 0),
        };
      })
      .filter((cat) => !RESERVED_SECTION_NAMES.has(normalizeSectionName(cat.label)));

    if (loaded.length > 0) {
      categories = loaded;
      renderCategories();
      await chrome.storage.local.set({
        cachedCategories: loaded,
        categoriesSyncedAt: now,
      });
    }
  } catch {
    // Keep current categories silently
  }
}

async function syncStoreMetadata(force = false) {
  void syncPublicCategories(force);
  if (!authState) return;
  if (!force) {
    const cached = await chrome.storage.local.get(['pricingSyncedAt']);
    if (
      cached.pricingSyncedAt &&
      Date.now() - cached.pricingSyncedAt < METADATA_CACHE_TTL_MS
    ) {
      return;
    }
  }
  try {
    let token = await ensureFreshToken();
    const base = firestoreBaseUrl();

    let priceRes = await fetch(`${base}/settings/pricing`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (priceRes.status === 401 && authState) {
      authState = { ...authState, obtainedAt: 0 };
      token = await ensureFreshToken();
      priceRes = await fetch(`${base}/settings/pricing`, {
        headers: { Authorization: `Bearer ${token}` },
      });
    }

    if (priceRes.ok) {
      const priceJson = await priceRes.json();
      const f = priceJson.fields || {};
      pricingSettings = {
        plaPerKg: readNumField(f.plaPerKg, DEFAULT_PRICING.plaPerKg),
        petgPerKg: readNumField(f.petgPerKg, DEFAULT_PRICING.petgPerKg),
        cuiabaKwhRate: readNumField(f.cuiabaKwhRate, DEFAULT_PRICING.cuiabaKwhRate),
        printerWatts: readNumField(f.printerWatts, DEFAULT_PRICING.printerWatts),
        machinePerHour: readNumField(f.machinePerHour, DEFAULT_PRICING.machinePerHour),
        errorRatePercent: readNumField(f.errorRatePercent, DEFAULT_PRICING.errorRatePercent),
        marginPercent: readNumField(f.marginPercent, DEFAULT_PRICING.marginPercent),
        packaging: readNumField(f.packaging, DEFAULT_PRICING.packaging),
      };
      updateLiveCalc();
      await chrome.storage.local.set({
        cachedPricingSettings: pricingSettings,
        pricingSyncedAt: Date.now(),
      });
    }
  } catch {
    // Keep defaults silently
  }
}

function renderAuth() {
  const disconnected = el('auth-disconnected');
  const connected = el('auth-connected');
  if (!authState || !authState.email) {
    disconnected.classList.remove('hidden');
    connected.classList.add('hidden');
    return;
  }

  disconnected.classList.add('hidden');
  connected.classList.remove('hidden');
  el('user-name').textContent = authState.displayName || authState.email;
  el('user-email').textContent = authState.email;
  const avatar = el('user-avatar');
  if (authState.photoURL) {
    avatar.src = authState.photoURL;
    avatar.classList.remove('hidden');
  } else {
    avatar.classList.add('hidden');
  }
}

// Executed inside the active webpage tab
async function extractFromActiveTab() {
  const result = {
    url: window.location.href,
    name: '',
    description: '',
    hours: null,
    grams: null,
    material: null,
    images: [],
  };

  const isMakerWorld = /(^|\.)makerworld\.com(\.cn)?$/i.test(window.location.hostname);
  const modelIdMatch = window.location.pathname.match(/\/models\/(\d+)/);
  const modelId = modelIdMatch ? modelIdMatch[1] : null;
  const profileIdMatch = window.location.hash.match(/profileId-(\d+)/i);
  const activeProfileId = profileIdMatch ? profileIdMatch[1] : null;

  const seenImageKeys = new Set();
  const normalizeImgUrl = (src) => {
    if (!src || typeof src !== 'string') return '';
    let clean = src.trim();
    if (clean.startsWith('//')) clean = `${window.location.protocol}${clean}`;
    if (!/^https?:\/\//i.test(clean)) return '';
    if (isMakerWorld && /x-oss-process=/i.test(clean)) {
      clean = clean
        .replace(/resize,w_\d+/gi, 'resize,w_1000')
        .replace(/resize,h_\d+/gi, 'resize,w_1000');
    }
    return clean;
  };

  const pushImg = (src) => {
    const clean = normalizeImgUrl(src);
    if (!clean) return;
    if (/avatar|favicon|logo|badge|emoji|icon|\/static\/|sprite/i.test(clean)) return;
    const baseKey = clean.split('?')[0];
    if (!seenImageKeys.has(baseKey)) {
      seenImageKeys.add(baseKey);
      result.images.push(clean);
    }
  };

  const parseMetricsFromText = (txt) => {
    const out = { hours: null, grams: null, material: null };
    if (!txt) return out;
    const hmMatch = txt.match(/\b(\d{1,2})\s*h\s*(\d{1,2})\s*m(?:in)?\b/i);
    const decHour = txt.match(/\b(\d+(?:[.,]\d+)?)\s*h\b/i);
    const minOnly = txt.match(/\b(\d{1,3})\s*min\b/i);
    if (hmMatch) {
      out.hours =
        Math.round(
          ((Number(hmMatch[1]) || 0) + (Number(hmMatch[2]) || 0) / 60) * 100,
        ) / 100;
    } else if (decHour) {
      const hVal = Number(decHour[1].replace(',', '.'));
      if (Number.isFinite(hVal) && hVal > 0 && hVal < 1000) {
        out.hours = Math.round(hVal * 100) / 100;
      }
    } else if (minOnly) {
      const mVal = Number(minOnly[1]);
      if (Number.isFinite(mVal) && mVal > 0) {
        out.hours = Math.round((mVal / 60) * 100) / 100;
      }
    }
    const gm = txt.match(/\b(\d{1,4}(?:[.,]\d+)?)\s*g\b/);
    if (gm) {
      const gVal = Number(gm[1].replace(',', '.'));
      if (Number.isFinite(gVal) && gVal >= 1 && gVal <= 20000) {
        out.grams = Math.round(gVal);
      }
    }
    if (/\bPETG\b/i.test(txt)) out.material = 'PETG';
    else if (/\bPLA\b/i.test(txt)) out.material = 'PLA';
    return out;
  };

  // 1. Check currently open MakerWorld tooltip (#mouse-over-popover-root / [role="tooltip"])
  const openTooltip =
    document.querySelector('#mouse-over-popover-root') ||
    document.querySelector('[role="tooltip"]');
  if (openTooltip && (openTooltip.innerText || '').trim()) {
    const ttMetrics = parseMetricsFromText(openTooltip.innerText);
    if (ttMetrics.hours) result.hours = ttMetrics.hours;
    if (ttMetrics.grams) result.grams = ttMetrics.grams;
    if (ttMetrics.material) result.material = ttMetrics.material;
  }

  // 2. Parse fresh __NEXT_DATA__ (fetch current URL if Next.js SPA navigated)
  let nextData = null;
  const parseNextFromDoc = (doc) => {
    const s = doc.querySelector('script#__NEXT_DATA__');
    if (!s || !s.textContent) return null;
    try {
      return JSON.parse(s.textContent);
    } catch {
      return null;
    }
  };

  const domNext = parseNextFromDoc(document);
  const domDesignId =
    domNext?.props?.pageProps?.design?.id ||
    domNext?.props?.pageProps?.model?.id;
  if (
    domNext &&
    (!modelId || String(domDesignId || '') === String(modelId))
  ) {
    nextData = domNext;
  } else if (isMakerWorld) {
    try {
      const res = await fetch(window.location.href, { credentials: 'include' });
      if (res.ok) {
        const html = await res.text();
        const parsedDoc = new DOMParser().parseFromString(html, 'text/html');
        nextData = parseNextFromDoc(parsedDoc);
      }
    } catch {
      nextData = domNext;
    }
  }

  let fallbackSummary = '';
  if (nextData) {
    const pageProps = nextData?.props?.pageProps;
    const design = pageProps?.design || pageProps?.model || pageProps;
    if (design && typeof design === 'object') {
      if (typeof design.title === 'string' && design.title.trim()) {
        result.name = design.title.trim();
      }
      const rawSummary = design.summary || design.designDescription || '';
      if (typeof rawSummary === 'string' && rawSummary) {
        const tmp = document.createElement('div');
        tmp.innerHTML = rawSummary;
        fallbackSummary = (tmp.textContent || '').replace(/\s+/g, ' ').trim();
      }

      if (typeof design.cover === 'string') pushImg(design.cover);
      const pics =
        design?.designExtension?.design_pictures || design?.pictures || [];
      if (Array.isArray(pics)) {
        for (const pic of pics) pushImg(pic?.url);
      }

      const instances = design.instances || pageProps?.instances || [];
      if (Array.isArray(instances) && instances.length > 0) {
        const chosen =
          (activeProfileId &&
            instances.find((inst) => String(inst?.id) === String(activeProfileId))) ||
          instances[0];

        if (Array.isArray(chosen?.pictures)) {
          for (const pic of chosen.pictures) pushImg(pic?.url);
        }

        const modelInfo = chosen?.extention?.modelInfo || chosen;
        const pred = Number(chosen?.prediction || modelInfo?.prediction || 0);
        if (!result.hours && pred > 0) {
          result.hours = Math.round((pred / 3600) * 100) / 100;
        }
        const weight = Number(chosen?.weight || modelInfo?.weight || 0);
        if (!result.grams && weight > 0) {
          result.grams = Math.round(weight);
        }

        const plates = modelInfo?.plates || [];
        if (Array.isArray(plates) && plates.length > 0) {
          let totalSec = 0;
          let totalWeight = 0;
          for (const p of plates) {
            totalSec += Number(p?.prediction || 0);
            totalWeight += Number(p?.weight || 0);
            const fils = p?.filaments || [];
            if (!result.material && Array.isArray(fils)) {
              for (const f of fils) {
                const t = String(f?.type || '').toUpperCase();
                if (t.includes('PETG')) result.material = 'PETG';
                else if (t.includes('PLA')) result.material = 'PLA';
              }
            }
          }
          if (!result.hours && totalSec > 0) {
            result.hours = Math.round((totalSec / 3600) * 100) / 100;
          }
          if (!result.grams && totalWeight > 0) {
            result.grams = Math.round(totalWeight);
          }
        }
      }
    }
  }

  // 3. If MakerWorld weight is still missing, briefly trigger hover on active profile card to read #mouse-over-popover-root
  if (isMakerWorld && !result.grams) {
    const profileCards = Array.from(
      document.querySelectorAll('[class*="profile" i], [id*="profile" i], [data-profile-id]'),
    );
    let targetCard = null;
    if (activeProfileId) {
      targetCard = profileCards.find((elNode) => {
        const idAttr = elNode.getAttribute('data-profile-id') || elNode.id || '';
        const href = elNode.getAttribute('href') || '';
        return idAttr.includes(activeProfileId) || href.includes(activeProfileId);
      });
    }
    if (!targetCard) {
      targetCard = profileCards.find((elNode) => {
        const style = window.getComputedStyle(elNode);
        return (
          /rgb\(0,\s*174,\s*66\)|rgb\(34,\s*197,\s*94\)/i.test(style.borderColor || '') ||
          /\bPlaca\b|\bPlate\b/i.test(elNode.innerText || '')
        );
      });
    }
    if (targetCard) {
      try {
        targetCard.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        targetCard.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        await new Promise((r) => setTimeout(r, 260));
        const tt =
          document.querySelector('#mouse-over-popover-root') ||
          document.querySelector('[role="tooltip"]');
        if (tt && (tt.innerText || '').trim()) {
          const ttMetrics = parseMetricsFromText(tt.innerText);
          if (!result.hours && ttMetrics.hours) result.hours = ttMetrics.hours;
          if (!result.grams && ttMetrics.grams) result.grams = ttMetrics.grams;
          if (!result.material && ttMetrics.material) result.material = ttMetrics.material;
        }
        targetCard.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
        targetCard.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
      } catch {
        // Ignore hover fallback error
      }
    }
  }

  // 4. Extract translated/visible Description directly from MakerWorld "Descrição" tab panel
  const cleanDescriptionText = (raw) => {
    const ignoredLines = [
      /^descrição$/i,
      /^description$/i,
      /conteúdo foi traduzido automaticamente/i,
      /automatically translated/i,
      /^mostrar original$/i,
      /^show original$/i,
      /^boost me/i,
      /considere me dar um boost/i,
      /^impulsionar$/i,
      /^muito obrigado!*$/i,
    ];
    return String(raw || '')
      .split('\n')
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter((l) => l.length > 0 && !ignoredLines.some((re) => re.test(l)))
      .join('\n')
      .trim();
  };

  if (isMakerWorld) {
    const richSelectors = [
      '[class*="rich_text" i]',
      '[class*="richText" i]',
      '[class*="markdown" i]',
      '[class*="DesignDesc" i]',
      '[class*="design-desc" i]',
      '[class*="model-desc" i]',
    ];
    let bestDesc = '';
    for (const sel of richSelectors) {
      for (const node of Array.from(document.querySelectorAll(sel))) {
        const rect = node.getBoundingClientRect();
        if (rect.left < 120 || node.closest('nav, aside')) continue;
        const cleaned = cleanDescriptionText(node.innerText || '');
        if (cleaned.length > bestDesc.length) bestDesc = cleaned;
      }
    }

    if (!bestDesc) {
      const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, div, span'));
      const descHeading = headings.find((elNode) => {
        const t = (elNode.textContent || '').trim();
        const rect = elNode.getBoundingClientRect();
        return (
          rect.left > 140 &&
          !elNode.closest('nav, aside, [role="tablist"]') &&
          /^(Descrição|Description)$/i.test(t)
        );
      });
      if (descHeading && descHeading.parentElement) {
        const containerText = cleanDescriptionText(descHeading.parentElement.innerText || '');
        if (containerText.length >= 20) {
          bestDesc = containerText;
        }
      }
    }

    if (bestDesc.length >= 15) {
      result.description = bestDesc;
    }
  }

  // 5. Collect ALL gallery thumbnail photos on MakerWorld (avoiding sidebar recommendations)
  if (isMakerWorld) {
    const gallerySelectors = [
      '[class*="gallery" i] img',
      '[class*="swiper" i] img',
      '[class*="carousel" i] img',
      '[class*="slider" i] img',
      '[class*="thumb" i] img',
      'img[src*="makerworld.bblmw.com/makerworld/model/"]',
    ];
    for (const sel of gallerySelectors) {
      for (const img of Array.from(document.querySelectorAll(sel))) {
        if (img.closest('aside, nav, [class*="recommend" i], [class*="idea" i], [class*="related" i]')) {
          continue;
        }
        const src = img.currentSrc || img.getAttribute('src') || img.getAttribute('data-src') || '';
        if (src && !/\/avatar\//i.test(src)) {
          pushImg(src);
        }
        if (result.images.length >= 12) break;
      }
      if (result.images.length >= 12) break;
    }
  }

  const getMeta = (key) => {
    const node =
      document.querySelector(`meta[property="${key}"]`) ||
      document.querySelector(`meta[name="${key}"]`);
    return node ? (node.getAttribute('content') || '').trim() : '';
  };

  if (!result.name) {
    result.name =
      (document.querySelector('h1')?.textContent || '').trim() ||
      getMeta('og:title')
        .replace(/\s*\|\s*(MakerWorld|Printables|Thingiverse).*$/i, '')
        .replace(/\s*-\s*(MakerWorld|Printables|Thingiverse).*$/i, '')
        .trim() ||
      document.title.trim();
  }

  if (!result.description) {
    result.description =
      fallbackSummary || getMeta('og:description') || getMeta('description');
  }

  const ogImg = getMeta('og:image');
  if (ogImg) pushImg(ogImg);

  for (const img of Array.from(document.querySelectorAll('img'))) {
    if (img.closest('aside, nav, [class*="recommend" i], [class*="idea" i], [class*="related" i]')) {
      continue;
    }
    const rect = img.getBoundingClientRect();
    const w = img.naturalWidth || rect.width || 0;
    const h = img.naturalHeight || rect.height || 0;
    if (w >= 200 && h >= 150) {
      pushImg(img.currentSrc || img.src);
    }
    if (result.images.length >= 12) break;
  }

  // 6. Final fallback heuristics from visible page text
  const bodyText = (document.body?.innerText || '').slice(0, 15000);
  if (!result.hours || !result.grams || !result.material) {
    const fb = parseMetricsFromText(bodyText);
    if (!result.hours && fb.hours) result.hours = fb.hours;
    if (!result.grams && fb.grams) result.grams = fb.grams;
    if (!result.material && fb.material) result.material = fb.material;
  }

  result.images = result.images.slice(0, 10);
  return result;
}

async function handleCaptureTab() {
  const statusEl = el('capture-status');
  statusEl.textContent = 'Lendo página atual...';
  setSubmitStatus('', '');

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id || !tab.url || !/^https?:\/\//i.test(tab.url)) {
      statusEl.textContent = 'Abra um site (ex.: MakerWorld) para capturar.';
      return;
    }

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractFromActiveTab,
    });

    if (!result) {
      statusEl.textContent = 'Não foi possível ler esta página.';
      return;
    }

    if (result.url) el('field-url').value = result.url.slice(0, 500);
    if (result.name) el('field-name').value = result.name.slice(0, 120);
    if (result.description) {
      el('field-description').value = result.description.slice(0, 1200);
    }
    if (result.material) el('field-material').value = result.material;
    if (result.hours) {
      const formattedHours = formatHoursToHHMM(result.hours);
      el('field-hours').value = formattedHours;
      prevHoursStr = formattedHours;
    }
    if (result.grams) el('field-grams').value = String(result.grams);

    if (Array.isArray(result.images) && result.images.length > 0) {
      photos = [];
      coverIndex = 0;
      statusEl.textContent = 'Baixando e otimizando fotos...';
      await addImagesFromUrls(result.images);
    }

    updateLiveCalc();
    statusEl.textContent = `Capturado! (${photos.length} foto${photos.length === 1 ? '' : 's'}) Confira e publique.`;
  } catch (err) {
    statusEl.textContent =
      err instanceof Error ? err.message : 'Erro ao capturar página.';
  }
}

async function handlePublish(e) {
  e.preventDefault();
  setSubmitStatus('', '');

  const name = el('field-name').value.trim().slice(0, 120);
  const section = el('field-section').value || categories[0]?.id || 'Natal';
  const material = el('field-material').value === 'PETG' ? 'PETG' : 'PLA';
  const hours = Math.min(1000, Math.max(0, parseDurationToHours(el('field-hours').value)));
  const grams = Math.min(50000, Math.max(0, parseNum(el('field-grams').value)));
  const price = Math.round(parseNum(el('field-price').value) * 100) / 100;
  const oldPriceRaw = parseNum(el('field-old-price').value);
  const oldPrice = oldPriceRaw > 0 ? Math.round(oldPriceRaw * 100) / 100 : 0;
  const manualPrice = el('field-manual-price').checked;
  const description = el('field-description').value.trim().slice(0, 1200);
  const makerWorldUrl = el('field-url').value.trim().slice(0, 500);

  if (!name) {
    setSubmitStatus('Informe o nome do produto.', 'err');
    return;
  }
  if (price <= 0) {
    setSubmitStatus('Informe um preço válido maior que zero.', 'err');
    return;
  }
  if (oldPrice > 0 && oldPrice <= price) {
    setSubmitStatus('O preço antigo deve ser maior que o preço atual.', 'err');
    return;
  }

  const contactKey = getContactKey(authState?.email);
  if (!authState || !authState.uid || !contactKey) {
    setSubmitStatus('Conecte uma conta de administrador autorizada primeiro.', 'err');
    return;
  }

  const orderedPhotos =
    photos.length > 0 && coverIndex > 0 && coverIndex < photos.length
      ? [photos[coverIndex], ...photos.filter((_, i) => i !== coverIndex)]
      : photos;

  const docId = sanitizeIdSlug(name);
  const btn = el('btn-submit');
  btn.disabled = true;
  btn.textContent = 'Publicando...';

  try {
    const token = await ensureFreshToken();
    const uploadBase = await resolveWorkingAppUrl();
    const finalPhotos = await Promise.all(
      orderedPhotos.slice(0, 10).map(async (photoItem) => {
        if (!photoItem || !photoItem.startsWith('data:image/')) {
          return photoItem;
        }
        try {
          const upRes = await fetch(`${uploadBase}/api/r2-upload`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ dataUrl: photoItem }),
          });
          if (!upRes.ok) return photoItem;
          const upData = await upRes.json();
          return typeof upData?.url === 'string' && upData.url.startsWith('http')
            ? upData.url
            : photoItem;
        } catch {
          return photoItem;
        }
      }),
    );

    const proj = authState.projectId || FIREBASE_PROJECT_ID;
    const dbId = authState.databaseId || FIREBASE_DATABASE_ID;
    const docPrefix = `projects/${proj}/databases/${dbId}/documents`;

    const commitBody = {
      writes: [
        {
          currentDocument: { exists: false },
          update: {
            name: `${docPrefix}/products/${docId}`,
            fields: {
              name: { stringValue: name },
              section: { stringValue: section },
              material: { stringValue: material },
              price: { doubleValue: price },
              oldPrice: { doubleValue: oldPrice },
              emoji: { stringValue: '📦' },
              description: { stringValue: description },
              photo: { stringValue: finalPhotos[0] || '' },
              photos: {
                arrayValue: {
                  values: finalPhotos.slice(0, 10).map((p) => ({ stringValue: p })),
                },
              },
              makerWorldUrl: { stringValue: makerWorldUrl },
              hours: { doubleValue: hours },
              grams: { doubleValue: grams },
              clicks: { integerValue: '0' },
              searches: { integerValue: '0' },
              manualPrice: { booleanValue: manualPrice },
              colors: {
                arrayValue: {
                  values: selectedColors.slice(0, 20).map((c) => ({ stringValue: c })),
                },
              },
              ownerId: { stringValue: authState.uid },
              contactKey: { stringValue: contactKey },
            },
          },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
        },
        {
          update: {
            name: `${docPrefix}/settings/store`,
            fields: {
              clearedByOwner: { booleanValue: false },
              updatedBy: { stringValue: authState.uid },
            },
          },
          updateTransforms: [
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
        },
      ],
    };

    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(proj)}/databases/${encodeURIComponent(dbId)}/documents:commit`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(commitBody),
      },
    );

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      const rawMsg = String(errJson?.error?.message || `Erro HTTP ${res.status}`);
      const isQuota =
        res.status === 429 ||
        /quota limit exceeded|resource_exhausted/i.test(rawMsg);
      throw new Error(
        isQuota
          ? 'Limite diário gratuito de leituras do Firebase atingido. Aguarde a virada do dia (ou ative o plano Blaze no Firebase) e tente novamente.'
          : rawMsg,
      );
    }

    resetForm();
    el('capture-status').textContent =
      'Publicado! Abra outro modelo no MakerWorld e clique em capturar.';
    setSubmitStatus('Produto publicado no catálogo com sucesso!', 'ok');
  } catch (err) {
    setSubmitStatus(
      err instanceof Error ? err.message : 'Erro ao publicar produto.',
      'err',
    );
  } finally {
    btn.disabled = false;
    btn.textContent = 'Publicar no catálogo';
  }
}

function resetForm() {
  el('product-form').reset();
  prevHoursStr = '';
  selectedColors = [];
  photos = [];
  coverIndex = 0;
  renderColors();
  renderPhotos();
  updateLiveCalc();
  setSubmitStatus('', '');
  el('capture-status').textContent =
    'Abra um modelo no MakerWorld (ou outro site) e clique em capturar.';
}

function handleDurationInput() {
  const input = el('field-hours');
  const cleaned = input.value.replace(/[^\d:]/g, '');
  const firstColon = cleaned.indexOf(':');
  let next = cleaned;

  if (firstColon !== -1) {
    const hh = cleaned.slice(0, firstColon).slice(0, 3);
    const mm = cleaned
      .slice(firstColon + 1)
      .replace(/:/g, '')
      .slice(0, 2);
    next = `${hh}:${mm}`;
  } else if (cleaned.length > prevHoursStr.length && cleaned.length >= 3) {
    next = `${cleaned.slice(0, 2)}:${cleaned.slice(2, 4)}`;
  } else {
    next = cleaned.slice(0, 4);
  }

  input.value = next;
  prevHoursStr = next;
  updateLiveCalc();
}

function handleDurationBlur() {
  const input = el('field-hours');
  const parsed = parseDurationToHours(input.value);
  const formatted = parsed > 0 ? formatHoursToHHMM(parsed) : '';
  input.value = formatted;
  prevHoursStr = formatted;
  updateLiveCalc();
}

async function requestSyncFromOpenTabs() {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (typeof tab.id === 'number') {
        chrome.tabs
          .sendMessage(tab.id, { type: 'CRIAR_EXT_REQUEST_SYNC' })
          .catch(() => {});
      }
    }
  } catch {
    // Ignore tab query errors
  }
}

async function resolveWorkingAppUrl() {
  const candidates = Array.from(
    new Set([DEFAULT_APP_URL, appUrl].filter((u) => u && !u.includes('.run.app'))),
  );
  for (const candidate of candidates) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${candidate}/`, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        return candidate;
      }
    } catch {
      // Try next candidate
    }
  }
  return DEFAULT_APP_URL;
}

async function init() {
  const stored = await chrome.storage.local.get([
    'appUrl',
    'firebaseAuth',
    'theme',
    'cachedCategories',
    'categoriesSyncedAt',
    'cachedPricingSettings',
  ]);

  if (Array.isArray(stored.cachedCategories) && stored.cachedCategories.length > 0) {
    categories = stored.cachedCategories;
  }
  if (stored.cachedPricingSettings && typeof stored.cachedPricingSettings === 'object') {
    pricingSettings = { ...DEFAULT_PRICING, ...stored.cachedPricingSettings };
  }
  if (typeof stored.categoriesSyncedAt === 'number') {
    lastCategoriesSyncAt = stored.categoriesSyncedAt;
  }

  if (
    stored.appUrl &&
    stored.appUrl !== FALLBACK_DEV_URL &&
    stored.appUrl !== FALLBACK_PRE_URL
  ) {
    appUrl = stored.appUrl;
  } else if (
    stored.firebaseAuth?.appUrl &&
    stored.firebaseAuth.appUrl !== FALLBACK_DEV_URL &&
    stored.firebaseAuth.appUrl !== FALLBACK_PRE_URL
  ) {
    appUrl = stored.firebaseAuth.appUrl;
  } else {
    appUrl = DEFAULT_APP_URL;
  }

  if (stored.theme === 'dark') {
    document.body.classList.add('dark');
    el('btn-theme').textContent = '☀';
  }

  authState = stored.firebaseAuth || null;
  renderAuth();
  renderCategories();
  renderColors();
  renderPhotos();
  void syncPublicCategories(false);
  if (authState) {
    void syncStoreMetadata(false);
  } else {
    void requestSyncFromOpenTabs();
  }

  el('btn-theme').addEventListener('click', async () => {
    const dark = document.body.classList.toggle('dark');
    el('btn-theme').textContent = dark ? '☀' : '☾';
    await chrome.storage.local.set({ theme: dark ? 'dark' : 'light' });
  });

  el('btn-connect').addEventListener('click', async () => {
    const btn = el('btn-connect');
    btn.disabled = true;
    btn.textContent = 'Conectando...';
    try {
      await requestSyncFromOpenTabs();
      await new Promise((r) => setTimeout(r, 700));
      if (authState && authState.email) {
        return;
      }
      const targetUrl = await resolveWorkingAppUrl();
      appUrl = targetUrl;
      await chrome.storage.local.set({ appUrl });
      chrome.tabs.create({ url: `${targetUrl}/?ext-auth=1` });
    } finally {
      btn.disabled = false;
      btn.textContent = 'Conectar com Google';
    }
  });
  el('btn-refresh-data').addEventListener('click', () => {
    void syncStoreMetadata(true);
  });
  el('btn-disconnect').addEventListener('click', async () => {
    authState = null;
    await chrome.storage.local.remove('firebaseAuth');
    renderAuth();
  });

  el('btn-capture').addEventListener('click', () => void handleCaptureTab());
  el('btn-clear-colors').addEventListener('click', () => {
    selectedColors = [];
    renderColors();
  });

  el('btn-apply-price').addEventListener('click', () => {
    const calc = calculatePricing(
      parseDurationToHours(el('field-hours').value),
      parseNum(el('field-grams').value),
      el('field-material').value === 'PETG' ? 'PETG' : 'PLA',
    );
    el('field-price').value = calc.suggestedPrice.toFixed(2);
    updateLiveCalc();
  });

  el('btn-apply-old').addEventListener('click', () => {
    const calc = calculatePricing(
      parseDurationToHours(el('field-hours').value),
      parseNum(el('field-grams').value),
      el('field-material').value === 'PETG' ? 'PETG' : 'PLA',
    );
    if (!el('field-price').value) {
      el('field-price').value = calc.suggestedPrice.toFixed(2);
    }
    el('field-old-price').value = calc.suggestedOldPrice.toFixed(2);
    updateLiveCalc();
  });

  el('field-hours').addEventListener('input', handleDurationInput);
  el('field-hours').addEventListener('blur', handleDurationBlur);

  ['field-grams', 'field-material', 'field-price'].forEach((id) => {
    el(id).addEventListener('input', updateLiveCalc);
    el(id).addEventListener('change', updateLiveCalc);
  });

  el('input-files').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      if (photos.length >= 10) break;
      const dataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(file);
      });
      if (dataUrl) await addImagesFromUrls([dataUrl]);
    }
    e.target.value = '';
  });

  window.addEventListener('paste', async (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    for (const item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (!file) continue;
        e.preventDefault();
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(file);
        });
        if (dataUrl) await addImagesFromUrls([dataUrl]);
      }
    }
  });

  el('product-form').addEventListener('submit', (e) => void handlePublish(e));

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'CRIAR_EXT_AUTH_UPDATED' && msg.payload) {
      authState = msg.payload;
      if (typeof msg.payload.appUrl === 'string' && /^https?:\/\//i.test(msg.payload.appUrl)) {
        appUrl = msg.payload.appUrl;
      }
      renderAuth();
      void syncStoreMetadata();
    }
  });
}

void init();
