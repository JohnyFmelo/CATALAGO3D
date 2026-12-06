export interface ProductColorOption {
  name: string;
  hex: string;
  border?: boolean;
}

export const PRODUCT_COLOR_OPTIONS: ProductColorOption[] = [
  { name: 'Preto', hex: '#18181b' },
  { name: 'Branco', hex: '#ffffff', border: true },
  { name: 'Cinza', hex: '#71717a' },
  { name: 'Prata', hex: '#cbd5e1', border: true },
  { name: 'Vermelho', hex: '#dc2626' },
  { name: 'Azul', hex: '#2563eb' },
  { name: 'Azul Claro', hex: '#38bdf8' },
  { name: 'Azul Marinho', hex: '#1e3a8a' },
  { name: 'Verde', hex: '#16a34a' },
  { name: 'Verde Claro', hex: '#4ade80' },
  { name: 'Amarelo', hex: '#facc15', border: true },
  { name: 'Laranja', hex: '#f97316' },
  { name: 'Roxo', hex: '#9333ea' },
  { name: 'Rosa', hex: '#ec4899' },
  { name: 'Marrom', hex: '#78350f' },
  { name: 'Bege', hex: '#e7d3b0', border: true },
  { name: 'Dourado', hex: '#d4af37' },
  { name: 'Cobre', hex: '#b87333' },
];

export function getProductColorVisual(name: string): {
  hex: string;
  border: boolean;
} {
  const normalized = name.trim().toLowerCase();
  const match = PRODUCT_COLOR_OPTIONS.find(
    (c) => c.name.toLowerCase() === normalized,
  );
  if (match) {
    return { hex: match.hex, border: Boolean(match.border) };
  }
  return { hex: '#a1a1aa', border: true };
}

export function normalizeProductColors(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 40);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= 20) break;
  }

  return result;
}
