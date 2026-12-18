/**
 * 证据与数据可信度审计（竞赛 / 评审场景的“防编造”门禁）
 *
 * 背景：AI 生成 PPT 最致命的问题是数字没有来历。这里不判断数字对不对（没法判断），
 * 只保证两件事：1) 每个数字类组件都写明出处和可信度；2) 导出一份逐个数字的人工复核清单。
 * 另外检查证据图文件、竞赛叙事结构和“PPT 变提词器”的文字密度。
 */
import path from 'node:path';
import type { DataStatus, SlideDeckIR, SlideSpec } from '../types/ir.js';
import { getPlaybook } from '../playbooks/index.js';
import {
  MAX_INLINE_VIDEO_BYTES,
  collectDataSources,
  resolveFigureAsset,
  resolveFigurePosterDataUri,
} from '../engine/figures.js';
import type { LintIssue } from './linter.js';

/** 占位符 / 未完成标记：出现即视为数据没写完 */
const PLACEHOLDER_RE =
  /(?:\bX{2,}\b|\b[xX]{2,}\s*(?:%|倍|万|亿|元)|\bTODO\b|\bTBD\b|待补|待填|待核|待确认|待验证|此处填|\?\?\?|\bN\/A\b|约\s*[xX]{1,}\b)/;

/** 页脚中明确标注出处的提示词（仅非严格模式下作为兜底，不匹配“测试/实验”等宽泛词） */
const EXPLICIT_SOURCE_RE = /(?:数据来源|资料来源|数据出处|来源\s*[:：]|出处\s*[:：]|source\s*[:：]|数据取自|引自\s*[:：])/i;

/** 带量纲或倍率的数字，视为“需要出处的论断” */
const CLAIM_RE =
  /\d+(?:\.\d+)?\s*(?:%|％|倍|×|x\b|ms|μs|s\b|秒|分钟|小时|天|kW·?h?|kWh|Wh|W\b|kg|g\b|t\b|km|m\b|cm|mm|μm|MPa|kPa|Pa|℃|°C|°|V\b|A\b|Hz|kHz|MHz|万|亿|元|人|台|辆)/gi;

export interface NumberClaim {
  slideIndex: number;
  slideId: string;
  /** 论断位置，如 hero_metric / items[1].metric / chart / table / 标题 */
  where: string;
  text: string;
  /** 解析后的出处；null 表示这一项没写 */
  source: string | null;
  status: DataStatus | null;
}

export interface EvidenceAuditOptions {
  /** 覆盖 meta.strict_data */
  strict?: boolean;
}

export function isStrictData(deck: SlideDeckIR, opt?: EvidenceAuditOptions): boolean {
  if (opt?.strict !== undefined) return opt.strict;
  return deck.meta.strict_data ?? deck.meta.playbook_id === 'innovation-competition';
}

function nonStrictFootnoteSource(slide: SlideSpec): string | null {
  for (const cand of [slide.footnote, slide.table?.footnote]) {
    const trimmed = cand?.trim();
    if (trimmed && !PLACEHOLDER_RE.test(trimmed) && EXPLICIT_SOURCE_RE.test(trimmed)) return trimmed;
  }
  return null;
}

function isValidSourceText(src: string | null | undefined): src is string {
  return Boolean(src && src.trim() && !PLACEHOLDER_RE.test(src));
}

function sliceText(s: string, max = 60): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/** 提取一页里所有数字论断（结构化组件 + 文本里的量纲数字） */
export function extractSlideClaims(slide: SlideSpec, slideIndex: number): NumberClaim[] {
  const claims: NumberClaim[] = [];
  const base = { slideIndex, slideId: slide.id };
  const pageSource = slide.data_source?.trim() || null;
  const pageStatus = slide.data_status ?? null;

  if (slide.hero_metric) {
    const h = slide.hero_metric;
    claims.push({
      ...base,
      where: 'hero_metric',
      text: `${h.label}：${h.value}${h.unit || ''}${h.delta ? `（${h.delta}）` : ''}`,
      source: h.data_source?.trim() || pageSource,
      status: h.data_status ?? pageStatus,
    });
  }

  (slide.items || []).forEach((it, i) => {
    if (it.metric) {
      claims.push({
        ...base,
        where: `items[${i}].metric`,
        text: `${it.title}：${it.metric}${it.metric_label ? ` ${it.metric_label}` : ''}`,
        source: it.metric_source?.trim() || pageSource,
        status: it.metric_status ?? pageStatus,
      });
    }
  });

  if (slide.chart) {
    const c = slide.chart;
    const unitSuffix = c.unit ? ` ${c.unit.trim()}` : '';
    const seriesSummary = c.series
      .map((s) => `${s.name}=[${s.values.join(', ')}]${unitSuffix}`)
      .join('；');
    claims.push({
      ...base,
      where: 'chart',
      text: `${c.title || '图表'}（${seriesSummary}）`,
      source: c.data_source?.trim() || pageSource,
      status: c.data_status ?? pageStatus,
    });
  }

  if (slide.table) {
    const t = slide.table;
    const numericRows = t.rows.filter((r) => r.some((cell) => /\d/.test(cell)));
    if (numericRows.length > 0) {
      const rowPreview = numericRows
        .map((r) => r.map((cell) => cell.replace(/\*\*/g, '').trim()).join(' / '))
        .join('；');
      claims.push({
        ...base,
        where: 'table',
        text: `${t.caption || '表格'}（${rowPreview}）`,
        source: t.data_source?.trim() || pageSource,
        status: t.data_status ?? pageStatus,
      });
    }
  }

  if (slide.figure && slide.figure.kind === 'chart') {
    claims.push({
      ...base,
      where: 'figure',
      text: `${slide.figure.figure_no ? slide.figure.figure_no + ' ' : ''}${slide.figure.caption}`,
      source: slide.figure.data_source?.trim() || pageSource,
      status: slide.figure.data_status ?? pageStatus,
    });
  }

  // 文本里夹带的量纲数字（标题、副标题、卡片正文、图表标注等）
  const prose: Array<[string, string | undefined]> = [
    ['title', slide.title],
    ['subtitle', slide.subtitle],
    ['hero_metric.description', slide.hero_metric?.description],
    ['chart.callout', slide.chart?.callout],
    ['overlap_note', slide.overlap_note ? `${slide.overlap_note.title} ${slide.overlap_note.body}` : undefined],
    ['figure.caption', slide.figure?.caption],
  ];
  (slide.items || []).forEach((it, i) => {
    prose.push([`items[${i}].title`, it.title]);
    prose.push([`items[${i}].body`, it.body]);
  });
  for (const [where, raw] of prose) {
    if (!raw) continue;
    const plain = raw.replace(/\*\*/g, '');
    const found = plain.match(CLAIM_RE);
    if (found && found.length > 0) {
      claims.push({
        ...base,
        where: `${where}（文本）`,
        text: plain.replace(/\s+/g, ' ').trim(),
        source: pageSource,
        status: pageStatus,
      });
    }
  }

  return claims;
}

export function extractDeckClaims(deck: SlideDeckIR): NumberClaim[] {
  return deck.slides.flatMap((s, i) => extractSlideClaims(s, i));
}

const STATUS_ZH: Record<DataStatus, string> = {
  measured: '实测',
  cited: '引用',
  estimated: '估算',
  'to-verify': '待核实',
};

/** 逐个数字的人工复核清单（Markdown） */
export function renderNumberChecklistMarkdown(deck: SlideDeckIR): string {
  const claims = extractDeckClaims(deck);
  const strict = isStrictData(deck);
  const lines: string[] = [];
  lines.push(`# 数字复核清单：${deck.meta.title}`);
  lines.push('');
  lines.push(
    `共 ${deck.slides.length} 页、${claims.length} 处数字论断。AI 生成的数字必须逐个对着原始记录核一遍，核完在“已核”列打勾。` +
      (strict ? '本稿处于严格数据模式，缺出处的项会被门禁拦截。' : '')
  );
  lines.push('');
  const resolveClaimSource = (c: NumberClaim): string | null => {
    if (isValidSourceText(c.source)) return c.source;
    if (!strict) {
      const fn = nonStrictFootnoteSource(deck.slides[c.slideIndex]);
      if (fn) return `（见页脚：${sliceText(fn, 36)}）`;
    }
    return null;
  };
  const missing = claims.filter((c) => !resolveClaimSource(c));
  lines.push(`- 缺出处：${missing.length} 项`);
  lines.push(`- 待核实标记：${claims.filter((c) => c.status === 'to-verify').length} 项`);
  lines.push(`- 估算值：${claims.filter((c) => c.status === 'estimated').length} 项（答辩时要能说清估算方法）`);
  lines.push('');

  let currentSlide = -1;
  for (let ci = 0; ci < claims.length; ci++) {
    const c = claims[ci];
    if (c.slideIndex !== currentSlide) {
      currentSlide = c.slideIndex;
      const sl = deck.slides[c.slideIndex];
      lines.push(`## 第 ${c.slideIndex + 1} 页 · ${sliceText(sl.title || sl.id, 40)}`);
      lines.push('');
      lines.push('| 已核 | 位置 | 内容 | 出处 | 类型 |');
      lines.push('| --- | --- | --- | --- | --- |');
    }
    const src = resolveClaimSource(c) || '**缺出处**';
    lines.push(
      `| ☐ | ${c.where} | ${c.text.replace(/\|/g, '\\|')} | ${src.replace(/\|/g, '\\|')} | ${
        c.status ? STATUS_ZH[c.status] : '未标注'
      } |`
    );
    const nextIsSame = claims[ci + 1]?.slideIndex === c.slideIndex;
    if (!nextIsSame) lines.push('');
  }
  if (claims.length === 0) lines.push('（没有检测到数字论断）');
  return lines.join('\n') + '\n';
}

function visibleChars(slide: SlideSpec): number {
  const parts: string[] = [
    slide.title || '',
    slide.subtitle || '',
    slide.hero_metric?.description || '',
    slide.chart?.callout || '',
    slide.overlap_note ? `${slide.overlap_note.title}${slide.overlap_note.body}` : '',
  ];
  for (const it of slide.items || []) parts.push(it.title, it.body || '');
  return parts.join('').replace(/\*\*|\s/g, '').length;
}

const NON_CONTENT = new Set([
  'cover-cinematic',
  'cover-editorial-split',
  'cover-swiss-grid',
  'section-chapter',
  'closing-beacon',
  'statement-impact',
  'quote-manifesto',
]);

function hasVisualEvidence(s: SlideSpec): boolean {
  return Boolean(
    s.chart || s.figure || s.table || s.diagram || s.quadrant || s.hero_metric || s.formula_block || s.code_block
  );
}

export function auditDeckEvidence(deck: SlideDeckIR, opt?: EvidenceAuditOptions): LintIssue[] {
  const issues: LintIssue[] = [];
  const strict = isStrictData(deck, opt);
  const sevData: LintIssue['level'] = strict ? 'error' : 'warning';
  const isCompetition = deck.meta.playbook_id === 'innovation-competition';

  deck.slides.forEach((slide, idx) => {
    const page = idx + 1;

    // 1. 占位符 / 待核实（覆盖正文、图表表格、图注以及全部 data_source / metric_source 出处字段）
    const texts: string[] = [
      slide.title || '',
      slide.subtitle || '',
      slide.eyebrow || '',
      slide.footnote || '',
      slide.data_source || '',
      slide.overlap_note ? `${slide.overlap_note.title} ${slide.overlap_note.body}` : '',
      slide.hero_metric
        ? `${slide.hero_metric.value}${slide.hero_metric.unit || ''} ${slide.hero_metric.label} ${slide.hero_metric.delta || ''} ${slide.hero_metric.description || ''} ${slide.hero_metric.data_source || ''}`
        : '',
      ...(slide.items || []).flatMap((it) => [
        it.title,
        it.body || '',
        it.metric || '',
        it.metric_label || '',
        it.metric_source || '',
      ]),
      ...(slide.table
        ? [
            slide.table.caption || '',
            slide.table.footnote || '',
            slide.table.data_source || '',
            ...slide.table.headers,
            ...slide.table.rows.flat(),
          ]
        : []),
      slide.chart?.title || '',
      slide.chart?.subtitle || '',
      slide.chart?.callout || '',
      slide.chart?.data_source || '',
      slide.figure?.caption || '',
      slide.figure?.data_source || '',
    ];
    for (const t of texts) {
      if (PLACEHOLDER_RE.test(t)) {
        issues.push({
          level: 'error',
          slideIndex: idx,
          code: 'DATA_PLACEHOLDER',
          message: `第 ${page} 页含未填完的占位内容：“${sliceText(t, 40)}”。交付前必须替换成真实数据/出处或删除。`,
        });
        break;
      }
    }

    const claims = extractSlideClaims(slide, idx);
    const structured = claims.filter((c) => !c.where.endsWith('（文本）'));
    const footnoteHint = !strict ? Boolean(nonStrictFootnoteSource(slide)) : false;

    for (const c of claims) {
      if (c.status === 'to-verify') {
        issues.push({
          level: sevData,
          slideIndex: idx,
          code: 'DATA_TO_VERIFY',
          message: `第 ${page} 页 ${c.where} 标记为“待核实”：${sliceText(c.text, 40)}。`,
        });
      }
    }

    for (const c of structured) {
      if (!isValidSourceText(c.source) && !footnoteHint) {
        issues.push({
          level: sevData,
          slideIndex: idx,
          code: 'DATA_SOURCE_MISSING',
          message: `第 ${page} 页 ${c.where} 缺少有效数据出处（data_source）：${sliceText(c.text, 40)}。评委会追问“这个数怎么来的”。`,
        });
      }
    }

    if (strict) {
      const proseOnly = claims.filter((c) => c.where.endsWith('（文本）'));
      const hasPageSource = isValidSourceText(slide.data_source);
      if (proseOnly.length > 0 && structured.length === 0 && !hasPageSource) {
        issues.push({
          level: 'warning',
          slideIndex: idx,
          code: 'DATA_CLAIM_UNSOURCED',
          message: `第 ${page} 页文字里有 ${proseOnly.length} 处带量纲的数字（如“${sliceText(
            proseOnly[0].text,
            30
          )}”）但整页没有 data_source，建议补齐页面级 data_source。`,
        });
      }
    }

    // 2. 证据图
    if (slide.archetype === 'evidence-figure' && !slide.figure) {
      issues.push({
        level: 'error',
        slideIndex: idx,
        code: 'FIGURE_MISSING',
        message: `第 ${page} 页使用 evidence-figure 版式但没有提供 figure。`,
      });
    }
    if (slide.figure && slide.archetype !== 'evidence-figure') {
      issues.push({
        level: 'warning',
        slideIndex: idx,
        code: 'FIGURE_IGNORED',
        message: `第 ${page} 页提供了 figure，但版式 ${slide.archetype} 不会渲染它，请改用 evidence-figure。`,
      });
    }
    if (slide.figure) {
      const fig = slide.figure;
      const asset = resolveFigureAsset(fig);
      if (!asset) {
        issues.push({
          level: 'error',
          slideIndex: idx,
          code: 'FIGURE_FILE_MISSING',
          message: `第 ${page} 页证据图找不到或格式不支持：“${sliceText(fig.src, 70)}”（支持 png/jpg/webp/gif/svg/mp4/webm；相对路径以 IR 文件所在目录为基准）。`,
        });
      } else {
        if (asset.medium === 'raster' && asset.width !== null && asset.width < 1280) {
          issues.push({
            level: 'warning',
            slideIndex: idx,
            code: 'FIGURE_LOW_RES',
            message: `第 ${page} 页证据图宽度只有 ${asset.width}px，投影放大会发糊，渲染图建议导出 ≥ 1920px 宽。`,
          });
        }
        if (asset.medium === 'video') {
          const ext = asset.filePath ? path.extname(asset.filePath).toLowerCase() : '';
          if (ext && ext !== '.mp4' && ext !== '.m4v') {
            issues.push({
              level: 'warning',
              slideIndex: idx,
              code: 'FIGURE_VIDEO_FORMAT',
              message: `第 ${page} 页视频是 ${ext}，PowerPoint 只稳定支持 H.264 的 mp4，建议转码。`,
            });
          }
          if (asset.bytes > MAX_INLINE_VIDEO_BYTES) {
            issues.push({
              level: 'warning',
              slideIndex: idx,
              code: 'FIGURE_VIDEO_TOO_LARGE_FOR_HTML',
              message: `第 ${page} 页视频 ${(asset.bytes / 1048576).toFixed(1)}MB，超过 HTML 内联上限 ${
                MAX_INLINE_VIDEO_BYTES / 1048576
              }MB，Web 版只显示封面，完整视频仅在 PPTX 中。`,
            });
          }
          if (!resolveFigurePosterDataUri(fig, asset)) {
            issues.push({
              level: 'warning',
              slideIndex: idx,
              code: 'FIGURE_VIDEO_NO_POSTER',
              message: `第 ${page} 页视频没有封面：请提供 figure.poster，或在本机安装 ffmpeg 以自动抽首帧。`,
            });
          }
        }
        if (asset.medium === 'gif' && asset.bytes > 15 * 1048576) {
          issues.push({
            level: 'warning',
            slideIndex: idx,
            code: 'FIGURE_GIF_HEAVY',
            message: `第 ${page} 页 GIF 有 ${(asset.bytes / 1048576).toFixed(1)}MB，建议转成 mp4，体积小一个数量级。`,
          });
        }
      }
      if (fig.caption.replace(/\s/g, '').length < 6) {
        issues.push({
          level: 'warning',
          slideIndex: idx,
          code: 'FIGURE_CAPTION_SHORT',
          message: `第 ${page} 页图注太短。图注要告诉评委“这张图该看什么”，而不是只写图名。`,
        });
      }
    }

    // 3. 竞赛：文字密度
    if (isCompetition && !NON_CONTENT.has(slide.archetype)) {
      const n = visibleChars(slide);
      if (n > 150) {
        issues.push({
          level: 'warning',
          slideIndex: idx,
          code: 'TEXT_HEAVY',
          message: `第 ${page} 页正文约 ${n} 字（>150）。竞赛 PPT 是视觉辅助不是提词器，把细节放进 notes，页面只留结论和证据。`,
        });
      }
    }
  });

  // 4. 竞赛叙事结构
  if (isCompetition) {
    const has = (pred: (s: SlideSpec) => boolean) => deck.slides.some(pred);
    const beats: Array<[string, boolean, string]> = [
      [
        'BEAT_URGENCY',
        has((s) => Boolean(s.hero_metric)),
        '没有“问题紧迫性”：用一页 hero-metric 把问题量化成一个带出处的数字。',
      ],
      [
        'BEAT_COMPARISON',
        has((s) => ['comparison-versus', 'three-line-table', 'quadrant-matrix'].includes(s.archetype)),
        '没有“与现有技术逐项对比”：缺 comparison-versus / three-line-table / quadrant-matrix 页。',
      ],
      [
        'BEAT_ROUTE',
        has((s) => ['architecture-flow', 'process-timeline'].includes(s.archetype) || s.figure?.kind === 'diagram'),
        '没有“技术路线”页：用 architecture-flow 或 process-timeline 讲清输入→方法→输出。',
      ],
      [
        'BEAT_VISUAL_PROOF',
        has((s) => s.archetype === 'evidence-figure' && (s.figure?.kind === 'render' || s.figure?.kind === 'photo' || s.figure?.kind === 'animation' || s.figure?.kind === 'video' || !s.figure?.kind)),
        '没有“实物/渲染图”证据页：评委把渲染图质量当作作品成熟度的代理指标，至少放一页 evidence-figure。',
      ],
      [
        'BEAT_RESULTS',
        has((s) => s.archetype === 'chart-spotlight' || (s.archetype === 'evidence-figure' && s.figure?.kind === 'chart') || s.archetype === 'three-line-table'),
        '没有“实验结果/数据”页：缺 chart-spotlight、实测数据图或三线表。',
      ],
      [
        'BEAT_INNOVATION',
        has((s) => /创新|首创|新颖|突破|innovation/i.test(`${s.title || ''} ${s.eyebrow || ''}`)),
        '没有单独的“创新点”页：标题或 eyebrow 里要有“创新点”字样，创新点讲不透评委会直接判定没价值。',
      ],
    ];
    for (const [code, ok, msg] of beats) {
      if (!ok) issues.push({ level: 'warning', code, message: msg });
    }

    const contentSlides = deck.slides.filter((s) => !NON_CONTENT.has(s.archetype));
    if (contentSlides.length >= 4) {
      const ratio = contentSlides.filter(hasVisualEvidence).length / contentSlides.length;
      if (ratio < 0.5) {
        issues.push({
          level: 'warning',
          code: 'LOW_VISUAL_EVIDENCE',
          message: `内容页里只有 ${Math.round(ratio * 100)}% 带图表/图/表/架构图（<50%）。竞赛 PPT 要“图文并茂”，数据图要详细且真实。`,
        });
      }
    }

    const pb = getPlaybook('innovation-competition');
    if (pb) {
      const [lo, hi] = pb.ideal_slide_count;
      if (deck.slides.length < lo || deck.slides.length > hi) {
        issues.push({
          level: 'warning',
          code: 'DECK_LENGTH',
          message: `共 ${deck.slides.length} 页，竞赛答辩建议 ${lo}–${hi} 页（5–8 分钟讲得完）。`,
        });
      }
    }
  }

  return issues;
}
