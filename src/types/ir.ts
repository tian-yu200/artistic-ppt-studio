/**
 * Artistic-PPT v2.0 — 先锋错版与电影视差语义中间表示 (SlideDeck IR v2)
 * 新增去圆角盒化平面构成原语：出画切边巨字 (bleed_mark)、竖排杂志侧舷铭牌 (side_note)、
 * 跨层叠压纸签 (overlap_note)、同源超画幅视差运镜模式 (camera_mode) 与 AI 负空间生图配方支持。
 */

export type StyleId =
  | 'apple-keynote-dark'
  | 'aurora-glass-light'
  | 'linear-precision'
  | 'editorial-vogue'
  | 'swiss-grid-modern'
  | 'oriental-ink-zen'
  | 'config-neo-brutal'
  | 'executive-consulting'
  | 'nature-academic'
  | 'stage-cyber-spotlight'
  | 'warm-humanist'
  | 'bauhaus-industrial';

export type PlaybookId =
  | 'keynote-launch'
  | 'vc-pitch-deck'
  | 'executive-strategy'
  | 'tech-architecture'
  | 'academic-defense'
  | 'brand-manifesto'
  | 'masterclass-workshop'
  | 'career-promotion'
  | 'innovation-competition';

export type ArchetypeId =
  | 'cover-cinematic'
  | 'cover-editorial-split'
  | 'cover-swiss-grid'
  | 'section-chapter'
  | 'statement-impact'
  | 'hero-metric'
  | 'bento-asymmetric-4'
  | 'bento-showcase-5'
  | 'split-media-50'
  | 'split-golden-ratio'
  | 'editorial-magazine'
  | 'cards-3-staggered'
  | 'focus-zoom-detail'
  | 'process-timeline'
  | 'architecture-flow'
  | 'quadrant-matrix'
  | 'comparison-versus'
  | 'chart-spotlight'
  | 'academic-paper-2col'
  | 'three-line-table'
  | 'quote-manifesto'
  | 'code-architecture'
  | 'roadmap-milestones'
  | 'evidence-figure'
  | 'closing-beacon';

export type TransitionType = 'morph' | 'parallax' | 'portal' | 'fade' | 'zoom' | 'push';

export type BackgroundVariant =
  | 'default'
  | 'spotlight'
  | 'aurora'
  | 'minimal'
  | 'accent-wash'
  | 'inverted';

export type ArtMotifType =
  | 'auto'
  | 'silicon-wafer'
  | 'prism-refraction'
  | 'editorial-sculpture'
  | 'oriental-landscape'
  | 'swiss-construct'
  | 'neural-topology'
  | 'orbital-rings'
  | 'topographic-waves'
  | 'bauhaus-blocks';

export type CameraFrameMode =
  | 'full-bleed-right-subject'
  | 'pan-zoom-detail'
  | 'portal-left'
  | 'portal-right'
  | 'vertical-slit'
  | 'horizon-band';

export interface OverlapNoteSpec {
  title: string;
  body: string;
  position?: 'bottom-right' | 'bottom-left' | 'top-right';
  morph_id?: string;
}

export interface MediaAsset {
  src?: string;
  art_prompt_subject?: string;
  motif?: ArtMotifType;
  camera_mode?: CameraFrameMode;
  caption?: string;
  aspect?: '16:9' | '4:3' | '3:4' | '1:1' | 'auto';
  morph_id?: string;
}

/**
 * 数据可信度标注。竞赛 / 评审场景下，每个数字都要能说清来历：
 * - measured：自己实测 / 仿真得到；cited：引用文献或公开数据；
 * - estimated：估算 / 推算；to-verify：还没核实（Linter 会拦截，交付前必须改掉）。
 */
export type DataStatus = 'measured' | 'cited' | 'estimated' | 'to-verify';

export interface HeroMetric {
  value: string;
  unit?: string;
  label: string;
  delta?: string;
  description?: string;
  morph_id?: string;
  /** 数据出处，如“台架实测 2026-11-20，n=5”或“GB/T 31467.3-2015 表 4” */
  data_source?: string;
  data_status?: DataStatus;
}

/** 证据图的素材类型。缺省时按文件扩展名推断（mp4/webm→video，gif→animation，其余→image） */
export type FigureKind = 'render' | 'chart' | 'photo' | 'diagram' | 'animation' | 'video';

/**
 * 证据图：产品渲染图、原理图、实测数据图、动画 / 视频的统一入口。
 * 来源工具不限（KeyShot 渲染、Datawrapper 导出的 SVG、Flourish 导出的 GIF/MP4、SolidWorks 截图…），
 * 编译器只关心文件本身：PPTX 里按原文件嵌入，不二次压缩、不重绘。
 */
export interface FigureSpec {
  /** 本地路径（相对 IR 文件所在目录）、`art://`、`data:` 皆可；png/jpg/webp/gif/svg/mp4/webm */
  src: string;
  kind?: FigureKind;
  /** 产出工具，仅作溯源标注，如 keyshot / datawrapper / flourish / solidworks */
  tool?: string;
  /** 图注。评审看图说话，必填 */
  caption: string;
  /** 图序号，如 “图 3-1” */
  figure_no?: string;
  data_source?: string;
  data_status?: DataStatus;
  /** 视频 / GIF 的封面静帧（PPTX 未播放时显示）；缺省时编译器会尝试用 ffmpeg 抽首帧 */
  poster?: string;
  /** 无障碍替代文本 */
  alt?: string;
}

export interface SlideItem {
  title: string;
  tag?: string;
  body?: string;
  metric?: string;
  metric_label?: string;
  /** metric 的出处与可信度（缺省则继承所在页的 data_source） */
  metric_source?: string;
  metric_status?: DataStatus;
  icon?: string;
  /** @deprecated 已废弃无效字段（Linter 将自动剥离并告警） */
  span?: '1x1' | '2x1' | '1x2' | '2x2';
  accent?: boolean;
  morph_id?: string;
  formula?: string;
  media?: MediaAsset;
}

export interface ChartSeries {
  name: string;
  values: number[];
  color?: string;
}

export interface ChartSpec {
  type: 'bar' | 'grouped-bar' | 'area' | 'line' | 'donut' | 'horizontal-bar';
  title?: string;
  subtitle?: string;
  unit?: string;
  categories: string[];
  series: ChartSeries[];
  highlight_index?: number;
  callout?: string;
  data_source?: string;
  data_status?: DataStatus;
}

export interface QuadrantPoint {
  label: string;
  x: number;
  y: number;
  /** 散点半径权重，推荐范围 4~10（默认 6，超出 4~10 将被 Linter 自动钳制收敛） */
  size?: number;
  highlight?: boolean;
  category?: string;
}

export interface QuadrantSpec {
  x_label_left: string;
  x_label_right: string;
  y_label_bottom: string;
  y_label_top: string;
  quadrant_labels?: [string, string, string, string];
  points: QuadrantPoint[];
}

export interface TableSpec {
  caption?: string;
  headers: string[];
  rows: string[][];
  highlight_rows?: number[];
  align?: Array<'left' | 'center' | 'right'>;
  footnote?: string;
  data_source?: string;
  data_status?: DataStatus;
}

export interface FormulaBlockSpec {
  latex: string;
  equation_number?: string;
  title?: string;
  symbols?: Array<{ symbol: string; meaning: string }>;
}

export interface CodeBlockSpec {
  language: string;
  code: string;
  caption?: string;
  highlight_lines?: number[];
}

export interface DiagramNode {
  id: string;
  label: string;
  sublabel?: string;
  layer?: number;
  accent?: boolean;
  icon?: string;
  morph_id?: string;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
}

export interface DiagramSpec {
  layout: 'layered' | 'pipeline' | 'hub-spoke';
  nodes: DiagramNode[];
  edges?: DiagramEdge[];
}

export interface QuoteSpec {
  text: string;
  author: string;
  role?: string;
  source?: string;
}

export interface SlideSpec {
  id: string;
  archetype: ArchetypeId;
  transition?: TransitionType;
  background_variant?: BackgroundVariant;
  bleed_mark?: string;
  side_note?: string;
  overlap_note?: OverlapNoteSpec;
  vertical_title?: boolean;
  seal_text?: string;
  eyebrow?: string;
  eyebrow_morph_id?: string;
  title?: string;
  title_morph_id?: string;
  subtitle?: string;
  subtitle_morph_id?: string;
  container_morph_id?: string;
  hero_metric?: HeroMetric;
  items?: SlideItem[];
  media?: MediaAsset;
  chart?: ChartSpec;
  quadrant?: QuadrantSpec;
  table?: TableSpec;
  formula_block?: FormulaBlockSpec;
  code_block?: CodeBlockSpec;
  diagram?: DiagramSpec;
  quote?: QuoteSpec;
  /** evidence-figure 版式的主体：渲染图 / 数据图 / 视频 */
  figure?: FigureSpec;
  /** 本页数据的统一出处（会自动并入页脚“数据来源”） */
  data_source?: string;
  data_status?: DataStatus;
  footnote?: string;
  custom_svg?: string;
  notes?: string;
}

export interface DeckMetadata {
  title: string;
  subtitle?: string;
  author?: string;
  date?: string;
  brand_mark?: string;
  style_id: StyleId;
  playbook_id?: PlaybookId;
  locale?: 'zh-CN' | 'en-US';
  accent_override?: string;
  /** 自定义配色 / 字体覆盖（例如从 UI UX Pro Max 导入的色板与字体搭配），在基准 style_id 上局部替换 */
  theme_override?: ThemeOverride;
  show_slide_numbers?: boolean;
  /**
   * 严格数据模式：数字类内容缺出处 / 标 to-verify 时由 warning 升级为 error。
   * playbook_id 为 innovation-competition 时默认开启。
   */
  strict_data?: boolean;
}

export interface ThemeOverride {
  name?: string;
  palette?: Partial<StylePack['palette']>;
  typography?: Partial<
    Pick<
      StylePack['typography'],
      | 'font_display'
      | 'font_body'
      | 'font_mono'
      | 'pptx_font_title'
      | 'pptx_font_body'
      | 'pptx_font_mono'
      | 'display_weight'
      | 'display_tracking'
      | 'body_line_height'
    >
  >;
}

export interface SlideDeckIR {
  version: '1.0' | '2.0' | '3.0';
  meta: DeckMetadata;
  slides: SlideSpec[];
}

export interface StylePack {
  id: StyleId;
  name: string;
  name_zh: string;
  category: 'dark' | 'light' | 'editorial' | 'specialized';
  mood_tags: string[];
  description: string;
  default_art_asset?: string;
  palette: {
    bg_primary: string;
    bg_secondary: string;
    bg_inverted: string;
    surface: string;
    surface_accent: string;
    surface_solid: string;
    text_primary: string;
    text_secondary: string;
    text_muted: string;
    text_on_inverted: string;
    accent: string;
    accent_secondary: string;
    accent_tertiary: string;
    border: string;
    border_solid: string;
    chart_palette: string[];
  };
  typography: {
    font_display: string;
    font_body: string;
    font_mono: string;
    pptx_font_title: string;
    pptx_font_body: string;
    pptx_font_mono: string;
    google_fonts_url?: string;
    display_weight: number;
    display_tracking: string;
    body_line_height: number;
  };
  surface_style: {
    radius_px: number;
    pptx_radius_ratio: number;
    blur_px: number;
    border_width_px: number;
    specular_rim: boolean;
    shadow_css: string;
    hard_offset_shadow?: string;
  };
  atmosphere: {
    pattern:
      | 'oled-radial-bloom'
      | 'aurora-mesh'
      | 'precision-grid'
      | 'editorial-paper'
      | 'swiss-crosshair'
      | 'oriental-wash'
      | 'brutal-halftone'
      | 'executive-clean'
      | 'academic-rule'
      | 'cyber-stage-beams'
      | 'warm-grain'
      | 'bauhaus-blueprint';
    noise_opacity: number;
    default_motif: ArtMotifType;
  };
  motion: {
    easing: string;
    duration_ms: number;
  };
  decor?: {
    show_crosshairs?: boolean;
    show_side_note?: boolean;
    allow_bleed_mark?: boolean;
    show_oriental_seal?: boolean;
  };
}

export interface PlaybookStep {
  step: number;
  phase_name: string;
  narrative_goal: string;
  energy_level: 'low-breath' | 'medium-build' | 'high-dense' | 'peak-anchor';
  recommended_archetypes: ArchetypeId[];
  morph_tip?: string;
}

export interface ThemePlaybook {
  id: PlaybookId;
  name: string;
  name_zh: string;
  scenario: string;
  recommended_styles: StyleId[];
  ideal_slide_count: [number, number];
  story_arc_summary: string;
  steps: PlaybookStep[];
}
