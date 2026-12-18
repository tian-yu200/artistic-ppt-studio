/**
 * Artistic-PPT 命令行工具 (跨 Agent / 跨语言通用 CLI 接口)
 *
 * 用法示例：
 *   node dist/cli.js compile deck.ir.json --out-dir ./out --name keynote
 *   node dist/cli.js lint deck.ir.json
 *   node dist/cli.js preview-styles --title "AI Spatial OS" --all --out-dir ./previews
 *   node dist/cli.js list-assets
 *   node dist/cli.js ingest report.pdf -o report.md
 *   node dist/cli.js check-pptx presentation.pptx
 *   node dist/cli.js narrate presentation.pptx --ir deck.ir.json --animate auto --mp4 out.mp4
 *   node dist/cli.js export-video presentation.pptx -o out.mp4 --resolution 1080
 */
import path from 'node:path';
import fs from 'node:fs';
import {
  ALL_PLAYBOOKS,
  ALL_STYLE_PACKS,
  auditPptxOpenXmlDefects,
  buildArtisticPresentation,
  checkPowerPointVideoAvailable,
  checkPptxDelivery,
  closeBrowserPool,
  enhancePptxWithPptMaster,
  exportPptxToVideo,
  generateDeckArtPrompts,
  generateStyleDiscoveryPreview,
  getStylePack,
  ingestDocumentToMarkdown,
  isStrictData,
  lintAndAutoHealDeck,
  listBundledIcons,
  polishPptx,
  renderNumberChecklistMarkdown,
  type AnimationTriggerMode,
  type PptxDefectReport,
  type PptxDeliveryCheckReport,
  type StyleId,
  type TtsProvider,
} from './index.js';
import { applyThemeFileToDeck, readIrFile } from './utils/ir-input.js';

const CLI_VERSION: string = (() => {
  try {
    const pkg = JSON.parse(
      fs.readFileSync(new URL('../package.json', import.meta.url), 'utf-8')
    );
    return pkg.version || '3.2.0';
  } catch {
    return '3.2.0';
  }
})();

function getArg(args: string[], ...flags: string[]): string | undefined {
  for (const flag of flags) {
    const prefix = `${flag}=`;
    const eqArg = args.find((a) => a.startsWith(prefix));
    if (eqArg !== undefined) return eqArg.slice(prefix.length);
    const idx = args.indexOf(flag);
    if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  }
  return undefined;
}

function getNumArg(args: string[], ...flags: string[]): number | undefined {
  const raw = getArg(args, ...flags);
  if (raw === undefined) return undefined;
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    throw new Error(`参数 ${flags[0]} 需要有效数字，收到: ${raw}`);
  }
  return num;
}

function printDualCheckReport(
  openXml: PptxDefectReport,
  delivery: PptxDeliveryCheckReport
): void {
  console.log('=== 双引擎 PPTX 质检与交付体检报告 ===');
  console.log(
    `[Engine 1: Artistic-PPT OpenXML] passed=${openXml.passed} | slides=${openXml.slideCount}, charts=${openXml.chartCount}, OMML=${openXml.ommlFormulaCount}, custGeom=${openXml.custGeomCount}`
  );
  console.log(
    `  - U+2060泄漏=${openXml.leakedWordJoinerCount}, line:{width:0}黑框=${openXml.zeroWidthBlackLineCount}, 假三线表竖线=${openXml.fakeTableVertBorderCount}, OMML重影冲突=${openXml.ommlAlternateContentConflictCount}, 裸General图表=${openXml.bareGeneralChartCount}, 重复serIdx=${openXml.duplicateSeriesIdxCount}, 重复对象ID=${openXml.duplicateShapeIdCount}`
  );
  for (const d of openXml.details) {
    if (d.startsWith('[DEFECT]')) console.log(`  ${d}`);
  }

  const transEffects = Object.entries(delivery.motion.transitions.effects)
    .map(([k, v]) => `${k}:${v}`)
    .join(', ');
  console.log(
    `[Engine 2: PPT-Master OPC Delivery] status=${delivery.status} | zip=${delivery.package.zip_integrity} | slides=${delivery.slides.count} (hidden=${delivery.slides.hidden_count}) | media=${delivery.media.embedded_count} (external=${delivery.media.external_count})`
  );
  console.log(
    `  - 转场页=${delivery.motion.transitions.visual_effect_slide_count} [${transEffects || 'none'}], 自动计时页=${delivery.motion.transitions.timed_advance_slide_count}, 对象动画页=${delivery.motion.object_animations.object_animation_slide_count}, 旁白音频页=${delivery.motion.object_animations.audio_timing_slide_count}`
  );
  if (delivery.errors.length > 0) {
    console.log(`  - [ERRORS (${delivery.errors.length})]:`);
    for (const err of delivery.errors) {
      console.log(`    * (${err.code}) ${err.message}`);
    }
  }
  if (delivery.advisories.length > 0) {
    console.log(`  - [ADVISORIES (${delivery.advisories.length})]:`);
    for (const adv of delivery.advisories) {
      console.log(`    * (${adv.code}) ${adv.message}`);
    }
  }
}

function printHelp(): void {
  console.log(`Artistic-PPT Universal CLI v${CLI_VERSION}
可用命令:
  compile <file.ir.json> [--out-dir <dir>] [--name <basename>] [--theme <theme.json>] [--html-only] [--pptx-only] [--no-contact-sheet]
                         [--no-data-gate] [--numbers-checklist]
                         [--deliver-check] [--narrate] [--export-video]
                         [--voice <voice>] [--provider <edge|minimax|qwen|cosyvoice|elevenlabs|openai>]
                         [--animate <auto|mixed|entrance_fade|none>] [--transition <effect>] [--sound <id|wav>] [--kiosk] [--mp4 <out.mp4>]
  lint <file.ir.json> [--theme <theme.json>] [--fast] [--no-data-gate]
  audit-numbers <file.ir.json> [-o <numbers-checklist.md>]   导出逐项数字论断与数据点的人工复核清单
  polish-pptx <file.pptx> [--ir <deck.ir.json> | --style <style_id>] [--theme <theme.json>] [--fix-fonts] [--allow-font <a,b>] [--min-font <pt>] [-o <out.pptx>] [--json]
                         交付前终检：字体统一、小字、用色盘点、越界、图片替代文本（iSlide 式终检）
  preview-styles [--title <str>] [--subtitle <str>] [--query <str>] [--all] [--out-dir <dir>]
  art-prompts <file.ir.json>
  list-assets [--icons [keyword]]

PPT-Master 桥接能力命令（可选扩展）:
  ingest <source> [-o <out.md>] [--type <auto|pdf|doc|excel|pptx|web|markdown|text>] [--images <all|filtered|none>] [--no-images] [--render-vector-figures] [--force]
  check-pptx <file.pptx> [--json]
  narrate <file.pptx> [--ir <deck.ir.json>] [--notes-dir <dir>] [-o <out.pptx>]
                      [--voice <voice>] [--voice-id <id>] [--provider <edge|minimax|qwen|cosyvoice|elevenlabs|openai>]
                      [--padding <sec>] [--auto-advance <sec>] [--transition <effect>] [--animate <effect>]
                      [--animate-trigger <with-previous|after-previous|on-click>] [--sound <sound_id|wav>] [--kiosk]
                      [--mp4 <out.mp4>] [--resolution <1080>] [--keep-temp]
  export-video <file.pptx> [-o <out.mp4>] [--resolution 1080] [--fps 30] [--quality 85] [--default-slide-duration 5] [--check]

通用选项:
  --ppt-master-root <path>   显式指定 ppt-master 仓库根目录（默认读取 PPT_MASTER_DIR 或探测同级 ../ppt-master）`);
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0] || 'help';

  try {
    if (cmd === 'help' || args.includes('--help') || args.includes('-h')) {
      printHelp();
      return;
    }

    if (cmd === 'compile') {
      const irFile = args[1];
      if (!irFile || irFile.startsWith('--')) {
        throw new Error('请指定输入的 SlideDeck IR JSON 文件路径，例如: artistic-ppt compile deck.ir.json');
      }
      const rawJson = readIrFile(irFile);
      const themeFile = getArg(args, '--theme');
      if (themeFile) applyThemeFileToDeck(rawJson, themeFile);
      const outDir = path.resolve(
        getArg(args, '--out-dir') || path.dirname(path.resolve(irFile))
      );
      const baseName =
        getArg(args, '--name') ||
        path.basename(irFile).replace(/(\.ir)?\.json$/i, '');
      const htmlOnly = args.includes('--html-only');
      const pptxOnly = args.includes('--pptx-only');
      const noSheet = args.includes('--no-contact-sheet');
      const doDeliverCheck = args.includes('--deliver-check');
      const doNarrate = args.includes('--narrate');
      const doExportVideo = args.includes('--export-video') || getArg(args, '--mp4') !== undefined;
      const pptMasterRoot = getArg(args, '--ppt-master-root');

      if (htmlOnly && (doDeliverCheck || doNarrate || doExportVideo)) {
        throw new Error('--html-only 不会生成 PPTX，无法与 --deliver-check / --narrate / --export-video 同时使用');
      }

      console.log(`[Artistic-PPT] 正在编译: ${irFile} (Style: ${rawJson.meta?.style_id})`);
      const res = await buildArtisticPresentation({
        inputIr: rawJson,
        outDir,
        baseName,
        emitHtml: !pptxOnly,
        emitPptx: !htmlOnly,
        emitContactSheet: !noSheet && !pptxOnly,
      });

      console.log(
        `[Lint & Auto-Heal] 记录数: ${res.lint.issues.length}, 残余溢出: ${res.lint.overflowsRemaining}, 残余碰撞: ${res.lint.collisionsRemaining}`
      );
      for (const iss of res.lint.issues) {
        console.log(`  - [${iss.level.toUpperCase()}] (${iss.code}) ${iss.message}`);
      }

      if (isStrictData(res.lint.healedDeck) || args.includes('--numbers-checklist')) {
        const checklistPath = path.join(outDir, `${baseName}.numbers-checklist.md`);
        fs.writeFileSync(checklistPath, renderNumberChecklistMarkdown(res.lint.healedDeck), 'utf-8');
        console.log(`[Numbers] 逐数字人工复核清单: ${checklistPath}`);
      }
      if (res.htmlPath) console.log(`[HTML] 已生成 (100% 纯离线单文件): ${res.htmlPath}`);
      if (res.pptxResult) {
        const a = res.pptxResult.audit;
        console.log(
          `[PPTX] 已生成: ${res.pptxResult.pptxPath} | 页数=${a.slideCount}, 原生图表=${a.nativeChartsCount}, 原生形状=${a.nativeShapesCount}, 原生公式(OMML)=${a.nativeOmmlCount}, 矢量路径=${a.nativeCustGeomCount}, 动态画窗=${a.dynamicArtPortalsCount}, 原生文本=${a.nativeTextNodesCount}, 原生表=${a.nativeTablesCount}, p159:morph=[${a.morphSlidesInjected.join(',')}]`
        );
      }
      if (res.contactSheetFiles?.length) {
        console.log(`[Visual QA] 审片图已生成: ${res.contactSheetFiles[0]}`);
      }

      // 数据 / 证据图门禁：保留本地草稿产物与复核清单便于修订，但立即阻断后续配音/体检/视频外发步骤并以非 0 退出
      const gateErrors = res.lint.issues.filter(
        (iss) => iss.level === 'error' && /^(DATA_|FIGURE_)/.test(iss.code)
      );
      if (gateErrors.length > 0 && !args.includes('--no-data-gate')) {
        console.log(
          `[Data Gate] 未通过：${gateErrors.length} 项数据/证据图问题必须在交付前处理（已阻断后续旁白合成与视频导出；临时放行请加 --no-data-gate）。`
        );
        process.exitCode = 1;
        return;
      }

      let activePptxPath = res.pptxResult?.pptxPath;
      if (doNarrate && activePptxPath) {
        const narrateOut =
          getArg(args, '--narrate-out') ||
          path.join(outDir, `${baseName}.narrated.pptx`);
        const enhanced = await enhancePptxWithPptMaster({
          pptxPath: activePptxPath,
          outputPath: narrateOut,
          irPath: path.resolve(irFile),
          voice: getArg(args, '--voice'),
          voiceId: getArg(args, '--voice-id'),
          provider: getArg(args, '--provider') as TtsProvider | undefined,
          rate: getArg(args, '--rate'),
          pitch: getArg(args, '--pitch'),
          volume: getArg(args, '--volume'),
          padding: getNumArg(args, '--padding'),
          autoAdvance: getNumArg(args, '--auto-advance'),
          transition: getArg(args, '--transition'),
          transitionDuration: getNumArg(args, '--transition-duration'),
          animate: getArg(args, '--animate'),
          animateDuration: getNumArg(args, '--animate-duration'),
          animateTrigger: getArg(args, '--animate-trigger') as AnimationTriggerMode | undefined,
          sound: getArg(args, '--sound'),
          kiosk: args.includes('--kiosk'),
          keepTemp: args.includes('--keep-temp'),
          pptMasterRoot,
        });
        activePptxPath = enhanced.outputPptx;
        console.log(
          `[Narrate/Enhance] 已生成: ${enhanced.outputPptx} | 旁白页=[${enhanced.narratedSlides.join(',')}], 动画页=[${enhanced.animatedSlides.join(',')}], 保留Morph=[${enhanced.preservedMorphSlides.join(',')}]`
        );
      }

      if (doDeliverCheck && activePptxPath) {
        const [openXml, delivery] = await Promise.all([
          auditPptxOpenXmlDefects(activePptxPath),
          checkPptxDelivery(activePptxPath, { pptMasterRoot }),
        ]);
        printDualCheckReport(openXml, delivery);
        if (!openXml.passed || delivery.status === 'failed') {
          process.exitCode = 1;
        }
      }

      if (doExportVideo && activePptxPath) {
        const mp4Out = getArg(args, '--mp4') || path.join(outDir, `${baseName}.mp4`);
        const video = await exportPptxToVideo(activePptxPath, mp4Out, {
          resolution: getNumArg(args, '--resolution'),
          fps: getNumArg(args, '--fps'),
          quality: getNumArg(args, '--quality'),
          defaultSlideDuration: getNumArg(args, '--default-slide-duration'),
          timeout: getNumArg(args, '--timeout'),
          pptMasterRoot,
        });
        console.log(
          `[Video] 已导出 (${video.resolution}p @ ${video.fps}fps): ${video.videoPath}`
        );
      }
      return;
    }

    if (cmd === 'lint') {
      const irFile = args[1];
      if (!irFile) throw new Error('请指定 IR JSON 文件路径');
      const rawJson = readIrFile(irFile);
      const themeFile = getArg(args, '--theme');
      if (themeFile) applyThemeFileToDeck(rawJson, themeFile);
      const res = await lintAndAutoHealDeck(rawJson, !args.includes('--fast'));
      const noDataGate = args.includes('--no-data-gate');
      const blockingErrors = res.issues.filter(
        (iss) => iss.level === 'error' && (!noDataGate || !/^(DATA_|FIGURE_)/.test(iss.code))
      );
      console.log(JSON.stringify({
        validSchema: res.validSchema,
        overflowsRemaining: res.overflowsRemaining,
        collisionsRemaining: res.collisionsRemaining,
        slideFontScales: res.slideFontScales,
        issues: res.issues,
      }, null, 2));
      if (
        !res.validSchema ||
        blockingErrors.length > 0 ||
        res.overflowsRemaining > 0 ||
        res.collisionsRemaining > 0
      ) {
        process.exitCode = 1;
      }
      return;
    }

    if (cmd === 'audit-numbers') {
      const irFile = args[1];
      if (!irFile || irFile.startsWith('--')) {
        throw new Error('请指定 IR JSON 文件路径，例如: artistic-ppt audit-numbers deck.ir.json -o numbers.md');
      }
      const deck = readIrFile(irFile);
      const md = renderNumberChecklistMarkdown(deck);
      const outPath = getArg(args, '-o', '--output');
      if (outPath) {
        fs.writeFileSync(path.resolve(outPath), md, 'utf-8');
        console.log(`[Numbers] 已写出复核清单: ${path.resolve(outPath)}`);
      } else {
        console.log(md);
      }
      return;
    }

    if (cmd === 'polish-pptx') {
      const pptxFile = args[1];
      if (!pptxFile || pptxFile.startsWith('--')) {
        throw new Error('请指定 .pptx 文件路径，例如: artistic-ppt polish-pptx deck.pptx --ir deck.ir.json --fix-fonts');
      }
      const irFile = getArg(args, '--ir');
      const styleArg = getArg(args, '--style');
      const themeFile = getArg(args, '--theme');
      let style;
      if (irFile || themeFile) {
        const deck = irFile ? readIrFile(irFile) : { meta: { style_id: (styleArg || 'executive-consulting') as StyleId } };
        if (themeFile) applyThemeFileToDeck(deck, themeFile);
        style = getStylePack(deck.meta.style_id, deck.meta.accent_override, deck.meta.theme_override);
      } else if (styleArg) {
        style = getStylePack(styleArg as StyleId);
      }
      if (args.includes('--fix-fonts') && !style) {
        throw new Error(
          '使用 --fix-fonts 统一字体时，请通过 --ir <deck.ir.json>、--style <style_id> 或 --theme <theme.json> 指定目标风格字体表'
        );
      }
      const report = await polishPptx(path.resolve(pptxFile), {
        style,
        minFontPt: getNumArg(args, '--min-font'),
        fixFonts: args.includes('--fix-fonts'),
        outputPath: getArg(args, '-o', '--output'),
        extraAllowedFonts: (getArg(args, '--allow-font') || '').split(',').map((s) => s.trim()).filter(Boolean),
      });
      if (args.includes('--json')) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        console.log(`=== PPTX 交付前终检 (${report.slideCount} 页) ===`);
        console.log(
          `字体: ${report.fonts.map((f) => `${f.name}×${f.count}${f.allowed ? '' : '(非规范)'}`).join('、') || '无'}`
        );
        console.log(
          `字号(pt): ${report.fontSizesPt.join(', ') || '无'} | 用色: ${report.colors.length} 种`
        );
        if (report.issues.length === 0) console.log('未发现问题。');
        for (const iss of report.issues) {
          const where = iss.slides.length ? `（第 ${iss.slides.join(',')} 页）` : '';
          console.log(`  - [${iss.level.toUpperCase()}] (${iss.code})${where} ${iss.message}`);
        }
        if (report.outputPath) {
          console.log(`已统一 ${report.fontsReplaced} 处字体，输出: ${report.outputPath}`);
        }
      }
      return;
    }

    if (cmd === 'preview-styles') {
      const title = getArg(args, '--title') || 'Next-Generation Spatial Intelligence';
      const subtitle = getArg(args, '--subtitle');
      const query = getArg(args, '--query');
      const outDir = path.resolve(getArg(args, '--out-dir') || './showcase/style-discovery');
      const allStyles = args.includes('--all');
      const res = await generateStyleDiscoveryPreview({
        title,
        subtitle,
        query,
        allStyles,
        outputDir: outDir,
      });
      console.log(`[Style Discovery] HTML: ${res.htmlGalleryPath}`);
      console.log(`[Style Discovery] PNG : ${res.pngGalleryPath}`);
      return;
    }

    if (cmd === 'art-prompts') {
      const irFile = args[1];
      if (!irFile) throw new Error('请指定 IR JSON 文件路径');
      const rawJson = readIrFile(irFile);
      const prompts = generateDeckArtPrompts(rawJson);
      console.log(JSON.stringify(prompts, null, 2));
      return;
    }

    if (cmd === 'list-assets') {
      const iconIdx = args.indexOf('--icons');
      if (iconIdx !== -1) {
        const q = args[iconIdx + 1] && !args[iconIdx + 1].startsWith('--') ? args[iconIdx + 1] : '';
        const hits = listBundledIcons('lucide', q, 80);
        console.log(`=== Lucide 开源图标库${q ? ` (搜索: "${q}")` : ''}，命中 ${hits.length} 项 ===`);
        console.log(hits.join('  ') || '未找到匹配图标');
        return;
      }
      console.log('=== 12 大艺术风格包 (Style Packs) ===');
      for (const s of ALL_STYLE_PACKS) {
        console.log(`- ${s.id.padEnd(23)} | ${s.name_zh} | ${s.description}`);
      }
      console.log('\n=== 9 大行业主题叙事剧本 (Theme Playbooks) ===');
      for (const p of ALL_PLAYBOOKS) {
        console.log(`- ${p.id.padEnd(23)} | ${p.name_zh} | 推荐风格: ${p.recommended_styles.join(', ')}`);
      }
      console.log(`\n=== 仓库自带图标库 ===`);
      console.log(`- lucide (${listBundledIcons('lucide', '', 9999).length} 个线条统一图标，用法: "lucide/<name>"；用 list-assets --icons <keyword> 搜索)`);
      return;
    }

    if (cmd === 'ingest') {
      const source = args[1];
      if (!source || source.startsWith('--')) {
        throw new Error('请指定输入文档路径或 URL，例如: artistic-ppt ingest report.pdf -o report.md');
      }
      const outPath = getArg(args, '-o', '--output');
      const res = await ingestDocumentToMarkdown(source, outPath, {
        type: getArg(args, '-t', '--type') as
          | 'auto'
          | 'pdf'
          | 'doc'
          | 'excel'
          | 'pptx'
          | 'web'
          | 'markdown'
          | 'text'
          | undefined,
        images: getArg(args, '--images') as 'all' | 'filtered' | 'none' | undefined,
        noImages: args.includes('--no-images'),
        renderVectorFigures: args.includes('--render-vector-figures'),
        force: args.includes('--force'),
        pptMasterRoot: getArg(args, '--ppt-master-root'),
      });
      console.log(`[Ingest] 已转换为 Markdown (${res.conversionType}): ${res.markdownPath}`);
      if (res.assetDir) console.log(`[Ingest] 提取图片目录: ${res.assetDir}`);
      if (res.conversionProfile) console.log(`[Ingest] 转换 Profile: ${res.conversionProfile}`);
      for (const w of res.warnings) {
        console.log(`  [WARN] ${w}`);
      }
      return;
    }

    if (cmd === 'check-pptx') {
      const pptxFile = args[1];
      if (!pptxFile || pptxFile.startsWith('--')) {
        throw new Error('请指定待体检的 .pptx 文件路径，例如: artistic-ppt check-pptx deck.pptx');
      }
      const pptMasterRoot = getArg(args, '--ppt-master-root');
      const [openXml, delivery] = await Promise.all([
        auditPptxOpenXmlDefects(pptxFile),
        checkPptxDelivery(pptxFile, { pptMasterRoot }),
      ]);
      const passed = openXml.passed && delivery.status !== 'failed';
      if (args.includes('--json')) {
        console.log(JSON.stringify({ passed, openXmlAudit: openXml, deliveryCheck: delivery }, null, 2));
      } else {
        printDualCheckReport(openXml, delivery);
      }
      if (!passed) process.exitCode = 1;
      return;
    }

    if (cmd === 'narrate') {
      const pptxFile = args[1];
      if (!pptxFile || pptxFile.startsWith('--')) {
        throw new Error('请指定输入 .pptx 文件路径，例如: artistic-ppt narrate deck.pptx --ir deck.ir.json');
      }
      const pptMasterRoot = getArg(args, '--ppt-master-root');
      const enhanced = await enhancePptxWithPptMaster({
        pptxPath: pptxFile,
        outputPath: getArg(args, '-o', '--output'),
        irPath: getArg(args, '--ir'),
        notesDir: getArg(args, '--notes-dir'),
        audioDir: getArg(args, '--audio-dir'),
        voice: getArg(args, '--voice'),
        voiceId: getArg(args, '--voice-id'),
        provider: getArg(args, '--provider') as TtsProvider | undefined,
        rate: getArg(args, '--rate'),
        pitch: getArg(args, '--pitch'),
        volume: getArg(args, '--volume'),
        padding: getNumArg(args, '--padding'),
        autoAdvance: getNumArg(args, '--auto-advance'),
        transition: getArg(args, '--transition'),
        transitionDuration: getNumArg(args, '--transition-duration'),
        animate: getArg(args, '--animate'),
        animateDuration: getNumArg(args, '--animate-duration'),
        animateTrigger: getArg(args, '--animate-trigger') as AnimationTriggerMode | undefined,
        sound: getArg(args, '--sound'),
        kiosk: args.includes('--kiosk'),
        keepTemp: args.includes('--keep-temp'),
        skipCheck: args.includes('--skip-check'),
        pptMasterRoot,
      });

      console.log(`[Narrate] 已输出增强 PPTX: ${enhanced.outputPptx}`);
      console.log(
        `  - 总页数=${enhanced.slideCount}, 旁白页=[${enhanced.narratedSlides.join(',') || '无'}], 动画页=[${enhanced.animatedSlides.join(',') || '无'}], 保留Morph页=[${enhanced.preservedMorphSlides.join(',') || '无'}]`
      );
      if (enhanced.deliveryCheck) {
        console.log(
          `  - OPC 体检: status=${enhanced.deliveryCheck.status}, errors=${enhanced.deliveryCheck.errors.length}, advisories=${enhanced.deliveryCheck.advisoriesCount}`
        );
      }
      if (enhanced.tempDir) {
        console.log(`  - 临时工作区已保留: ${enhanced.tempDir}`);
      }

      const mp4Path = getArg(args, '--mp4');
      if (mp4Path || args.includes('--export-video')) {
        const video = await exportPptxToVideo(enhanced.outputPptx, mp4Path, {
          resolution: getNumArg(args, '--resolution'),
          fps: getNumArg(args, '--fps'),
          quality: getNumArg(args, '--quality'),
          defaultSlideDuration: getNumArg(args, '--default-slide-duration'),
          timeout: getNumArg(args, '--timeout'),
          pptMasterRoot,
        });
        console.log(
          `[Video] 已导出视频 (${video.resolution}p @ ${video.fps}fps): ${video.videoPath}`
        );
      }
      return;
    }

    if (cmd === 'export-video') {
      const pptMasterRoot = getArg(args, '--ppt-master-root');
      if (args.includes('--check')) {
        const probe = await checkPowerPointVideoAvailable(pptMasterRoot);
        console.log(probe.message);
        if (!probe.available) process.exitCode = 1;
        return;
      }
      const pptxFile = args[1];
      if (!pptxFile || pptxFile.startsWith('--')) {
        throw new Error('请指定输入 .pptx 文件路径，例如: artistic-ppt export-video deck.pptx -o out.mp4');
      }
      const video = await exportPptxToVideo(pptxFile, getArg(args, '-o', '--output'), {
        resolution: getNumArg(args, '--resolution'),
        fps: getNumArg(args, '--fps'),
        quality: getNumArg(args, '--quality'),
        defaultSlideDuration: getNumArg(args, '--default-slide-duration'),
        timeout: getNumArg(args, '--timeout'),
        force: !args.includes('--no-force'),
        pptMasterRoot,
      });
      console.log(
        `[Video] 已导出视频 (${video.resolution}p @ ${video.fps}fps, quality=${video.quality}): ${video.videoPath}`
      );
      return;
    }

    printHelp();
  } finally {
    await closeBrowserPool();
  }
}

main().catch((err) => {
  console.error('[Artistic-PPT Error]', err);
  process.exit(1);
});
