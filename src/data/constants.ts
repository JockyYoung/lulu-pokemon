import type { BallType, BerryType, HabitatId, Rarity } from '../types/pokemon';

export interface TypeStyle {
  label: string;
  bg: string;
  text: string;
  border: string;
}

export const TYPE_STYLES: Record<string, TypeStyle> = {
  normal: { label: '一般', bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' },
  fire: { label: '火', bg: '#FFEDD5', text: '#C2410C', border: '#FDBA74' },
  water: { label: '水', bg: '#E0F2FE', text: '#0369A1', border: '#7DD3FC' },
  grass: { label: '草', bg: '#DCFCE7', text: '#15803D', border: '#86EFAC' },
  electric: { label: '电', bg: '#FEF9C3', text: '#A16207', border: '#FDE047' },
  ice: { label: '冰', bg: '#CFFAFE', text: '#0E7490', border: '#67E8F9' },
  fighting: { label: '格斗', bg: '#FEE2E2', text: '#B91C1C', border: '#FCA5A5' },
  poison: { label: '毒', bg: '#F3E8FF', text: '#7E22CE', border: '#D8B4FE' },
  ground: { label: '地面', bg: '#FEF3C7', text: '#92400E', border: '#FCD34D' },
  flying: { label: '飞行', bg: '#E0E7FF', text: '#4338CA', border: '#A5B4FC' },
  psychic: { label: '超能力', bg: '#FCE7F3', text: '#BE185D', border: '#F9A8D4' },
  bug: { label: '虫', bg: '#ECFCCB', text: '#4D7C0F', border: '#BEF264' },
  rock: { label: '岩石', bg: '#F5F5F4', text: '#57534E', border: '#D6D3D1' },
  ghost: { label: '幽灵', bg: '#EDE9FE', text: '#6D28D9', border: '#C4B5FD' },
  dragon: { label: '龙', bg: '#DBEAFE', text: '#1D4ED8', border: '#93C5FD' },
  dark: { label: '恶', bg: '#E2E8F0', text: '#334155', border: '#94A3B8' },
  steel: { label: '钢', bg: '#E2E8F0', text: '#475569', border: '#CBD5E1' },
  fairy: { label: '妖精', bg: '#FFE4E6', text: '#BE123C', border: '#FDA4AF' },
};

export interface HabitatConfig {
  id: HabitatId;
  name: string;
  subtitle: string;
  pokestopName: string;
  emoji: string;
  skyTop: string;
  skyBottom: string;
  groundTop: string;
  groundBottom: string;
  accent: string;
  isNight?: boolean;
}

export const HABITATS: HabitatConfig[] = [
  {
    id: 'meadow',
    name: '阳光草原',
    subtitle: '微风拂过草地，适合与御三家和萌宠相遇',
    pokestopName: '真新镇风车补给站',
    emoji: '🌼',
    skyTop: '#7DD3FC',
    skyBottom: '#E0F2FE',
    groundTop: '#86EFAC',
    groundBottom: '#4ADE80',
    accent: '#16A34A',
  },
  {
    id: 'beach',
    name: '湛蓝海滨',
    subtitle: '浪花拍打金色沙滩，水系宝可梦在嬉戏',
    pokestopName: '华蓝灯塔补给站',
    emoji: '🏖️',
    skyTop: '#38BDF8',
    skyBottom: '#BAE6FD',
    groundTop: '#FDE68A',
    groundBottom: '#F59E0B',
    accent: '#0284C7',
  },
  {
    id: 'forest',
    name: '幽静森林',
    subtitle: '林间光斑闪烁，常有虫系与草系悄悄出没',
    pokestopName: '常磐古树补给站',
    emoji: '🌿',
    skyTop: '#6EE7B7',
    skyBottom: '#D1FAE5',
    groundTop: '#4ADE80',
    groundBottom: '#15803D',
    accent: '#059669',
  },
  {
    id: 'mountain',
    name: '岩石峡谷',
    subtitle: '阳光炙热、岩壁高耸，火系与岩石系的乐园',
    pokestopName: '月见山营地补给站',
    emoji: '⛰️',
    skyTop: '#FDBA74',
    skyBottom: '#FEF3C7',
    groundTop: '#D6D3D1',
    groundBottom: '#A8A29E',
    accent: '#EA580C',
  },
  {
    id: 'starlight',
    name: '星夜遗迹',
    subtitle: '繁星点亮神秘古城，传说宝可梦偶尔降临',
    pokestopName: '星愿祭坛补给站',
    emoji: '✨',
    skyTop: '#1E1B4B',
    skyBottom: '#4338CA',
    groundTop: '#6366F1',
    groundBottom: '#312E81',
    accent: '#A855F7',
    isNight: true,
  },
];

export const HABITAT_MAP: Record<HabitatId, HabitatConfig> = HABITATS.reduce(
  (acc, h) => {
    acc[h.id] = h;
    return acc;
  },
  {} as Record<HabitatId, HabitatConfig>
);

export interface BallConfig {
  id: BallType;
  name: string;
  desc: string;
  multiplier: number;
  topColor: string;
  stripeColor: string;
  accentColor: string;
}

export const BALL_CONFIGS: Record<BallType, BallConfig> = {
  pokeball: {
    id: 'pokeball',
    name: '精灵球',
    desc: '经典红白球，轻松抓捕日常宝可梦',
    multiplier: 1.0,
    topColor: '#EF4444',
    stripeColor: '#1E293B',
    accentColor: '#EF4444',
  },
  greatball: {
    id: 'greatball',
    name: '超级球',
    desc: '1.5倍捕获率，抓稀有宝可梦更稳',
    multiplier: 1.5,
    topColor: '#2563EB',
    stripeColor: '#EF4444',
    accentColor: '#2563EB',
  },
  ultraball: {
    id: 'ultraball',
    name: '高级球',
    desc: '2.0倍高捕获率，强力收服利器',
    multiplier: 2.0,
    topColor: '#1E293B',
    stripeColor: '#FACC15',
    accentColor: '#CA8A04',
  },
  masterball: {
    id: 'masterball',
    name: '大师球',
    desc: '100% 必中收服！请留给最爱的闪光或神兽',
    multiplier: 999,
    topColor: '#7C3AED',
    stripeColor: '#EC4899',
    accentColor: '#7C3AED',
  },
};

export const BALL_ORDER: BallType[] = ['pokeball', 'greatball', 'ultraball', 'masterball'];

export interface BerryConfig {
  id: BerryType;
  name: string;
  shortEffect: string;
  desc: string;
  color: string;
  bgColor: string;
  emoji: string;
}

export const BERRY_CONFIGS: Record<BerryType, BerryConfig> = {
  razz: {
    id: 'razz',
    name: '蔓莓果',
    shortEffect: '捕获率 +50%',
    desc: '香甜可口，让宝可梦更容易被收服',
    color: '#E11D48',
    bgColor: '#FFE4E6',
    emoji: '🍓',
  },
  nanab: {
    id: 'nanab',
    name: '蕉香果',
    shortEffect: '安抚冷静',
    desc: '让调皮跳动的宝可梦乖乖站稳不动',
    color: '#D97706',
    bgColor: '#FEF3C7',
    emoji: '🍌',
  },
  pinap: {
    id: 'pinap',
    name: '凰梨果',
    shortEffect: '双倍糖果',
    desc: '成功收服后获得的进化糖果翻倍',
    color: '#CA8A04',
    bgColor: '#FEF9C3',
    emoji: '🍍',
  },
};

export const BERRY_ORDER: BerryType[] = ['razz', 'nanab', 'pinap'];

export const RARITY_LABELS: Record<Rarity, { label: string; color: string; bg: string }> = {
  common: { label: '常见', color: '#475569', bg: '#F1F5F9' },
  uncommon: { label: '少见', color: '#059669', bg: '#D1FAE5' },
  rare: { label: '稀有', color: '#0284C7', bg: '#E0F2FE' },
  epic: { label: '珍稀', color: '#7C3AED', bg: '#EDE9FE' },
  legendary: { label: '传说', color: '#D97706', bg: '#FEF3C7' },
};

export const POKESTOP_COOLDOWN_MS = 45 * 1000;
export const RADAR_REFRESH_COOLDOWN_MS = 15 * 1000;
export const SHINY_BASE_RATE = 0.035;
