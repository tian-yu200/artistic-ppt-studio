/**
 * 证据图素材层：把 FigureSpec.src 解析成编译器能直接用的资产描述。
 *
 * 设计原则：素材文件（KeyShot 渲染图、Datawrapper SVG、Flourish GIF/MP4…）原样进入产物，
 * 这里只负责识别类型、读尺寸、做 Data URI（HTML）和抽封面（视频），不对图像做任何重绘。
 * 纯 Node 实现，不引入图像依赖；视频封面可选用本机 ffmpeg 抽首帧，没有就跳过。
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { FigureKind, FigureSpec } from '../types/ir.js';

export type FigureMedium = 'raster' | 'svg' | 'gif' | 'video';

export interface FigureAsset {
  /** 本地绝对路径；data: 输入时为 null */
  filePath: string | null;
  mime: string;
  medium: FigureMedium;
  kind: FigureKind;
  bytes: number;
  /** 像素尺寸；读不到时为 null（视频尺寸由封面推断） */
  width: number | null;
  height: number | null;
  /** 原始 data: URI（仅当 src 本身就是 data: 时） */
  inlineDataUri?: string;
}

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

/** HTML 单文件内联视频的体积上限；超过则不内联（HTML 不再 100% 离线，Linter 会告警） */
export const MAX_INLINE_VIDEO_BYTES = 40 * 1024 * 1024;

const dataUriCache = new Map<string, string>();

function getArtLibraryDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, '../../assets/art-library');
}

export function mediumFromMime(mime: string): FigureMedium {
  if (mime.startsWith('video/')) return 'video';
  if (mime === 'image/gif') return 'gif';
  if (mime === 'image/svg+xml') return 'svg';
  return 'raster';
}

export function inferFigureKind(medium: FigureMedium, declared?: FigureKind): FigureKind {
  if (declared) return declared;
  if (medium === 'video') return 'video';
  if (medium === 'gif') return 'animation';
  if (medium === 'svg') return 'chart';
  return 'render';
}

/** 解析 src 到实际文件路径（支持相对路径、art://、绝对路径） */
export function resolveFigureFilePath(src: string): string | null {
  if (!src || /^(data:|https?:)/i.test(src)) return null;
  if (src.startsWith('art://')) {
    const name = src.slice('art://'.length).trim();
    const lib = getArtLibraryDir();
    for (const c of [path.join(lib, name), path.join(lib, `${name}.jpg`), path.join(lib, `${name}.png`)]) {
      if (fs.existsSync(c)) return c;
    }
    return null;
  }
  const raw = src.startsWith('file:///') ? decodeURIComponent(src.slice('file:///'.length)) : src;
  const abs = path.resolve(raw);
  return fs.existsSync(abs) ? abs : null;
}

/** 读取图片像素尺寸（png / jpeg / gif / webp / svg），失败返回 null */
export function readImageSize(buf: Buffer, mime: string): { width: number; height: number } | null {
  try {
    if (mime === 'image/png' && buf.length > 24 && buf.toString('ascii', 1, 4) === 'PNG') {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if (mime === 'image/gif' && buf.length > 10) {
      return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
    }
    if (mime === 'image/jpeg') {
      let off = 2;
      while (off + 9 < buf.length) {
        if (buf[off] !== 0xff) {
          off++;
          continue;
        }
        const marker = buf[off + 1];
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { height: buf.readUInt16BE(off + 5), width: buf.readUInt16BE(off + 7) };
        }
        off += 2 + buf.readUInt16BE(off + 2);
      }
      return null;
    }
    if (mime === 'image/webp' && buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF') {
      const fmt = buf.toString('ascii', 12, 16);
      if (fmt === 'VP8X') {
        return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      }
      if (fmt === 'VP8 ') {
        return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      }
      if (fmt === 'VP8L') {
        const b = buf.readUInt32LE(21);
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
      }
      return null;
    }
    if (mime === 'image/svg+xml') {
      const head = buf.toString('utf-8', 0, Math.min(buf.length, 4096));
      const tag = head.match(/<svg\b[^>]*>/i)?.[0] || '';
      const vb = tag.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
      if (vb) return { width: Number(vb[1]), height: Number(vb[2]) };
      const w = tag.match(/\swidth\s*=\s*["']([\d.]+)(?:px)?["']/i);
      const h = tag.match(/\sheight\s*=\s*["']([\d.]+)(?:px)?["']/i);
      if (w && h) return { width: Number(w[1]), height: Number(h[1]) };
    }
  } catch {
    /* 尺寸读不到不是致命错误 */
  }
  return null;
}

/** 解析证据图素材；文件不存在返回 null（由 Linter 报 FIGURE_FILE_MISSING） */
export function resolveFigureAsset(spec: FigureSpec | undefined): FigureAsset | null {
  if (!spec?.src) return null;

  if (/^data:/i.test(spec.src)) {
    const m = spec.src.match(/^data:([^;,]+)[;,]/i);
    const mime = (m?.[1] || 'image/png').toLowerCase();
    const medium = mediumFromMime(mime);
    const b64 = spec.src.split(',')[1] || '';
    const buf = Buffer.from(b64, 'base64');
    const size = medium === 'video' ? null : readImageSize(buf, mime);
    return {
      filePath: null,
      mime,
      medium,
      kind: inferFigureKind(medium, spec.kind),
      bytes: buf.length,
      width: size?.width ?? null,
      height: size?.height ?? null,
      inlineDataUri: spec.src,
    };
  }

  const filePath = resolveFigureFilePath(spec.src);
  if (!filePath) return null;
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_BY_EXT[ext];
  if (!mime) return null;
  const medium = mediumFromMime(mime);
  const stat = fs.statSync(filePath);
  let size: { width: number; height: number } | null = null;
  if (medium !== 'video') {
    // 只读头部即可，避免把大图整个读进内存
    const fd = fs.openSync(filePath, 'r');
    try {
      const head = Buffer.alloc(Math.min(stat.size, medium === 'raster' ? 262144 : 8192));
      fs.readSync(fd, head, 0, head.length, 0);
      size = readImageSize(head, mime);
    } finally {
      fs.closeSync(fd);
    }
  }
  return {
    filePath,
    mime,
    medium,
    kind: inferFigureKind(medium, spec.kind),
    bytes: stat.size,
    width: size?.width ?? null,
    height: size?.height ?? null,
  };
}

/** 生成 HTML 内联用的 Data URI；超限视频返回 null */
export function figureToDataUri(asset: FigureAsset): string | null {
  if (asset.inlineDataUri) return asset.inlineDataUri;
  if (!asset.filePath) return null;
  if (asset.medium === 'video' && asset.bytes > MAX_INLINE_VIDEO_BYTES) return null;
  const cached = dataUriCache.get(asset.filePath);
  if (cached) return cached;
  const uri = `data:${asset.mime};base64,${fs.readFileSync(asset.filePath).toString('base64')}`;
  dataUriCache.set(asset.filePath, uri);
  return uri;
}

/** 读取封面：优先用户指定的 poster，其次对视频 / GIF 用 ffmpeg 抽首帧；拿不到返回 null */
export function resolveFigurePosterDataUri(spec: FigureSpec, asset: FigureAsset): string | null {
  if (spec.poster) {
    const posterAsset = resolveFigureAsset({ src: spec.poster, caption: '' });
    if (posterAsset && posterAsset.medium !== 'video') {
      return figureToDataUri(posterAsset);
    }
  }
  if (asset.medium !== 'video' || !asset.filePath) return null;

  let mtimeTag = '0';
  try {
    mtimeTag = String(Math.trunc(fs.statSync(asset.filePath).mtimeMs));
  } catch {
    /* ignore */
  }
  const cacheHash = crypto
    .createHash('sha256')
    .update(`${asset.filePath}|${mtimeTag}|${asset.bytes}`)
    .digest('hex')
    .slice(0, 24);
  const out = path.join(os.tmpdir(), `artistic-ppt-poster-${cacheHash}.png`);
  try {
    if (!fs.existsSync(out)) {
      const r = spawnSync(
        'ffmpeg',
        ['-y', '-v', 'error', '-ss', '0.5', '-i', asset.filePath, '-frames:v', '1', out],
        { timeout: 30000, windowsHide: true }
      );
      if (r.status !== 0 || !fs.existsSync(out)) {
        // 视频不足 0.5 秒时从 0 秒抽
        const r2 = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', asset.filePath, '-frames:v', '1', out], {
          timeout: 30000,
          windowsHide: true,
        });
        if (r2.status !== 0 || !fs.existsSync(out)) return null;
      }
    }
    return `data:image/png;base64,${fs.readFileSync(out).toString('base64')}`;
  } catch {
    return null;
  }
}

/** 汇总一页里所有会显示的“数据来源”文本（页级 + 各组件级），按出现顺序去重 */
export function collectDataSources(slide: {
  data_source?: string;
  hero_metric?: { data_source?: string };
  chart?: { data_source?: string };
  table?: { data_source?: string };
  figure?: { data_source?: string };
  items?: Array<{ metric_source?: string }>;
}): string[] {
  const all = [
    slide.data_source,
    slide.hero_metric?.data_source,
    slide.chart?.data_source,
    slide.table?.data_source,
    slide.figure?.data_source,
    ...(slide.items || []).map((i) => i.metric_source),
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of all) {
    const t = s?.trim();
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}
