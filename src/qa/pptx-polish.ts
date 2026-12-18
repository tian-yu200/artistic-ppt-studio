/**
 * 交付前终检与规范化（对应 iSlide 在 Y 工作流里的位置：引擎出 PPTX 之后、交给评委之前）
 *
 * 做四件事：
 * 1. 字体体检与统一（--fix-fonts）：把不在风格字体表里的 latin/ea/cs 字体改成正文字体；
 * 2. 字号体检：检出正文里小于 minFontPt（默认 8pt，对应 1080p 下的 16px）的过小文字，跳过页眉页码与页脚来源；
 * 3. 用色盘点：列出不在风格色板内的非规范颜色（参考 iSlide 一键统一色彩）；
 * 4. 无障碍与越界检查：图片替代文本（跳过视差背景 `!!` 与视频/音频对象）与形状是否越界。
 *
 * 只改写 ppt/slides/slide*.xml 内的字体标签，不碰 OMML 公式、图表 XML 与 Morph 对象名。
 */
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import type { StylePack } from '../types/ir.js';
import { toPptxHex } from '../utils/color.js';

export interface PolishOptions {
  /** 用于确定允许的字体表与色板；不给则只做基础体检 */
  style?: StylePack;
  /** 额外允许的字体（如公司指定字体） */
  extraAllowedFonts?: string[];
  /** 正文最小字号阈值（pt），默认 7pt（对应 1920px 舞台下的 14px；需要礼堂大字检查可传 --min-font 9） */
  minFontPt?: number;
  /** 统一字体并写出新文件 */
  fixFonts?: boolean;
  /** 输出路径；fixFonts 时默认 `<name>.polished.pptx` */
  outputPath?: string;
}

export interface PolishIssue {
  code: string;
  level: 'warning' | 'info';
  slides: number[];
  message: string;
}

export interface PolishReport {
  pptxPath: string;
  outputPath?: string;
  slideCount: number;
  fonts: Array<{ name: string; count: number; allowed: boolean }>;
  fontSizesPt: number[];
  colors: string[];
  offPaletteColors: string[];
  issues: PolishIssue[];
  fontsReplaced: number;
}

/** 永远放行：Office 主题占位、公式、符号字体 */
const ALWAYS_ALLOWED = new Set([
  'Cambria Math',
  'Symbol',
  'Wingdings',
  'Wingdings 2',
  'Wingdings 3',
  'Segoe UI Symbol',
  'Segoe UI Emoji',
]);

const FONT_TAG_RE = /<a:(latin|ea|cs)\b([^>]*?)typeface="([^"]*)"/g;

function slideNumberOf(entry: string): number {
  return Number(entry.match(/slide(\d+)\.xml$/)?.[1] || 0);
}

function collectAllowedHexes(style?: StylePack): Set<string> | null {
  if (!style) return null;
  const p = style.palette;
  const raw = [
    p.bg_primary,
    p.bg_secondary,
    p.bg_inverted,
    p.surface,
    p.surface_accent,
    p.surface_solid,
    p.text_primary,
    p.text_secondary,
    p.text_muted,
    p.text_on_inverted,
    p.accent,
    p.accent_secondary,
    p.accent_tertiary,
    p.border,
    p.border_solid,
    ...p.chart_palette,
  ];
  const set = new Set<string>(['000000', 'FFFFFF', 'F8FAFC', 'B83B2A', '10141E', 'E5E9F0']);
  for (const c of raw) {
    const hex = toPptxHex(c, '');
    if (hex) set.add(hex.toUpperCase());
  }
  return set;
}

export async function polishPptx(pptxPath: string, opts: PolishOptions = {}): Promise<PolishReport> {
  const buf = fs.readFileSync(pptxPath);
  const zip = await JSZip.loadAsync(buf);

  const slideEntries = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => slideNumberOf(a) - slideNumberOf(b));

  const t = opts.style?.typography;
  const allowed = new Set<string>([...ALWAYS_ALLOWED, ...(opts.extraAllowedFonts || [])]);
  if (t) {
    for (const f of [t.pptx_font_title, t.pptx_font_body, t.pptx_font_mono]) allowed.add(f);
  }
  const enforceFonts = Boolean(t) || (opts.extraAllowedFonts?.length ?? 0) > 0;
  const bodyFont = t?.pptx_font_body;
  const allowedColors = collectAllowedHexes(opts.style);
  const minFontPt = opts.minFontPt ?? 7;

  // 页面尺寸（EMU）
  let slideW = 12192000;
  let slideH = 6858000;
  const presXml = await zip.file('ppt/presentation.xml')?.async('string');
  const sz = presXml?.match(/<p:sldSz\b[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
  if (sz) {
    slideW = Number(sz[1]);
    slideH = Number(sz[2]);
  }
  // 顶部栏 (y < ~10% 页高) 与底部页脚/角标 (y > ~89% 页高) 豁免正文小字检查
  const headerBandEmu = slideH * 0.1;
  const footerBandEmu = slideH * 0.89;

  const fontCount = new Map<string, number>();
  const sizes = new Set<number>();
  const colors = new Set<string>();
  const offColors = new Set<string>();
  const tinyTextSlides = new Set<number>();
  const noAltSlides = new Set<number>();
  const offSlideSlides = new Set<number>();
  const offFontSlides = new Map<string, Set<number>>();
  let fontsReplaced = 0;

  for (const entry of slideEntries) {
    const slideNo = slideNumberOf(entry);
    let xml = await zip.file(entry)!.async('string');

    for (const m of xml.matchAll(FONT_TAG_RE)) {
      const name = m[3];
      if (!name || name.startsWith('+')) continue;
      fontCount.set(name, (fontCount.get(name) || 0) + 1);
      if (enforceFonts && !allowed.has(name)) {
        if (!offFontSlides.has(name)) offFontSlides.set(name, new Set());
        offFontSlides.get(name)!.add(slideNo);
      }
    }

    // 逐文本框检查字号（定位到所在 <p:sp> 的 y 坐标以区分页眉页脚与正文）
    for (const sp of xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)) {
      const off = sp[0].match(/<a:off x="(-?\d+)" y="(-?\d+)"/);
      const yEmu = off ? Number(off[2]) : slideH / 2;
      const isChrome = yEmu < headerBandEmu || yEmu > footerBandEmu;
      for (const m of sp[0].matchAll(/<a:rPr\b[^>]*\bsz="(\d+)"/g)) {
        const pt = Number(m[1]) / 100;
        sizes.add(pt);
        if (!isChrome && pt < minFontPt) tinyTextSlides.add(slideNo);
      }
    }

    for (const m of xml.matchAll(/<a:srgbClr val="([0-9A-Fa-f]{6})"/g)) {
      const hex = m[1].toUpperCase();
      colors.add(hex);
      if (allowedColors && !allowedColors.has(hex)) offColors.add(hex);
    }

    // 图片缺替代文本（跳过 !! 视差底图与视频/音频对象）
    for (const pic of xml.matchAll(/<p:pic>[\s\S]*?<\/p:pic>/g)) {
      if (/<a:(videoFile|audioFile)\b/.test(pic[0])) continue;
      const nv = pic[0].match(/<p:cNvPr\b([^>]*)>/)?.[1] || '';
      const name = nv.match(/name="([^"]*)"/)?.[1] || '';
      const descr = nv.match(/descr="([^"]*)"/)?.[1] || '';
      if (!descr.trim() && !name.startsWith('!!')) noAltSlides.add(slideNo);
    }

    // 越界形状（容差 0.5%）
    for (const m of xml.matchAll(/<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/g)) {
      const x = Number(m[1]);
      const y = Number(m[2]);
      const cx = Number(m[3]);
      const cy = Number(m[4]);
      const tolX = slideW * 0.005;
      const tolY = slideH * 0.005;
      if (x < -tolX || y < -tolY || x + cx > slideW + tolX || y + cy > slideH + tolY) {
        offSlideSlides.add(slideNo);
      }
    }

    if (opts.fixFonts && enforceFonts && bodyFont) {
      xml = xml.replace(FONT_TAG_RE, (all, tag: string, mid: string, name: string) => {
        if (!name || name.startsWith('+') || allowed.has(name)) return all;
        fontsReplaced++;
        return `<a:${tag}${mid}typeface="${bodyFont}"`;
      });
      zip.file(entry, xml);
    }
  }

  const fonts = [...fontCount.entries()]
    .map(([name, count]) => ({ name, count, allowed: !enforceFonts || allowed.has(name) }))
    .sort((a, b) => b.count - a.count);

  const issues: PolishIssue[] = [];
  const list = (s: Set<number>) => [...s].sort((a, b) => a - b);

  if (!enforceFonts && fonts.length > 3) {
    issues.push({
      code: 'FONT_FAMILY_SPRAWL',
      level: 'warning',
      slides: [],
      message: `共用了 ${fonts.length} 种字体（${fonts.map((f) => f.name).join('、')}），一份 PPT 建议不超过 3 种。传入 --style 或 --ir 可按风格字体表强制统一。`,
    });
  }
  for (const [name, slides] of offFontSlides.entries()) {
    issues.push({
      code: 'FONT_OFF_PALETTE',
      level: 'warning',
      slides: list(slides),
      message: `字体“${name}”不在本风格字体表内（${[...allowed].filter((f) => !ALWAYS_ALLOWED.has(f)).join(' / ')}）。${
        opts.fixFonts ? '' : '加 --fix-fonts 可统一替换为正文字体。'
      }`,
    });
  }
  if (offColors.size > 0) {
    issues.push({
      code: 'COLOR_OFF_PALETTE',
      level: 'info',
      slides: [],
      message: `发现 ${offColors.size} 个风格色板之外的 HEX 颜色（${[...offColors]
        .slice(0, 8)
        .map((c) => `#${c}`)
        .join('、')}${offColors.size > 8 ? ' 等' : ''}），多为图表或局部混色。`,
    });
  }
  if (tinyTextSlides.size > 0) {
    issues.push({
      code: 'TINY_TEXT',
      level: 'warning',
      slides: list(tinyTextSlides),
      message: `正文存在小于 ${minFontPt}pt 的文字，投影时后排不易看清。`,
    });
  }
  if (noAltSlides.size > 0) {
    issues.push({
      code: 'PICTURE_NO_ALT',
      level: 'info',
      slides: list(noAltSlides),
      message: '有图片没有替代文本（无障碍 / 屏幕阅读器）。证据图请在 IR 里填 figure.alt 或 caption。',
    });
  }
  if (offSlideSlides.size > 0) {
    issues.push({
      code: 'SHAPE_OFF_SLIDE',
      level: 'warning',
      slides: list(offSlideSlides),
      message: '有形状超出页面边界，投影时会被裁掉。',
    });
  }

  let outputPath: string | undefined;
  if (opts.fixFonts) {
    outputPath =
      opts.outputPath ||
      path.join(path.dirname(pptxPath), `${path.basename(pptxPath, path.extname(pptxPath))}.polished.pptx`);
    const out = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    fs.writeFileSync(outputPath, out);
  }

  return {
    pptxPath,
    outputPath,
    slideCount: slideEntries.length,
    fonts,
    fontSizesPt: [...sizes].sort((a, b) => a - b),
    colors: [...colors].sort(),
    offPaletteColors: [...offColors].sort(),
    issues,
    fontsReplaced,
  };
}
