import {
  BatteryCharging,
  Bike,
  Bookmark,
  Box,
  Cable,
  Camera,
  Car,
  Coffee,
  Cog,
  Cpu,
  Flower2,
  Gamepad2,
  Gift,
  Hammer,
  Headphones,
  Heart,
  Home,
  Joystick,
  KeyRound,
  Keyboard,
  Lamp,
  Layers,
  LucideIcon,
  Monitor,
  Mouse,
  Music,
  Navigation,
  Package,
  Paperclip,
  Plane,
  Satellite,
  Shapes,
  Sparkles,
  Star,
  Tag,
  TreePine,
  Trophy,
  Wifi,
  Wrench,
} from 'lucide-react';

export interface CategoryIconOption {
  id: string;
  label: string;
  keywords: string;
  component: LucideIcon;
}

export const CATEGORY_ICON_OPTIONS: CategoryIconOption[] = [
  { id: 'TreePine', label: 'Natal / Árvore', keywords: 'natal arvore pinheiro festa', component: TreePine },
  { id: 'Gift', label: 'Presente', keywords: 'presente natal brinde caixa', component: Gift },
  { id: 'Gamepad2', label: 'Controle / Games', keywords: 'playstation ps5 controle jogo game console', component: Gamepad2 },
  { id: 'Joystick', label: 'Joystick', keywords: 'arcade controle fliperama jogo', component: Joystick },
  { id: 'Headphones', label: 'Headset / Áudio', keywords: 'fone ouvido headset audio suporte', component: Headphones },
  { id: 'Monitor', label: 'Monitor / Setup', keywords: 'tela pc computador monitor suporte', component: Monitor },
  { id: 'Keyboard', label: 'Teclado', keywords: 'teclado pc setup gamer', component: Keyboard },
  { id: 'Mouse', label: 'Mouse', keywords: 'mouse pc setup gamer', component: Mouse },
  { id: 'Satellite', label: 'Antena / Starlink', keywords: 'starlink antena satelite internet', component: Satellite },
  { id: 'Wifi', label: 'Wi-Fi / Roteador', keywords: 'wifi rede internet roteador sinal', component: Wifi },
  { id: 'Plane', label: 'Drone / Avião', keywords: 'dji fimi drone aviao voo helice', component: Plane },
  { id: 'Navigation', label: 'Navegação / GPS', keywords: 'fimi drone gps seta voo', component: Navigation },
  { id: 'Camera', label: 'Câmera / Foto', keywords: 'camera foto lente gopro drone', component: Camera },
  { id: 'Cpu', label: 'Eletrônica', keywords: 'chip placa eletronica hardware arduino', component: Cpu },
  { id: 'Cable', label: 'Cabos / Organizador', keywords: 'cabo fio organizador usb', component: Cable },
  { id: 'BatteryCharging', label: 'Bateria / Carga', keywords: 'bateria carregador energia pilha', component: BatteryCharging },
  { id: 'Box', label: 'Caixa / Peça', keywords: 'caixa organizador peca geral', component: Box },
  { id: 'Package', label: 'Embalagem / Kit', keywords: 'pacote kit entrega caixa', component: Package },
  { id: 'Layers', label: 'Impressão 3D', keywords: 'camadas 3d filamento modelo', component: Layers },
  { id: 'Shapes', label: 'Objetos / Formas', keywords: 'formas decoracao diversos acessorios', component: Shapes },
  { id: 'Wrench', label: 'Ferramenta', keywords: 'chave ferramenta suporte oficina', component: Wrench },
  { id: 'Hammer', label: 'Manutenção', keywords: 'martelo oficina ferramenta', component: Hammer },
  { id: 'Cog', label: 'Engrenagem / Mecânica', keywords: 'engrenagem peca mecanica motor', component: Cog },
  { id: 'Paperclip', label: 'Clipe / Fixador', keywords: 'clipe gancho suporte fixacao', component: Paperclip },
  { id: 'Home', label: 'Casa / Decoração', keywords: 'casa lar decoracao ambiente', component: Home },
  { id: 'Lamp', label: 'Luminária / Luz', keywords: 'luz luminaria abajur led', component: Lamp },
  { id: 'Flower2', label: 'Vaso / Planta', keywords: 'vaso planta suculenta flor decoracao', component: Flower2 },
  { id: 'Coffee', label: 'Cozinha / Café', keywords: 'cafe caneca copo cozinha suporte', component: Coffee },
  { id: 'KeyRound', label: 'Chaveiro', keywords: 'chaveiro chave porta tag', component: KeyRound },
  { id: 'Car', label: 'Automotivo', keywords: 'carro auto veiculo painel suporte', component: Car },
  { id: 'Bike', label: 'Bicicleta / Esporte', keywords: 'bike bicicleta ciclismo esporte', component: Bike },
  { id: 'Trophy', label: 'Troféu / Prêmio', keywords: 'trofeu premio evento esporte', component: Trophy },
  { id: 'Music', label: 'Música', keywords: 'musica som instrumento', component: Music },
  { id: 'Star', label: 'Estrela', keywords: 'estrela favorito top', component: Star },
  { id: 'Heart', label: 'Coração / Personalizado', keywords: 'coracao amor presente', component: Heart },
  { id: 'Sparkles', label: 'Especial / Criativo', keywords: 'brilho especial criativo', component: Sparkles },
  { id: 'Tag', label: 'Etiqueta / Categoria', keywords: 'tag etiqueta categoria', component: Tag },
  { id: 'Bookmark', label: 'Marcador / Coleção', keywords: 'marcador livro colecao', component: Bookmark },
];

const ICON_MAP: Record<string, LucideIcon> = Object.fromEntries(
  CATEGORY_ICON_OPTIONS.map((opt) => [opt.id, opt.component]),
);

export function getCategoryIconComponent(iconId?: string): LucideIcon | null {
  if (!iconId) return null;
  return ICON_MAP[iconId] || null;
}

export function CategoryIcon({
  name,
  className = 'w-4 h-4 shrink-0',
}: {
  name?: string;
  className?: string;
}) {
  const Icon = getCategoryIconComponent(name);
  if (!Icon) return null;
  return <Icon className={className} />;
}
