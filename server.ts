import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dbHandler from './api/db';
import { getActiveDbBackend, isD1Configured } from './lib/cloudflareDb';
import {
  isR2Configured,
  uploadDataUrlToR2,
  verifyFirebaseAdminBearer,
} from './lib/r2';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const localEnvPath = path.resolve(__dirname, '.env');
if (fs.existsSync(localEnvPath)) {
  dotenv.config({ path: localEnvPath, override: true });
}

const ALLOWED_PAGE_HOSTS = ['makerworld.com', 'www.makerworld.com', 'makerworld.com.cn', 'www.makerworld.com.cn'];
const ALLOWED_IMAGE_HOST_SUFFIXES = ['makerworld.com', 'makerworld.com.cn', 'bblmw.com'];

function isAllowedPageUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_PAGE_HOSTS.includes(host) || host.endsWith('.makerworld.com')) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function isAllowedImageUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    const ok = ALLOWED_IMAGE_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`),
    );
    return ok ? parsed : null;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripHtml(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '));
}

function titleFromSlug(urlObj: URL): string {
  const parts = urlObj.pathname.split('/').filter(Boolean);
  const last = parts[parts.length - 1] || '';
  const cleaned = last.replace(/^\d+-/, '').replace(/[-_]+/g, ' ').trim();
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function extractMetaTag(html: string, key: string): string {
  const patterns = [
    new RegExp(`<meta[^>]+property=["']${key}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${key}["']`, 'i'),
    new RegExp(`<meta[^>]+name=["']${key}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+name=["']${key}["']`, 'i'),
  ];
  for (const re of patterns) {
    const match = html.match(re);
    if (match?.[1]) {
      return decodeHtmlEntities(match[1]);
    }
  }
  return '';
}

interface ExtractedMakerWorld {
  name: string;
  description: string;
  hours: number | null;
  grams: number | null;
  material: 'PLA' | 'PETG' | null;
  images: string[];
  partial: boolean;
  notice: string;
}

function parseNextData(html: string): Partial<ExtractedMakerWorld> {
  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
  if (!match?.[1]) return {};
  try {
    const nextData = JSON.parse(match[1]) as Record<string, unknown>;
    const props = nextData.props as Record<string, unknown> | undefined;
    const pageProps = props?.pageProps as Record<string, unknown> | undefined;
    const design = (pageProps?.design || pageProps?.model || pageProps) as Record<string, unknown> | undefined;
    if (!design || typeof design !== 'object') return {};

    const name = typeof design.title === 'string' ? design.title.trim() : '';
    const summaryRaw =
      typeof design.summary === 'string'
        ? design.summary
        : typeof design.designDescription === 'string'
          ? design.designDescription
          : '';
    const description = summaryRaw ? stripHtml(summaryRaw).slice(0, 800) : '';

    const images: string[] = [];
    if (typeof design.cover === 'string' && design.cover.startsWith('http')) {
      images.push(design.cover);
    }

    const designExt = design.designExtension as Record<string, unknown> | undefined;
    const pictures = (designExt?.design_pictures || design.pictures) as Array<Record<string, unknown>> | undefined;
    if (Array.isArray(pictures)) {
      for (const pic of pictures) {
        const url = typeof pic?.url === 'string' ? pic.url : '';
        if (url.startsWith('http') && !images.includes(url)) {
          images.push(url);
        }
      }
    }

    let hours: number | null = null;
    let grams: number | null = null;
    let material: 'PLA' | 'PETG' | null = null;

    const instances = (design.instances || pageProps?.instances) as Array<Record<string, unknown>> | undefined;
    if (Array.isArray(instances) && instances.length > 0) {
      const first = instances[0];
      const ext = first?.extention as Record<string, unknown> | undefined;
      const modelInfo = (ext?.modelInfo || first) as Record<string, unknown> | undefined;
      const prediction = Number(first?.prediction || modelInfo?.prediction || 0);
      if (Number.isFinite(prediction) && prediction > 0) {
        // MakerWorld prediction is usually in seconds
        hours = Math.round((prediction / 3600) * 10) / 10;
      }
      const weight = Number(first?.weight || modelInfo?.weight || 0);
      if (Number.isFinite(weight) && weight > 0) {
        grams = Math.round(weight);
      }
      const plates = (modelInfo?.plates || []) as Array<Record<string, unknown>>;
      if (Array.isArray(plates) && plates.length > 0) {
        let totalSec = 0;
        let totalWeight = 0;
        for (const plate of plates) {
          totalSec += Number(plate?.prediction || 0);
          totalWeight += Number(plate?.weight || 0);
          const fils = plate?.filaments as Array<Record<string, unknown>> | undefined;
          if (!material && Array.isArray(fils)) {
            for (const f of fils) {
              const fType = String(f?.type || '').toUpperCase();
              if (fType.includes('PETG')) material = 'PETG';
              else if (fType.includes('PLA')) material = 'PLA';
            }
          }
        }
        if (hours === null && totalSec > 0) {
          hours = Math.round((totalSec / 3600) * 10) / 10;
        }
        if (grams === null && totalWeight > 0) {
          grams = Math.round(totalWeight);
        }
      }
    }

    return { name, description, hours, grams, material, images: images.slice(0, 4) };
  } catch {
    return {};
  }
}

async function fetchImageAsDataUrl(imageUrl: string): Promise<string | null> {
  const valid = isAllowedImageUrl(imageUrl);
  if (!valid) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(valid.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'image/*',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) return null;
    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength > 4 * 1024 * 1024) return null;
    const b64 = Buffer.from(arrayBuffer).toString('base64');
    return `data:${contentType};base64,${b64}`;
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));
  app.use('/downloads', express.static(path.resolve(__dirname, 'public/downloads')));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      r2Configured: isR2Configured(),
      d1Configured: isD1Configured(),
      dbBackend: getActiveDbBackend(),
    });
  });

  app.all('/api/db', async (req, res) => {
    await dbHandler(req, res);
  });

  app.options('/api/r2-upload', (req, res) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.status(204).end();
  });

  app.post('/api/r2-upload', async (req, res) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }

    if (!isR2Configured()) {
      res.status(501).json({
        configured: false,
        error: 'Cloudflare R2 ainda não configurado nas variáveis de ambiente.',
      });
      return;
    }

    const admin = await verifyFirebaseAdminBearer(req.headers.authorization);
    if (!admin) {
      res.status(401).json({ error: 'Autenticação de administrador necessária.' });
      return;
    }

    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    if (!dataUrl) {
      res.status(400).json({ error: 'Imagem não enviada.' });
      return;
    }

    try {
      const uploaded = await uploadDataUrlToR2(dataUrl);
      res.json({ ok: true, ...uploaded });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao enviar imagem para o R2.',
      });
    }
  });

  app.post('/api/makerworld/extract', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const parsedUrl = isAllowedPageUrl(rawUrl);
    if (!parsedUrl) {
      res.status(400).json({
        error: 'Informe um link válido do MakerWorld (https://makerworld.com/...).',
      });
      return;
    }

    const slugTitle = titleFromSlug(parsedUrl);

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const response = await fetch(parsedUrl.toString(), {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
        },
      });
      clearTimeout(timer);

      if (!response.ok) {
        res.json({
          name: slugTitle,
          description: '',
          hours: null,
          grams: null,
          material: null,
          images: [],
          partial: true,
          notice: slugTitle
            ? 'O MakerWorld bloqueou a leitura automática completa; preenchemos o nome pelo link. Complete os demais dados manualmente.'
            : 'O MakerWorld bloqueou o acesso automático desta página. Preencha os campos manualmente.',
        });
        return;
      }

      const html = await response.text();
      const nextParsed = parseNextData(html);

      const ogTitle = extractMetaTag(html, 'og:title')
        .replace(/\s*\|\s*MakerWorld.*$/i, '')
        .replace(/\s*-\s*MakerWorld.*$/i, '')
        .trim();
      const ogDesc = extractMetaTag(html, 'og:description');
      const ogImage = extractMetaTag(html, 'og:image');

      const name = nextParsed.name || ogTitle || slugTitle;
      const description = nextParsed.description || ogDesc || '';
      const rawImageUrls = [...(nextParsed.images || [])];
      if (ogImage && ogImage.startsWith('http') && !rawImageUrls.includes(ogImage)) {
        rawImageUrls.unshift(ogImage);
      }

      const fetchedImages = await Promise.all(
        rawImageUrls.slice(0, 4).map((imgUrl) => fetchImageAsDataUrl(imgUrl)),
      );
      const images = fetchedImages.filter((v): v is string => Boolean(v));

      const hasRichData = Boolean(
        name || description || images.length > 0 || nextParsed.hours || nextParsed.grams,
      );

      res.json({
        name,
        description: description.slice(0, 1000),
        hours: nextParsed.hours ?? null,
        grams: nextParsed.grams ?? null,
        material: nextParsed.material ?? null,
        images,
        partial: !hasRichData,
        notice: hasRichData
          ? `Informações encontradas (${images.length} ${images.length === 1 ? 'foto' : 'fotos'}). Confira os campos e ajuste se precisar.`
          : 'Poucos dados encontrados no link. Complete os campos manualmente.',
      });
    } catch {
      res.json({
        name: slugTitle,
        description: '',
        hours: null,
        grams: null,
        material: null,
        images: [],
        partial: true,
        notice: slugTitle
          ? 'Não foi possível conectar ao MakerWorld agora; preenchemos o nome pelo link.'
          : 'Não foi possível buscar dados deste link agora. Preencha os campos manualmente.',
      });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const useProdDist = process.env.NODE_ENV === 'production' && fs.existsSync(distIndex);

  if (!useProdDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.method !== 'GET' || req.originalUrl.startsWith('/api')) {
        return next();
      }
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(templatePath, 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        next(e);
      }
    });
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
