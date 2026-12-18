/**
 * 精密矢量图标引擎 (Anti-AI-Slop Vector Icon System v2)
 * - 内置 32 个高精 1.5px 线性核心图标（100% 离线、零外部依赖、像素一致）
 * - 按需动态接入 ppt-master 外部 12,027 个高质量 SVG 图标（5 大子库：
 *   tabler-outline / tabler-filled / simple-icons / phosphor-duotone / chunk-filled）
 * - 无外部库时优雅降级回内置图标集，绝不抛出异常
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXTERNAL_ICON_LIBS = [
  'tabler-outline',
  'tabler-filled',
  'simple-icons',
  'phosphor-duotone',
  'chunk-filled',
] as const;

/**
 * 仓库自带的开源图标库（随仓库分发，不依赖 ppt-master）。
 * 目前为 Lucide（ISC 协议，2490 个线条统一的 24px 图标），用法：`icon: "lucide/battery-charging"`。
 * 可用 LUCIDE_ICONS_DIR 指向别处的 lucide svg 目录覆盖。
 */
export const BUNDLED_ICON_LIBS = ['lucide'] as const;
export type BundledIconLib = (typeof BUNDLED_ICON_LIBS)[number];

export type ExternalIconLib = (typeof EXTERNAL_ICON_LIBS)[number];
export type IconPaintMode = 'stroke' | 'fill' | 'both';

export interface ParsedSvgViewBox {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

export interface ParsedSvgElement {
  tag: 'path' | 'rect' | 'circle' | 'ellipse' | 'line' | 'polyline' | 'polygon';
  attrs: Record<string, string>;
  mode: IconPaintMode;
  fillOpacity: number;
  strokeOpacity: number;
  strokeWidthScale: number;
}

export interface ResolvedIconAsset {
  key: string;
  source: 'builtin' | ExternalIconLib | BundledIconLib;
  viewBox: ParsedSvgViewBox;
  defaultMode: IconPaintMode;
  elements: ParsedSvgElement[];
  rawInnerHtml?: string;
}

export const ICON_PATHS: Record<string, string> = {
  cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
  sparkles:
    '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/>',
  layers:
    '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  globe:
    '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  compass:
    '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
  chart: '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
  'trending-up': '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>',
  feather:
    '<path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"/><line x1="16" y1="8" x2="2" y2="22"/><line x1="17.5" y1="15" x2="9" y2="15"/>',
  award:
    '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
  'arrow-up-right': '<line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  database:
    '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
  network:
    '<rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/>',
  atom: '<circle cx="12" cy="12" r="1"/><path d="M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9-4.54-4.52-9.87-6.54-11.9-4.5-2.04 2.03-.02 7.36 4.5 11.9 4.54 4.52 9.87 6.54 11.9 4.5Z"/><path d="M15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9-2.03-2.04-7.36-.02-11.9 4.5-4.52 4.54-6.54 9.87-4.5 11.9 2.03 2.04 7.36.02 11.9-4.5Z"/>',
  microscope:
    '<path d="M6 18h8"/><path d="M3 22h18"/><path d="M14 22a7 7 0 1 0 0-14h-1"/><path d="M9 14h2"/><path d="M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z"/><path d="M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3"/>',
  scale:
    '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  sliders:
    '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="2" y1="14" x2="6" y2="14"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="18" y1="16" x2="22" y2="16"/>',
  workflow:
    '<rect width="8" height="8" x="3" y="3" rx="2"/><path d="M7 11v4a2 2 0 0 0 2 2h4"/><rect width="8" height="8" x="13" y="13" rx="2"/>',
  seal: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 9h6v6H9z"/><path d="M12 4v16M4 12h16"/>',
  aperture:
    '<circle cx="12" cy="12" r="10"/><line x1="14.31" y1="8" x2="20.05" y2="17.94"/><line x1="9.69" y1="8" x2="21.17" y2="8"/><line x1="7.38" y1="12" x2="13.12" y2="2.06"/><line x1="9.69" y1="16" x2="3.95" y2="6.06"/><line x1="14.31" y1="16" x2="2.83" y2="16"/><line x1="16.62" y1="12" x2="10.88" y2="21.94"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  users:
    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  rocket:
    '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
  lightbulb:
    '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
};

export const ICON_ALIASES: Record<string, string> = {
  // 原有内嵌核心语义别名（100% 保持不变以保证 showcase 像素一致）
  ai: 'sparkles',
  brain: 'atom',
  chip: 'cpu',
  silicon: 'cpu',
  hardware: 'cpu',
  security: 'shield',
  safe: 'shield',
  speed: 'zap',
  fast: 'zap',
  lightning: 'zap',
  growth: 'trending-up',
  metrics: 'chart',
  analytics: 'chart',
  data: 'database',
  cloud: 'network',
  architecture: 'layers',
  stack: 'layers',
  design: 'aperture',
  art: 'feather',
  zen: 'seal',
  oriental: 'seal',
  science: 'atom',
  research: 'microscope',
  launch: 'rocket',
  idea: 'lightbulb',
  vision: 'eye',
  global: 'globe',
  world: 'globe',
  team: 'users',
  strategy: 'compass',
  goal: 'target',

  // 扩充内嵌别名（离线无外部库亦可精准映射）
  gpu: 'cpu',
  compute: 'cpu',
  processor: 'cpu',
  neural: 'atom',
  quantum: 'atom',
  benchmark: 'chart',
  performance: 'trending-up',
  safety: 'shield',
  automation: 'workflow',
  pipeline: 'workflow',
  verified: 'check',
  deploy: 'rocket',
  insight: 'lightbulb',
  latency: 'clock',
  privacy: 'lock',

  // 扩充外部 12,027 图标库高频领域别名（有外部库时直接命中，缺失时自动安全降级为 sparkles）
  battery: 'tabler-outline/battery',
  charging: 'tabler-outline/battery-charging',
  ev: 'tabler-outline/battery-automotive',
  car: 'tabler-outline/car',
  vehicle: 'tabler-outline/car',
  automotive: 'tabler-outline/car',
  motor: 'tabler-outline/circuit-motor',
  engine: 'tabler-outline/engine',
  powertrain: 'tabler-outline/engine',
  thermal: 'tabler-outline/temperature',
  temperature: 'tabler-outline/temperature',
  server: 'tabler-outline/server',
  'cloud-computing': 'tabler-outline/cloud-computing',
  flame: 'tabler-outline/flame',
  fire: 'tabler-outline/flame',
  gauge: 'tabler-outline/gauge',
  speedometer: 'tabler-outline/gauge',
  'shield-check': 'tabler-outline/shield-check',
  'git-branch': 'tabler-outline/git-branch',
  gear: 'tabler-outline/settings',
  settings: 'tabler-outline/settings',
  factory: 'tabler-outline/building-factory-2',
  robot: 'tabler-outline/robot',
  radar: 'tabler-outline/radar-2',
  dashboard: 'tabler-outline/dashboard',
  bolt: 'tabler-outline/bolt',
  home: 'tabler-outline/home',
  memory: 'phosphor-duotone/memory',
  storage: 'phosphor-duotone/hard-drive',
  github: 'simple-icons/github',
  tesla: 'simple-icons/tesla',
  nvidia: 'simple-icons/nvidia',
};

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, '../..');

const SAFE_ICON_SLUG_RE = /^[a-z0-9][a-z0-9_-]*$/;
const EXTERNAL_LIB_SET = new Set<string>(EXTERNAL_ICON_LIBS);
const BUNDLED_LIB_SET = new Set<string>(BUNDLED_ICON_LIBS);
const ALLOWED_HTML_SVG_TAGS = new Set<ParsedSvgElement['tag']>([
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
]);

const ALLOWED_HTML_ATTRS = new Set([
  'd',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'width',
  'height',
  'points',
  'fill',
  'stroke',
  'opacity',
  'fill-opacity',
  'stroke-opacity',
  'fill-rule',
  'clip-rule',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-width',
]);

const iconsRootCache = new Map<string, string | null>();
const externalSvgCache = new Map<string, ResolvedIconAsset | null>();
const builtinAssetCache = new Map<string, ResolvedIconAsset>();

function isValidExternalIconsDir(dirPath: string): boolean {
  try {
    if (!dirPath || !fs.existsSync(dirPath)) return false;
    if (!fs.statSync(dirPath).isDirectory()) return false;
    return EXTERNAL_ICON_LIBS.some((lib) => {
      const sub = path.join(dirPath, lib);
      return fs.existsSync(sub) && fs.statSync(sub).isDirectory();
    });
  } catch {
    return false;
  }
}

/**
 * 探测外部 ppt-master 图标库根目录；若未安装或显式指向无效路径，返回 null（不抛异常）
 */
export function resolveExternalIconsRoot(): string | null {
  const envIconsDir = (process.env.PPT_MASTER_ICONS_DIR || '').trim();
  const envMasterDir = (process.env.PPT_MASTER_DIR || '').trim();
  const cacheKey = `${envIconsDir}\0${envMasterDir}`;

  if (iconsRootCache.has(cacheKey)) {
    return iconsRootCache.get(cacheKey) ?? null;
  }

  let resolved: string | null = null;

  // 若用户通过环境变量显式指定了目录，严格仅按环境变量探测（不越界回退到盘符默认路径，便于独立部署与降级测试）
  if (envIconsDir || envMasterDir) {
    if (envIconsDir && isValidExternalIconsDir(envIconsDir)) {
      resolved = path.resolve(envIconsDir);
    } else if (envMasterDir) {
      const fromMaster = path.resolve(envMasterDir, 'skills', 'ppt-master', 'templates', 'icons');
      if (isValidExternalIconsDir(fromMaster)) {
        resolved = fromMaster;
      }
    }
  } else {
    const defaultCandidates = [
      path.resolve(REPO_ROOT, '../ppt-master/skills/ppt-master/templates/icons'),
    ];
    for (const candidate of defaultCandidates) {
      if (isValidExternalIconsDir(candidate)) {
        resolved = candidate;
        break;
      }
    }
  }

  iconsRootCache.set(cacheKey, resolved);
  return resolved;
}

function escapeHtmlAttr(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseSvgAttrs(attrStr: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(attrStr)) !== null) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? '';
  }
  return attrs;
}

function parsePositiveNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseOpacity(raw: string | undefined, fallback = 1): number {
  if (raw === undefined || raw === '') return fallback;
  const trimmed = raw.trim();
  const n = Number.parseFloat(trimmed);
  if (!Number.isFinite(n)) return fallback;
  const val = trimmed.endsWith('%') ? n / 100 : n;
  return Math.max(0, Math.min(1, val));
}

function normalizePaintValue(raw: string | undefined, fallback: string): string {
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  return trimmed.toLowerCase() === 'inherit' ? fallback : trimmed;
}

function isNonePaint(paint: string): boolean {
  const low = paint.trim().toLowerCase();
  return low === 'none' || low === 'transparent';
}

function parseViewBox(rootAttrs: Record<string, string>): ParsedSvgViewBox {
  const vbRaw = rootAttrs.viewbox;
  if (vbRaw) {
    const parts = vbRaw
      .trim()
      .split(/[\s,]+/)
      .map((p) => Number.parseFloat(p));
    if (
      parts.length === 4 &&
      parts.every((n) => Number.isFinite(n)) &&
      parts[2] > 0 &&
      parts[3] > 0
    ) {
      return {
        minX: parts[0],
        minY: parts[1],
        width: parts[2],
        height: parts[3],
      };
    }
  }
  const w = parsePositiveNumber(rootAttrs.width) ?? 24;
  const h = parsePositiveNumber(rootAttrs.height) ?? 24;
  return { minX: 0, minY: 0, width: w, height: h };
}

function parseSvgBodyElements(
  body: string,
  rootFill: string,
  rootStroke: string,
  rootStrokeWidth: number | null
): ParsedSvgElement[] {
  const elements: ParsedSvgElement[] = [];
  const tagRe = /<(path|rect|circle|ellipse|line|polyline|polygon)\b([^>]*?)\/?\s*>/gi;
  let match: RegExpExecArray | null;

  while ((match = tagRe.exec(body)) !== null) {
    const tag = match[1].toLowerCase() as ParsedSvgElement['tag'];
    if (!ALLOWED_HTML_SVG_TAGS.has(tag)) continue;

    const attrs = parseSvgAttrs(match[2]);
    const effFill = normalizePaintValue(attrs.fill, rootFill);
    const effStroke = normalizePaintValue(attrs.stroke, rootStroke);

    // SVG <line> 无封闭填充面积，仅支持描边
    const hasFill = tag !== 'line' && !isNonePaint(effFill);
    const hasStroke = !isNonePaint(effStroke);

    // 过滤透明定界框（如 Tabler 常见 <path stroke="none" d="M0 0h24v24H0z" fill="none"/>）
    if (!hasFill && !hasStroke) continue;

    const elemOpacity = parseOpacity(attrs.opacity, 1);
    if (elemOpacity <= 0) continue;

    const fillOpacity = Math.max(0, Math.min(1, elemOpacity * parseOpacity(attrs['fill-opacity'], 1)));
    const strokeOpacity = Math.max(0, Math.min(1, elemOpacity * parseOpacity(attrs['stroke-opacity'], 1)));

    const activeFill = hasFill && fillOpacity > 0;
    const activeStroke = hasStroke && strokeOpacity > 0;
    if (!activeFill && !activeStroke) continue;

    const mode: IconPaintMode =
      activeFill && activeStroke ? 'both' : activeFill ? 'fill' : 'stroke';

    const childSw = parsePositiveNumber(attrs['stroke-width']);
    const strokeWidthScale =
      childSw && rootStrokeWidth ? childSw / rootStrokeWidth : 1;

    elements.push({
      tag,
      attrs,
      mode,
      fillOpacity,
      strokeOpacity,
      strokeWidthScale,
    });
  }

  return elements;
}

function parseExternalSvgFile(
  rawSvg: string,
  key: string,
  lib: ExternalIconLib | BundledIconLib
): ResolvedIconAsset | null {
  const cleaned = rawSvg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<(title|desc|metadata)\b[^>]*>[\s\S]*?<\/\1>/gi, '');

  const svgMatch = cleaned.match(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/i);
  if (!svgMatch) return null;

  const rootAttrs = parseSvgAttrs(svgMatch[1]);
  const viewBox = parseViewBox(rootAttrs);

  // 遵循 W3C SVG 默认绘制继承规则：未声明 fill 默认实心填充；未声明 stroke 默认 none
  const rootFill = normalizePaintValue(rootAttrs.fill, 'currentColor');
  const rootStroke = normalizePaintValue(rootAttrs.stroke, 'none');
  const rootStrokeWidth = parsePositiveNumber(rootAttrs['stroke-width']);

  const elements = parseSvgBodyElements(svgMatch[2], rootFill, rootStroke, rootStrokeWidth);
  if (elements.length === 0) return null;

  const rootHasFill = !isNonePaint(rootFill);
  const rootHasStroke = !isNonePaint(rootStroke);
  const defaultMode: IconPaintMode =
    rootHasFill && rootHasStroke
      ? 'both'
      : rootHasFill
      ? 'fill'
      : rootHasStroke
      ? 'stroke'
      : elements[0].mode;

  return {
    key,
    source: lib,
    viewBox,
    defaultMode,
    elements,
  };
}

function getBuiltinIconAsset(key: string): ResolvedIconAsset {
  const cached = builtinAssetCache.get(key);
  if (cached) return cached;

  const inner = ICON_PATHS[key] || ICON_PATHS.sparkles;
  const elements = parseSvgBodyElements(inner, 'none', 'currentColor', 1.65);
  const asset: ResolvedIconAsset = {
    key,
    source: 'builtin',
    viewBox: { minX: 0, minY: 0, width: 24, height: 24 },
    defaultMode: 'stroke',
    elements,
    rawInnerHtml: inner,
  };
  builtinAssetCache.set(key, asset);
  return asset;
}

function loadExternalIconAsset(lib: ExternalIconLib, slug: string): ResolvedIconAsset | null {
  if (!EXTERNAL_LIB_SET.has(lib) || !SAFE_ICON_SLUG_RE.test(slug)) {
    return null;
  }

  const iconsRoot = resolveExternalIconsRoot();
  if (!iconsRoot) return null;

  const fullKey = `${lib}/${slug}`;
  const cacheKey = `${iconsRoot}::${fullKey}`;
  if (externalSvgCache.has(cacheKey)) {
    return externalSvgCache.get(cacheKey) ?? null;
  }

  let parsed: ResolvedIconAsset | null = null;
  try {
    const libDir = path.resolve(iconsRoot, lib);
    const svgPath = path.resolve(libDir, `${slug}.svg`);
    // 双保险防路径穿越
    if (svgPath.startsWith(libDir + path.sep) && fs.existsSync(svgPath)) {
      const raw = fs.readFileSync(svgPath, 'utf-8');
      parsed = parseExternalSvgFile(raw, fullKey, lib);
    }
  } catch {
    parsed = null;
  }

  externalSvgCache.set(cacheKey, parsed);
  return parsed;
}

function resolveBundledIconsRoot(lib: BundledIconLib): string | null {
  const envDir = (process.env.LUCIDE_ICONS_DIR || '').trim();
  const candidates = [
    lib === 'lucide' && envDir ? path.resolve(envDir) : '',
    path.resolve(REPO_ROOT, 'assets', 'icon-libs', lib),
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      if (fs.existsSync(c) && fs.statSync(c).isDirectory()) return c;
    } catch {
      /* ignore */
    }
  }
  return null;
}

function loadBundledIconAsset(lib: BundledIconLib, slug: string): ResolvedIconAsset | null {
  if (!BUNDLED_LIB_SET.has(lib) || !SAFE_ICON_SLUG_RE.test(slug)) return null;
  const libDir = resolveBundledIconsRoot(lib);
  if (!libDir) return null;

  const fullKey = `${lib}/${slug}`;
  const cacheKey = `${libDir}::${fullKey}`;
  if (externalSvgCache.has(cacheKey)) return externalSvgCache.get(cacheKey) ?? null;

  let parsed: ResolvedIconAsset | null = null;
  try {
    const svgPath = path.resolve(libDir, `${slug}.svg`);
    if (svgPath.startsWith(libDir + path.sep) && fs.existsSync(svgPath)) {
      parsed = parseExternalSvgFile(fs.readFileSync(svgPath, 'utf-8'), fullKey, lib);
    }
  } catch {
    parsed = null;
  }
  externalSvgCache.set(cacheKey, parsed);
  return parsed;
}

function tryResolveNamespaced(rawKey: string): ResolvedIconAsset | null {
  const parts = rawKey.split('/');
  if (parts.length !== 2) return null;
  const [lib, slug] = parts;
  if (!SAFE_ICON_SLUG_RE.test(slug)) return null;
  if (BUNDLED_LIB_SET.has(lib)) return loadBundledIconAsset(lib as BundledIconLib, slug);
  if (!EXTERNAL_LIB_SET.has(lib)) return null;
  return loadExternalIconAsset(lib as ExternalIconLib, slug);
}

/**
 * 解析图标名称或别名到完整矢量图标资源描述（含 viewBox、绘制模式与净化后的子图元）；若未提供名称则返回 null
 */
export function resolveIconAsset(name?: string): ResolvedIconAsset | null {
  if (!name) return null;
  const key = name.trim().toLowerCase();
  if (!key) return null;

  // 1. 显式命名空间 `<lib>/<slug>`（严格防路径穿越）
  if (key.includes('/')) {
    return tryResolveNamespaced(key) ?? getBuiltinIconAsset('sparkles');
  }

  // 2. 优先匹配内置 32 个高精图标（保证原有 showcase 100% 像素一致）
  if (Object.prototype.hasOwnProperty.call(ICON_PATHS, key)) {
    return getBuiltinIconAsset(key);
  }

  // 3. 匹配语义别名表（支持内嵌目标与外部命名空间目标）
  const aliased = Object.prototype.hasOwnProperty.call(ICON_ALIASES, key)
    ? ICON_ALIASES[key]
    : undefined;
  if (aliased) {
    if (Object.prototype.hasOwnProperty.call(ICON_PATHS, aliased)) {
      return getBuiltinIconAsset(aliased);
    }
    if (aliased.includes('/')) {
      const extAsset = tryResolveNamespaced(aliased);
      if (extAsset) return extAsset;
      const aliasSlug = aliased.split('/')[1] || '';
      if (aliasSlug && SAFE_ICON_SLUG_RE.test(aliasSlug)) {
        const bundledAlias = loadBundledIconAsset('lucide', aliasSlug);
        if (bundledAlias) return bundledAlias;
      }
      if (SAFE_ICON_SLUG_RE.test(key)) {
        const bundledDirect = loadBundledIconAsset('lucide', key);
        if (bundledDirect) return bundledDirect;
      }
      return getBuiltinIconAsset('sparkles');
    }
  }

  // 4. 顺序探测外部 5 大子库：tabler-outline → tabler-filled → simple-icons → phosphor-duotone → chunk-filled
  //    最后探测仓库自带的 Lucide（优先级最低，保证既有 deck 的图标选择不变）
  if (SAFE_ICON_SLUG_RE.test(key)) {
    for (const lib of EXTERNAL_ICON_LIBS) {
      const extAsset = loadExternalIconAsset(lib, key);
      if (extAsset) return extAsset;
    }
    for (const lib of BUNDLED_ICON_LIBS) {
      const bundled = loadBundledIconAsset(lib, key);
      if (bundled) return bundled;
    }
  }

  // 5. 安全兜底
  return getBuiltinIconAsset('sparkles');
}

/**
 * 解析图标名称或别名到规范 key（内置返回如 `'cpu'`，外部返回如 `'tabler-outline/battery-charging'`）；若未提供名称则返回 null
 */
export function resolveIconKey(name?: string): string | null {
  const asset = resolveIconAsset(name);
  return asset ? asset.key : null;
}

/** 列出内置或仓库自带图标库中的可用图标名（可按关键词过滤），方便检索 */
export function listBundledIcons(
  lib: BundledIconLib = 'lucide',
  query = '',
  limit = 60
): string[] {
  const dir = resolveBundledIconsRoot(lib);
  if (!dir) return [];
  const q = query.trim().toLowerCase();
  const names = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.svg'))
    .map((f) => f.slice(0, -4))
    .filter((slug) => !q || slug.includes(q))
    .sort();
  return names.slice(0, limit).map((slug) => `${lib}/${slug}`);
}

function serializeExternalElementsForHtml(
  elements: ParsedSvgElement[],
  strokeColor: string,
  safeColor: string
): string {
  const replaceCurrentColor = strokeColor.trim().toLowerCase() !== 'currentcolor';
  return elements
    .map((el) => {
      const attrParts: string[] = [];
      for (const [k, v] of Object.entries(el.attrs)) {
        if (!ALLOWED_HTML_ATTRS.has(k)) continue;
        let finalVal = v;
        if (
          replaceCurrentColor &&
          (k === 'fill' || k === 'stroke') &&
          v.trim().toLowerCase() === 'currentcolor'
        ) {
          finalVal = strokeColor;
        }
        attrParts.push(`${k}="${escapeHtmlAttr(finalVal)}"`);
      }
      return `<${el.tag}${attrParts.length > 0 ? ' ' + attrParts.join(' ') : ''}/>`;
    })
    .join('');
}

export function renderIconSvg(
  name?: string,
  size = 24,
  strokeColor = 'currentColor',
  strokeWidth = 1.65
): string {
  const asset = resolveIconAsset(name);
  if (!asset) return '';

  const safeResolved = escapeHtmlAttr(asset.key);
  const safeColor = escapeHtmlAttr(strokeColor);
  const safeStroke = escapeHtmlAttr(strokeWidth);

  if (asset.source === 'builtin') {
    const inner = asset.rawInnerHtml || ICON_PATHS[asset.key] || ICON_PATHS.sparkles;
    return `<svg class="vec-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${safeColor}" stroke-width="${safeStroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-pptx-icon="${safeResolved}" data-icon-color="${safeColor}" data-icon-stroke="${safeStroke}">${inner}</svg>`;
  }

  const vb = asset.viewBox;
  const viewBoxStr = `${vb.minX} ${vb.minY} ${vb.width} ${vb.height}`;
  const inner = serializeExternalElementsForHtml(asset.elements, strokeColor, safeColor);

  let paintAttrs: string;
  if (asset.defaultMode === 'fill') {
    paintAttrs = `fill="${safeColor}" stroke="none"`;
  } else if (asset.defaultMode === 'both') {
    paintAttrs = `fill="${safeColor}" stroke="${safeColor}" stroke-width="${safeStroke}" stroke-linecap="round" stroke-linejoin="round"`;
  } else {
    paintAttrs = `fill="none" stroke="${safeColor}" stroke-width="${safeStroke}" stroke-linecap="round" stroke-linejoin="round"`;
  }

  return `<svg class="vec-icon" width="${size}" height="${size}" viewBox="${escapeHtmlAttr(viewBoxStr)}" ${paintAttrs} aria-hidden="true" data-pptx-icon="${safeResolved}" data-icon-color="${safeColor}" data-icon-stroke="${safeStroke}">${inner}</svg>`;
}
