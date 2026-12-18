/**
 * Artistic-PPT <-> PPT-Master 跨语言桥接封装层
 * 提供环境探测、文档转 Markdown、OPC 交付体检、TTS 语音旁白+动画+音效+转场增强、
 * PowerPoint COM 1080p 视频导出以及 AI 生图/免费图库检索能力。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface PptMasterEnv {
  rootDir: string;
  scriptsDir: string;
  skillMdPath: string;
  bridgeScriptPath: string;
  pythonExecutable: string;
  pythonArgsPrefix: string[];
  pythonSource: 'env' | 'venv-win' | 'venv-posix' | 'system';
}

export interface IngestDocumentOptions {
  type?: 'auto' | 'pdf' | 'doc' | 'excel' | 'pptx' | 'web' | 'markdown' | 'text';
  images?: 'all' | 'filtered' | 'none';
  noImages?: boolean;
  renderVectorFigures?: boolean;
  force?: boolean;
  pptMasterRoot?: string;
  extraArgs?: string[];
}

export interface IngestMarkdownResult {
  input: string;
  markdownPath: string;
  assetDir: string;
  imageManifest: string;
  conversionProfile: string;
  converter: string;
  conversionType: string;
  warnings: string[];
}

export interface PptxDeliveryIssue {
  code: string;
  message: string;
  [key: string]: unknown;
}

export interface PptxDeliveryCheckReport {
  schema: string;
  status: 'passed' | 'passed-with-advisories' | 'failed';
  file: {
    path: string;
    bytes: number | null;
  };
  package: {
    zip_integrity: string;
    corrupt_member: string | null;
    duplicate_parts: string[];
    canonical_part_collisions: string[][];
    parts: Record<string, number>;
    relationships: {
      problems: string[];
    };
  };
  slides: {
    count: number;
    hidden_count: number;
    hidden: Array<{ index: number; part: string }>;
  };
  fonts: {
    theme: Record<string, unknown>;
    declared: Record<string, Array<{ value: string; count: number }>>;
    embedded_parts: Array<Record<string, unknown>>;
    portability_advisory_faces: string[];
  };
  media: {
    embedded_count: number;
    external_count: number;
    embedded: Array<Record<string, unknown>>;
    external: Array<Record<string, unknown>>;
    uncompressed_bytes: number;
    archive_compressed_bytes: number;
    share_of_archive: number;
    share_of_uncompressed_parts: number;
    top_contributors: Array<Record<string, unknown>>;
  };
  motion: {
    transitions: {
      carrier_slide_count: number;
      visual_effect_slide_count: number;
      timed_advance_slide_count: number;
      carrier_slides: number[];
      visual_effect_slides: number[];
      timed_advance_slides: number[];
      effects: Record<string, number>;
    };
    object_animations: {
      timing_slide_count: number;
      object_animation_slide_count: number;
      audio_timing_slide_count: number;
      timing_slides: number[];
      object_animation_slides: number[];
      audio_timing_slides: number[];
    };
  };
  errors: PptxDeliveryIssue[];
  advisories: PptxDeliveryIssue[];
}

export type TtsProvider =
  | 'edge'
  | 'minimax'
  | 'qwen'
  | 'cosyvoice'
  | 'elevenlabs'
  | 'openai';

export type AnimationTriggerMode = 'with-previous' | 'after-previous' | 'on-click';

export interface EnhancePptxOptions {
  pptxPath: string;
  outputPath?: string;
  irPath?: string;
  notesDir?: string;
  audioDir?: string;
  voice?: string;
  voiceId?: string;
  provider?: TtsProvider;
  rate?: string;
  pitch?: string;
  volume?: string;
  padding?: number;
  autoAdvance?: number;
  transition?: string;
  transitionDuration?: number;
  animate?: string;
  animateDuration?: number;
  animateTrigger?: AnimationTriggerMode;
  sound?: string;
  kiosk?: boolean;
  keepTemp?: boolean;
  skipCheck?: boolean;
  pptMasterRoot?: string;
}

export interface EnhanceSlideSummary {
  slide: number;
  part: string;
  narrated: boolean;
  audioDurationSec: number | null;
  advanceAfterSec: number | null;
  transitionEffect: string | null;
  animatedShapes: number;
}

export interface EnhancePptxResult {
  ok: boolean;
  pptMasterRoot: string;
  inputPptx: string;
  outputPptx: string;
  slideCount: number;
  narratedSlides: number[];
  animatedSlides: number[];
  preservedMorphSlides: number[];
  provider: string;
  voice: string;
  transition: string;
  animate: string;
  sound: string | null;
  kiosk: boolean;
  useTimings: boolean;
  slides: EnhanceSlideSummary[];
  deliveryCheck: {
    status: string;
    errors: PptxDeliveryIssue[];
    advisoriesCount: number;
    motion: PptxDeliveryCheckReport['motion'];
  } | null;
  tempDir?: string;
}

export interface ExportVideoOptions {
  resolution?: number;
  fps?: number;
  quality?: number;
  defaultSlideDuration?: number;
  timeout?: number;
  force?: boolean;
  pptMasterRoot?: string;
}

export interface ExportVideoResult {
  pptxPath: string;
  videoPath: string;
  resolution: number;
  fps: number;
  quality: number;
}

export interface GenerateImageOptions {
  mode: 'generate';
  prompt?: string;
  aspectRatio?: string;
  imageSize?: '512px' | '1K' | '2K' | '4K';
  outputDir?: string;
  filename?: string;
  model?: string;
  backend?: string;
  referenceImage?: string;
  manifestPath?: string;
  concurrency?: number;
  pptMasterRoot?: string;
}

export interface SearchImageOptions {
  mode: 'search';
  query?: string;
  queryVariants?: string[];
  filename?: string;
  outputDir?: string;
  provider?: 'openverse' | 'wikimedia' | 'pexels' | 'pixabay';
  orientation?: 'any' | 'landscape' | 'portrait' | 'square';
  purpose?: string;
  slide?: string;
  strictNoAttribution?: boolean;
  minWidth?: number;
  minHeight?: number;
  requireTerms?: string[];
  manifestPath?: string;
  batchManifestPath?: string;
  saveCandidates?: boolean;
  maxCandidates?: number;
  candidatePage?: number;
  promoteCandidate?: string;
  fromUrl?: string;
  concurrency?: number;
  pptMasterRoot?: string;
}

export type GenerateOrSearchImageOptions = GenerateImageOptions | SearchImageOptions;

export interface ImageActionResult {
  mode: 'generate' | 'search';
  outputDir: string;
  outputPath?: string;
  manifestPath?: string;
  stdout: string;
  stderr: string;
}

function getNewPptRepoRoot(): string {
  // src/bridge/ppt-master.ts 或 dist/bridge/ppt-master.js 均位于仓库根目录下两级
  const byModule = path.resolve(__dirname, '..', '..');
  if (fs.existsSync(path.join(byModule, 'package.json'))) {
    return byModule;
  }
  return process.cwd();
}

function probeSystemBinary(cmd: string): string | null {
  const locator = process.platform === 'win32' ? 'where' : 'which';
  try {
    const out = execFileSync(locator, [cmd], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    });
    const first = out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find(Boolean);
    return first && fs.existsSync(first) ? first : null;
  } catch {
    return null;
  }
}

function resolvePythonRuntime(
  pptMasterRoot: string
): Pick<PptMasterEnv, 'pythonExecutable' | 'pythonArgsPrefix' | 'pythonSource'> {
  const envPy = process.env.PPT_MASTER_PYTHON?.trim();
  if (envPy) {
    if (!fs.existsSync(envPy) && !probeSystemBinary(envPy)) {
      throw new Error(
        `环境变量 PPT_MASTER_PYTHON 指向的解释器不存在或不可执行: ${envPy}`
      );
    }
    return { pythonExecutable: envPy, pythonArgsPrefix: [], pythonSource: 'env' };
  }

  const winVenv = path.join(pptMasterRoot, '.venv', 'Scripts', 'python.exe');
  if (fs.existsSync(winVenv)) {
    return { pythonExecutable: winVenv, pythonArgsPrefix: [], pythonSource: 'venv-win' };
  }

  const posixVenv = path.join(pptMasterRoot, '.venv', 'bin', 'python');
  if (fs.existsSync(posixVenv)) {
    return { pythonExecutable: posixVenv, pythonArgsPrefix: [], pythonSource: 'venv-posix' };
  }

  if (process.platform === 'win32') {
    const sysPy = probeSystemBinary('python');
    if (sysPy) {
      return { pythonExecutable: sysPy, pythonArgsPrefix: [], pythonSource: 'system' };
    }
    const pyLauncher = probeSystemBinary('py');
    if (pyLauncher) {
      return { pythonExecutable: pyLauncher, pythonArgsPrefix: ['-3'], pythonSource: 'system' };
    }
  } else {
    const sysPy3 = probeSystemBinary('python3') || probeSystemBinary('python');
    if (sysPy3) {
      return { pythonExecutable: sysPy3, pythonArgsPrefix: [], pythonSource: 'system' };
    }
  }

  throw new Error(
    `未找到可用的 Python 解释器。请创建 ${pptMasterRoot} 下的 .venv 虚拟环境，` +
      `或设置 PPT_MASTER_PYTHON=/path/to/python。`
  );
}

/**
 * 解析 ppt-master 根目录、脚本目录及 Python 运行时环境
 */
export function resolvePptMasterEnv(explicitRoot?: string): PptMasterEnv {
  const repoRoot = getNewPptRepoRoot();
  const candidates = [
    explicitRoot?.trim(),
    process.env.PPT_MASTER_DIR?.trim(),
    path.resolve(repoRoot, '..', 'ppt-master'),
  ].filter(Boolean) as string[];

  const checked: string[] = [];
  let resolvedRoot: string | null = null;
  for (const cand of candidates) {
    const abs = path.resolve(cand);
    if (checked.includes(abs)) continue;
    checked.push(abs);
    const scriptsDir = path.join(abs, 'skills', 'ppt-master', 'scripts');
    const skillMd = path.join(abs, 'skills', 'ppt-master', 'SKILL.md');
    if (
      fs.existsSync(scriptsDir) &&
      fs.existsSync(skillMd) &&
      fs.existsSync(path.join(scriptsDir, 'pptx_delivery_check.py'))
    ) {
      resolvedRoot = abs;
      break;
    }
  }

  if (!resolvedRoot) {
    throw new Error(
      `未检测到可用的 ppt-master 安装目录（已检查: ${checked.join(', ')}）。\n` +
        `请按以下步骤之一配置：\n` +
        `  1. 克隆仓库到同级目录:\n` +
        `     git clone https://github.com/hugohe3/ppt-master ../ppt-master\n` +
        `  2. 或设置环境变量 PPT_MASTER_DIR=<ppt-master根目录>（及可选 PPT_MASTER_PYTHON=<python路径>）`
    );
  }

  const scriptsDir = path.join(resolvedRoot, 'skills', 'ppt-master', 'scripts');
  const skillMdPath = path.join(resolvedRoot, 'skills', 'ppt-master', 'SKILL.md');
  const bridgeScriptPath = path.join(repoRoot, 'scripts', 'ppt_master_bridge.py');
  if (!fs.existsSync(bridgeScriptPath)) {
    throw new Error(`未找到桥接脚本: ${bridgeScriptPath}`);
  }

  const py = resolvePythonRuntime(resolvedRoot);
  return {
    rootDir: resolvedRoot,
    scriptsDir,
    skillMdPath,
    bridgeScriptPath,
    ...py,
  };
}

interface PythonRunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

async function runPython(
  env: PptMasterEnv,
  scriptPath: string,
  args: string[],
  options?: { cwd?: string; timeoutMs?: number; extraEnv?: Record<string, string> }
): Promise<PythonRunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      env.pythonExecutable,
      [...env.pythonArgsPrefix, scriptPath, ...args],
      {
        cwd: options?.cwd || getNewPptRepoRoot(),
        env: {
          ...process.env,
          PYTHONIOENCODING: 'utf-8',
          PYTHONUTF8: '1',
          PPT_MASTER_DIR: env.rootDir,
          ...options?.extraEnv,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      }
    );

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let settled = false;
    let timer: NodeJS.Timeout | undefined;

    if (options?.timeoutMs && options.timeoutMs > 0) {
      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill('SIGTERM');
        reject(new Error(`Python 任务超时 (${options.timeoutMs} ms): ${path.basename(scriptPath)}`));
      }, options.timeoutMs);
    }

    child.stdout.on('data', (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => stderrChunks.push(chunk));

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      reject(new Error(`启动 Python 脚本失败 (${scriptPath}): ${err.message}`));
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve({
        exitCode: code ?? 1,
        stdout: Buffer.concat(stdoutChunks).toString('utf8'),
        stderr: Buffer.concat(stderrChunks).toString('utf8'),
      });
    });
  });
}

function parseLastJsonObject<T>(raw: string): T | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const lines = trimmed.split(/\r?\n/).reverse();
    for (const line of lines) {
      const s = line.trim();
      if (s.startsWith('{') && s.endsWith('}')) {
        try {
          return JSON.parse(s) as T;
        } catch {
          // keep scanning
        }
      }
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * 调用 ppt-master `source_to_md.py` 将 PDF / DOCX / XLSX / PPTX / URL 转为结构化 Markdown
 */
export async function ingestDocumentToMarkdown(
  input: string,
  outPath?: string,
  opts: IngestDocumentOptions = {}
): Promise<IngestMarkdownResult> {
  const env = resolvePptMasterEnv(opts.pptMasterRoot);
  const scriptPath = path.join(env.scriptsDir, 'source_to_md.py');
  const isHttpUrl = /^https?:\/\//i.test(input);
  const resolvedInput = isHttpUrl ? input : path.resolve(input);

  let resolvedOut = outPath ? path.resolve(outPath) : undefined;
  let backupOut: string | undefined;
  if (resolvedOut && opts.force && fs.existsSync(resolvedOut)) {
    if (isHttpUrl || resolvedOut !== resolvedInput) {
      backupOut = `${resolvedOut}.bak-${process.pid}-${Date.now()}`;
      fs.renameSync(resolvedOut, backupOut);
    }
  }

  const args: string[] = [resolvedInput];
  if (resolvedOut) args.push('-o', resolvedOut);
  if (opts.type) args.push('-t', opts.type);
  if (opts.images) args.push('--images', opts.images);
  if (opts.noImages) args.push('--no-images');
  if (opts.renderVectorFigures) args.push('--render-vector-figures');
  if (opts.extraArgs?.length) args.push(...opts.extraArgs);
  args.push('--json');

  let res: PythonRunResult;
  try {
    res = await runPython(env, scriptPath, args, { timeoutMs: 300_000 });
  } catch (err) {
    if (backupOut && resolvedOut && fs.existsSync(backupOut) && !fs.existsSync(resolvedOut)) {
      fs.renameSync(backupOut, resolvedOut);
    }
    throw err;
  }
  if (res.exitCode !== 0) {
    if (backupOut && resolvedOut && fs.existsSync(backupOut) && !fs.existsSync(resolvedOut)) {
      fs.renameSync(backupOut, resolvedOut);
    }
    throw new Error(
      `source_to_md.py 执行失败 (exit ${res.exitCode}):\n${res.stderr || res.stdout}`
    );
  }
  if (backupOut && fs.existsSync(backupOut)) {
    try {
      fs.unlinkSync(backupOut);
    } catch {
      /* ignore */
    }
  }

  const payload = parseLastJsonObject<{
    input: string;
    markdown: string;
    asset_dir?: string;
    image_manifest?: string;
    conversion_profile?: string;
    converter?: string;
    conversion_type?: string;
    warnings?: string[];
  }>(res.stdout);

  if (!payload || !payload.markdown) {
    throw new Error(`source_to_md.py 未返回有效 JSON 结果:\n${res.stdout}\n${res.stderr}`);
  }

  return {
    input: payload.input,
    markdownPath: payload.markdown,
    assetDir: payload.asset_dir || '',
    imageManifest: payload.image_manifest || '',
    conversionProfile: payload.conversion_profile || '',
    converter: payload.converter || 'source_to_md.py',
    conversionType: payload.conversion_type || 'unknown',
    warnings: payload.warnings || [],
  };
}

/**
 * 调用 ppt-master `pptx_delivery_check.py` 执行 OPC 包完整性、字体便携性、媒体与动效交付体检
 */
export async function checkPptxDelivery(
  pptxPath: string,
  opts: { pptMasterRoot?: string } = {}
): Promise<PptxDeliveryCheckReport> {
  const absPptx = path.resolve(pptxPath);
  if (!fs.existsSync(absPptx)) {
    throw new Error(`待检测的 PPTX 文件不存在: ${absPptx}`);
  }
  const env = resolvePptMasterEnv(opts.pptMasterRoot);
  const scriptPath = path.join(env.scriptsDir, 'pptx_delivery_check.py');

  const res = await runPython(env, scriptPath, [absPptx], { timeoutMs: 120_000 });
  const parsed = parseLastJsonObject<PptxDeliveryCheckReport>(res.stdout);
  if (parsed && parsed.schema === 'ppt-master.pptx-delivery-check.v1') {
    return parsed;
  }

  throw new Error(
    `pptx_delivery_check.py 返回异常 (exit ${res.exitCode}):\n${res.stderr || res.stdout}`
  );
}

/**
 * 调用 `scripts/ppt_master_bridge.py narrate` 为 PPTX 合成语音旁白、动画、转场音效与自动翻页
 */
export async function enhancePptxWithPptMaster(
  opts: EnhancePptxOptions
): Promise<EnhancePptxResult> {
  const absPptx = path.resolve(opts.pptxPath);
  if (!fs.existsSync(absPptx)) {
    throw new Error(`输入 PPTX 文件不存在: ${absPptx}`);
  }

  const env = resolvePptMasterEnv(opts.pptMasterRoot);
  const args: string[] = [
    'narrate',
    '--ppt-master-root',
    env.rootDir,
    '--pptx',
    absPptx,
  ];
  if (opts.outputPath) args.push('-o', path.resolve(opts.outputPath));
  if (opts.irPath) args.push('--ir', path.resolve(opts.irPath));
  if (opts.notesDir) args.push('--notes-dir', path.resolve(opts.notesDir));
  if (opts.audioDir) args.push('--audio-dir', path.resolve(opts.audioDir));
  if (opts.voice) args.push('--voice', opts.voice);
  if (opts.voiceId) args.push('--voice-id', opts.voiceId);
  if (opts.provider) args.push('--provider', opts.provider);
  if (opts.rate) args.push(`--rate=${opts.rate}`);
  if (opts.pitch) args.push(`--pitch=${opts.pitch}`);
  if (opts.volume) args.push(`--volume=${opts.volume}`);
  if (opts.padding !== undefined) args.push('--padding', String(opts.padding));
  if (opts.autoAdvance !== undefined) args.push('--auto-advance', String(opts.autoAdvance));
  if (opts.transition) args.push('--transition', opts.transition);
  if (opts.transitionDuration !== undefined) {
    args.push('--transition-duration', String(opts.transitionDuration));
  }
  if (opts.animate) args.push('--animate', opts.animate);
  if (opts.animateDuration !== undefined) {
    args.push('--animate-duration', String(opts.animateDuration));
  }
  if (opts.animateTrigger) args.push('--animate-trigger', opts.animateTrigger);
  if (opts.sound) args.push('--sound', opts.sound);
  if (opts.kiosk) args.push('--kiosk');
  if (opts.keepTemp) args.push('--keep-temp');
  if (opts.skipCheck) args.push('--skip-check');

  const res = await runPython(env, env.bridgeScriptPath, args, {
    timeoutMs: 600_000,
  });
  if (res.exitCode !== 0) {
    const errJson = parseLastJsonObject<{ error?: string }>(res.stderr);
    const detail = errJson?.error || res.stderr || res.stdout;
    throw new Error(`ppt_master_bridge.py 执行失败 (exit ${res.exitCode}): ${detail}`);
  }

  const parsed = parseLastJsonObject<EnhancePptxResult>(res.stdout);
  if (!parsed || !parsed.ok) {
    throw new Error(`ppt_master_bridge.py 未返回有效 JSON 结果:\n${res.stdout}\n${res.stderr}`);
  }
  return parsed;
}

/**
 * 检测本机是否具备 Windows PowerPoint COM 1080p 视频导出能力
 */
export async function checkPowerPointVideoAvailable(
  pptMasterRoot?: string
): Promise<{ available: boolean; message: string }> {
  const env = resolvePptMasterEnv(pptMasterRoot);
  const scriptPath = path.join(env.scriptsDir, 'powerpoint_video.py');
  const res = await runPython(env, scriptPath, ['--check'], { timeoutMs: 65_000 });
  return {
    available: res.exitCode === 0,
    message: (res.stdout || res.stderr).trim(),
  };
}

/**
 * 调用 ppt-master `powerpoint_video.py` 通过 PowerPoint COM 原生编码导出 MP4/WMV 视频
 */
export async function exportPptxToVideo(
  pptxPath: string,
  outMp4Path?: string,
  opts: ExportVideoOptions = {}
): Promise<ExportVideoResult> {
  const absPptx = path.resolve(pptxPath);
  if (!fs.existsSync(absPptx)) {
    throw new Error(`待导出视频的 PPTX 文件不存在: ${absPptx}`);
  }

  const resolution = opts.resolution ?? 1080;
  const fps = opts.fps ?? 30;
  const quality = opts.quality ?? 85;
  const defaultSlideDuration = opts.defaultSlideDuration ?? 5;
  const timeoutSec = opts.timeout ?? 7200;
  const force = opts.force ?? true;

  const targetOut = outMp4Path
    ? path.resolve(outMp4Path)
    : absPptx.replace(/\.pptx$/i, '.mp4');

  const env = resolvePptMasterEnv(opts.pptMasterRoot);
  const scriptPath = path.join(env.scriptsDir, 'powerpoint_video.py');
  const args: string[] = [
    absPptx,
    '-o',
    targetOut,
    '--resolution',
    String(resolution),
    '--fps',
    String(fps),
    '--quality',
    String(quality),
    '--default-slide-duration',
    String(defaultSlideDuration),
    '--timeout',
    String(timeoutSec),
  ];
  if (force) args.push('--force');

  const res = await runPython(env, scriptPath, args, {
    timeoutMs: (timeoutSec + 60) * 1000,
  });
  if (res.exitCode !== 0) {
    throw new Error(
      `PowerPoint 视频导出失败 (exit ${res.exitCode}):\n${res.stderr || res.stdout}`
    );
  }

  const reportedPath = res.stdout
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .pop();
  const finalVideoPath = reportedPath && fs.existsSync(reportedPath) ? reportedPath : targetOut;
  if (!fs.existsSync(finalVideoPath)) {
    throw new Error(`powerpoint_video.py 返回成功但未找到输出视频文件: ${finalVideoPath}`);
  }

  return {
    pptxPath: absPptx,
    videoPath: finalVideoPath,
    resolution,
    fps,
    quality,
  };
}

/**
 * 统一封装 ppt-master `image_gen.py`（AI 生图）与 `image_search.py`（免版权图库检索）
 */
export async function generateOrSearchImage(
  opts: GenerateOrSearchImageOptions
): Promise<ImageActionResult> {
  const env = resolvePptMasterEnv(opts.pptMasterRoot);

  if (opts.mode === 'generate') {
    const scriptPath = path.join(env.scriptsDir, 'image_gen.py');
    const outDir = path.resolve(opts.outputDir || process.cwd());
    const args: string[] = [];

    if (opts.manifestPath) {
      args.push('--manifest', path.resolve(opts.manifestPath));
      if (opts.concurrency !== undefined) {
        args.push('--concurrency', String(opts.concurrency));
      }
    } else {
      if (!opts.prompt) {
        throw new Error('image_gen.py 单图生成模式必须提供 prompt');
      }
      args.push(opts.prompt);
      if (opts.aspectRatio) args.push('--aspect_ratio', opts.aspectRatio);
      if (opts.imageSize) args.push('--image_size', opts.imageSize);
      args.push('-o', outDir);
      if (opts.filename) args.push('--filename', opts.filename);
      if (opts.model) args.push('--model', opts.model);
      if (opts.backend) args.push('--backend', opts.backend);
      if (opts.referenceImage) {
        args.push('--reference-image', path.resolve(opts.referenceImage));
      }
    }

    const res = await runPython(env, scriptPath, args, { timeoutMs: 300_000 });
    if (res.exitCode !== 0) {
      throw new Error(
        `image_gen.py 执行失败 (exit ${res.exitCode}):\n${res.stderr || res.stdout}`
      );
    }

    let outputPath: string | undefined;
    if (opts.filename) {
      const candidates = [
        path.join(outDir, opts.filename),
        path.join(outDir, `${opts.filename}.png`),
        path.join(outDir, `${opts.filename}.jpg`),
        path.join(outDir, `${opts.filename}.webp`),
      ];
      outputPath = candidates.find((p) => fs.existsSync(p));
    }

    return {
      mode: 'generate',
      outputDir: opts.manifestPath ? path.dirname(path.resolve(opts.manifestPath)) : outDir,
      outputPath,
      manifestPath: opts.manifestPath ? path.resolve(opts.manifestPath) : undefined,
      stdout: res.stdout,
      stderr: res.stderr,
    };
  }

  // mode === 'search'
  const scriptPath = path.join(env.scriptsDir, 'image_search.py');
  const outDir = path.resolve(opts.outputDir || process.cwd());
  const args: string[] = [];

  if (opts.batchManifestPath) {
    args.push('--batch', path.resolve(opts.batchManifestPath));
  } else if (opts.promoteCandidate) {
    args.push('--promote', opts.promoteCandidate);
  } else if (opts.fromUrl) {
    args.push('--from-url', opts.fromUrl);
  } else if (opts.query) {
    args.push(opts.query);
  } else {
    throw new Error('image_search.py 必须提供 query、batchManifestPath、promoteCandidate 或 fromUrl');
  }

  if (opts.queryVariants?.length) {
    for (const qv of opts.queryVariants) args.push('--query-variant', qv);
  }
  if (opts.filename) args.push('--filename', opts.filename);
  args.push('-o', outDir);
  if (opts.provider) args.push('--provider', opts.provider);
  if (opts.orientation) args.push('--orientation', opts.orientation);
  if (opts.purpose) args.push('--purpose', opts.purpose);
  if (opts.slide) args.push('--slide', opts.slide);
  if (opts.strictNoAttribution) args.push('--strict-no-attribution');
  if (opts.minWidth !== undefined) args.push('--min-width', String(opts.minWidth));
  if (opts.minHeight !== undefined) args.push('--min-height', String(opts.minHeight));
  if (opts.requireTerms?.length) {
    for (const term of opts.requireTerms) args.push('--require-terms', term);
  }
  if (opts.manifestPath) args.push('--manifest', path.resolve(opts.manifestPath));
  if (opts.saveCandidates) args.push('--save-candidates');
  if (opts.maxCandidates !== undefined) {
    args.push('--max-candidates', String(opts.maxCandidates));
  }
  if (opts.candidatePage !== undefined) {
    args.push('--candidate-page', String(opts.candidatePage));
  }
  if (opts.concurrency !== undefined) {
    args.push('--concurrency', String(opts.concurrency));
  }

  const res = await runPython(env, scriptPath, args, { timeoutMs: 180_000 });
  if (res.exitCode !== 0) {
    throw new Error(
      `image_search.py 执行失败 (exit ${res.exitCode}):\n${res.stderr || res.stdout}`
    );
  }

  const manifestFile = opts.manifestPath
    ? path.resolve(opts.manifestPath)
    : path.join(outDir, 'image_sources.json');
  const expectedFile = opts.filename ? path.join(outDir, opts.filename) : undefined;

  return {
    mode: 'search',
    outputDir: outDir,
    outputPath: expectedFile && fs.existsSync(expectedFile) ? expectedFile : undefined,
    manifestPath: fs.existsSync(manifestFile) ? manifestFile : undefined,
    stdout: res.stdout,
    stderr: res.stderr,
  };
}
