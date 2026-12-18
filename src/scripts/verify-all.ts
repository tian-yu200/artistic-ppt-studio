/**
 * 全链路硬核验收脚本 (End-to-End Automated & Hands-On Verification Suite)
 * 严苛核验：
 * 1. 纯离线与小屏防裁切 CSS 审计（0 外网字体链接、必含 .deck-stage { flex-shrink: 0 }、0 处 "$M" 后置、0 处货币误判行内公式）；
 * 2. OpenXML 全栈真原生对象与 Zero-Defect 缺陷审计 (auditPptxOpenXmlDefects)：
 *    - 0 处泄漏 U+2060 Word Joiner；
 *    - 0 处 PptxGenJS line:{width:0} 残留黑框；
 *    - 0 处假三线表竖边框；
 *    - 0 处裸 formatCode="General" 图表坐标轴/标签；
 *    - 0 处同页重复 <p:cNvPr id="..."> 对象 ID；
 *    - 必含原生 OMML 公式 (<a14:m>)、原生矢量路径 (<a:custGeom>)、SVG 双层嵌入与原生 MP4 视频关系（按需校验）；
 * 3. 严格数据门禁 (strict_data) 负例回归与 Schema 边界校验；
 * 4. Linter 报告零残余溢出、零碰撞。
 */
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import {
  auditDeckEvidence,
  auditPptxOpenXmlDefects,
  getStylePack,
  lintAndAutoHealDeck,
  polishPptx,
  renderNumberChecklistMarkdown,
} from '../index.js';
import type { SlideDeckIR } from '../types/ir.js';

const PKG_VERSION: string = (() => {
  try {
    return JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf-8')).version || '3.2.0';
  } catch {
    return '3.2.0';
  }
})();

interface VerifyTarget {
  dir: string;
  base: string;
  expectChart: boolean;
  expectOmml: boolean;
  expectCustGeom: boolean;
  expectSvgEmbed?: boolean;
  expectVideoEmbed?: boolean;
  expectChecklist?: boolean;
}

const TARGETS: VerifyTarget[] = [
  { dir: 'showcase/01-apple-keynote-dark', base: '01-apple-keynote-dark', expectChart: true, expectOmml: false, expectCustGeom: true },
  { dir: 'showcase/02-editorial-vogue', base: '02-editorial-vogue', expectChart: false, expectOmml: false, expectCustGeom: true },
  { dir: 'showcase/03-oriental-ink-zen', base: '03-oriental-ink-zen', expectChart: false, expectOmml: false, expectCustGeom: false },
  { dir: 'showcase/04-aurora-glass-pitch', base: '04-aurora-glass-pitch', expectChart: true, expectOmml: false, expectCustGeom: false },
  { dir: 'showcase/05-executive-consulting', base: '05-executive-consulting', expectChart: true, expectOmml: false, expectCustGeom: true },
  { dir: 'showcase/06-nature-academic', base: '06-nature-academic', expectChart: true, expectOmml: true, expectCustGeom: true },
  { dir: 'demo', base: 'artistic-ppt-demo', expectChart: true, expectOmml: false, expectCustGeom: true },
  { dir: 'demo', base: 'project-management-final', expectChart: true, expectOmml: true, expectCustGeom: true },
  {
    dir: 'demo/innovation-competition/out',
    base: 'innovation-demo',
    expectChart: true,
    expectOmml: false,
    expectCustGeom: true,
    expectSvgEmbed: true,
    expectVideoEmbed: true,
    expectChecklist: true,
  },
];

async function runUnitGates(): Promise<string[]> {
  const failures: string[] = [];

  // 负例 1：同页两项指标仅第一项有 metric_source，备注写“测试”，严格模式必须拦截第二项 DATA_SOURCE_MISSING
  const partialSourceDeck: SlideDeckIR = {
    version: '3.0',
    meta: {
      title: 'Gate Negative Test',
      style_id: 'executive-consulting',
      playbook_id: 'innovation-competition',
    },
    slides: [
      {
        id: 'neg-1',
        archetype: 'comparison-versus',
        title: '双指标严格出处测试',
        notes: '此处写了测试二字绝不能绕过出处校验',
        items: [
          {
            title: '方案 A',
            metric: '12.5 K',
            metric_source: '台架记录 A',
            metric_status: 'measured',
            body: '有出处项',
          },
          {
            title: '方案 B',
            metric: '19.8 K',
            body: '故意漏写 metric_source',
          },
        ],
      },
    ],
  };
  const issues = auditDeckEvidence(partialSourceDeck);
  const missingHits = issues.filter((i) => i.code === 'DATA_SOURCE_MISSING' && i.level === 'error');
  if (missingHits.length !== 1) {
    failures.push(`FAIL GATE: Expected 1 strict DATA_SOURCE_MISSING error on partial-source slide, got ${missingHits.length}`);
  }

  // 负例 2：空 chart_palette 必须被 Schema 拒绝
  const emptyChartPaletteDeck: any = {
    version: '3.0',
    meta: {
      title: 'Empty Palette Test',
      style_id: 'executive-consulting',
      theme_override: { palette: { chart_palette: [] } },
    },
    slides: [{ id: 's1', archetype: 'cover-cinematic', title: 'Test' }],
  };
  const lintRes = await lintAndAutoHealDeck(emptyChartPaletteDeck, false);
  if (lintRes.validSchema) {
    failures.push('FAIL SCHEMA: Empty theme_override.palette.chart_palette was unexpectedly accepted');
  }

  // 负例 3：多行长表格不得因字符截断丢失后排数值（第 6 行 99005 必须进入复核清单）
  const multiRowTableDeck: SlideDeckIR = {
    version: '3.0',
    meta: {
      title: 'Long Table Checklist Test',
      style_id: 'executive-consulting',
      playbook_id: 'innovation-competition',
    },
    slides: [
      {
        id: 'tbl-long',
        archetype: 'three-line-table',
        title: '长表格逐行数据复核测试',
        table: {
          caption: '表 2 六组长工况完整测试',
          headers: ['工况名称说明', '输入热流密度指标', '稳态最高温度记录', '冷却系统压降结果'],
          rows: [
            ['长文本测试工况编号一（环境温度 25℃ 基准稳态）', '125.4 W/m2', '31.2 ℃', '1042 Pa'],
            ['长文本测试工况编号二（环境温度 30℃ 持续快充）', '148.9 W/m2', '34.7 ℃', '1185 Pa'],
            ['长文本测试工况编号三（环境温度 35℃ 峰值脉冲）', '172.3 W/m2', '37.9 ℃', '1320 Pa'],
            ['长文本测试工况编号四（环境温度 40℃ 高温极限）', '196.8 W/m2', '40.5 ℃', '1490 Pa'],
            ['长文本测试工况编号五（环境温度 45℃ 热扩散抑制）', '215.0 W/m2', '42.1 ℃', '1650 Pa'],
            ['长文本测试工况编号六（极端循环末端特征核验值）', '238.6 W/m2', '43.8 ℃', '99005 Pa'],
          ],
          data_source: '台架长表格测试记录',
          data_status: 'measured',
        },
      },
    ],
  };
  const tableMd = renderNumberChecklistMarkdown(multiRowTableDeck);
  if (!tableMd.includes('99005')) {
    failures.push('FAIL CHECKLIST: 6th row value 99005 was truncated from numbers checklist');
  }

  // 负例 4：data_source 填写 "TODO" 等占位符必须触发 DATA_PLACEHOLDER 与 DATA_SOURCE_MISSING 严格拦截
  const todoSourceDeck: SlideDeckIR = {
    version: '3.0',
    meta: {
      title: 'Placeholder Source Test',
      style_id: 'executive-consulting',
      playbook_id: 'innovation-competition',
    },
    slides: [
      {
        id: 'todo-src',
        archetype: 'hero-metric',
        title: '占位出处拦截测试',
        hero_metric: {
          value: '42',
          unit: '%',
          label: '能耗降幅',
          data_source: 'TODO',
          data_status: 'measured',
        },
      },
    ],
  };
  const todoIssues = auditDeckEvidence(todoSourceDeck);
  const hasPlaceholderErr = todoIssues.some((i) => i.code === 'DATA_PLACEHOLDER' && i.level === 'error');
  const hasMissingSrcErr = todoIssues.some((i) => i.code === 'DATA_SOURCE_MISSING' && i.level === 'error');
  const todoMd = renderNumberChecklistMarkdown(todoSourceDeck);
  if (!hasPlaceholderErr || !hasMissingSrcErr || !todoMd.includes('缺出处：1 项')) {
    failures.push(
      `FAIL GATE: data_source="TODO" must trigger DATA_PLACEHOLDER & DATA_SOURCE_MISSING (got placeholder=${hasPlaceholderErr}, missing=${hasMissingSrcErr})`
    );
  }

  return failures;
}

async function verifyAll() {
  const root = process.cwd();
  let allPassed = true;

  console.log(`=== Artistic-PPT Studio v${PKG_VERSION} 全视口、数据门禁与全栈原生 OpenXML Zero-Defect 终极核验 ===\n`);

  for (const t of TARGETS) {
    const absDir = path.resolve(root, t.dir);
    const htmlFile = path.join(absDir, `${t.base}.html`);
    const pptxFile = path.join(absDir, `${t.base}.pptx`);
    const sheetFile = path.join(absDir, `${t.base}.contact-sheet.png`);

    const checks: string[] = [];

    if (!fs.existsSync(htmlFile) || fs.statSync(htmlFile).size < 20_000) {
      allPassed = false;
      checks.push('FAIL: HTML missing or too small');
    } else {
      const htmlStr = fs.readFileSync(htmlFile, 'utf-8');
      if (htmlStr.includes('fonts.googleapis.com') || htmlStr.includes('fonts.gstatic.com')) {
        allPassed = false;
        checks.push('FAIL: External Google Fonts link detected');
      } else if (!htmlStr.includes('flex-shrink: 0')) {
        allPassed = false;
        checks.push('FAIL: Missing flex-shrink: 0 on .deck-stage');
      } else if (/\d+(\.\d+)?\$[MBK]/.test(htmlStr) || /\d+(\.\d+)?M\$/.test(htmlStr)) {
        allPassed = false;
        checks.push('FAIL: Malformed currency suffix (e.g. 18.5$M) detected');
      } else if (/<span class="inline-math"[^>]*>[\s\S]*?触觉模组买断/.test(htmlStr)) {
        allPassed = false;
        checks.push('FAIL: Currency range ($... + $...) falsely parsed as inline LaTeX math');
      } else {
        checks.push(`HTML(${Math.round(fs.statSync(htmlFile).size / 1024)}KB, Offline+Responsive)`);
      }
    }

    if (!fs.existsSync(sheetFile) || fs.statSync(sheetFile).size < 20_000) {
      allPassed = false;
      checks.push('FAIL: Contact Sheet PNG missing');
    } else {
      checks.push(`SheetPNG(${Math.round(fs.statSync(sheetFile).size / 1024)}KB)`);
    }

    if (t.expectChecklist) {
      const clFile = path.join(absDir, `${t.base}.numbers-checklist.md`);
      if (!fs.existsSync(clFile) || fs.statSync(clFile).size < 200) {
        allPassed = false;
        checks.push('FAIL: Numbers checklist missing');
      } else {
        const clText = fs.readFileSync(clFile, 'utf-8');
        if (!clText.includes('缺出处：0 项') || clText.includes('**缺出处**')) {
          allPassed = false;
          checks.push('FAIL: Numbers checklist still contains unsourced claims');
        } else {
          checks.push('Checklist(0-Unsourced)');
        }
      }
    }

    if (!fs.existsSync(pptxFile)) {
      allPassed = false;
      checks.push('FAIL: PPTX missing');
    } else {
      const buf = fs.readFileSync(pptxFile);
      const [zip, defectReport] = await Promise.all([
        JSZip.loadAsync(buf),
        auditPptxOpenXmlDefects(pptxFile),
      ]);
      const allZipPaths = Object.keys(zip.files);
      const slideFiles = allZipPaths.filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
      const chartFiles = allZipPaths.filter((f) => /^ppt\/charts\/chart\d+\.xml$/.test(f));

      let textRuns = 0;
      let shapes = 0;
      let cxnShapes = 0;
      let picPortals = 0;
      let morphTags = 0;
      let tables = 0;
      let svgBlips = 0;
      let videoTags = 0;
      let chartHasCustomNumFmt = true;

      for (const cf of chartFiles) {
        const cxml = await zip.file(cf)!.async('string');
        if (!/<c:numFmt\b[^>]*formatCode="(?!General")[^"]+"/.test(cxml)) {
          chartHasCustomNumFmt = false;
        }
      }

      for (const sf of slideFiles) {
        const xml = await zip.file(sf)!.async('string');
        textRuns += (xml.match(/<a:t\b[^>]*>/g) || []).length;
        shapes += (xml.match(/<p:sp\b[^>]*>/g) || []).length;
        cxnShapes += (xml.match(/<p:cxnSp\b[^>]*>/g) || []).length;
        picPortals += (xml.match(/<p:pic>[\s\S]*?name="!![^"]+"/g) || []).length;
        morphTags += (xml.match(/<p159:morph\s+option="byObject"\/>/g) || []).length;
        tables += (xml.match(/<a:tbl>/g) || []).length;
        svgBlips += (xml.match(/svgBlip\b/g) || []).length;
        videoTags += (xml.match(/<a:videoFile\b/g) || []).length;
      }

      const hasSvgMedia = allZipPaths.some((f) => /^ppt\/media\/.*\.svg$/i.test(f));
      const hasMp4Media = allZipPaths.some((f) => /^ppt\/media\/.*\.mp4$/i.test(f));

      if (!defectReport.passed) {
        allPassed = false;
        checks.push(`FAIL DEFECTS: ${defectReport.details.join('; ')}`);
      } else if (t.expectChart && chartFiles.length === 0) {
        allPassed = false;
        checks.push('FAIL: Expected native ppt/charts/chart*.xml');
      } else if (t.expectChart && !chartHasCustomNumFmt) {
        allPassed = false;
        checks.push('FAIL: Chart XML still using bare formatCode="General"');
      } else if (t.expectOmml && defectReport.ommlFormulaCount === 0) {
        allPassed = false;
        checks.push('FAIL: Expected native OMML (<a14:m>) formulas');
      } else if (t.expectCustGeom && defectReport.custGeomCount === 0) {
        allPassed = false;
        checks.push('FAIL: Expected native vector (<a:custGeom>) paths');
      } else if (t.expectSvgEmbed && (svgBlips === 0 || !hasSvgMedia)) {
        allPassed = false;
        checks.push(`FAIL: Expected dual-embedded SVG (svgBlips=${svgBlips}, hasSvgMedia=${hasSvgMedia})`);
      } else if (t.expectVideoEmbed && (videoTags === 0 || !hasMp4Media)) {
        allPassed = false;
        checks.push(`FAIL: Expected embedded MP4 video (videoTags=${videoTags}, hasMp4Media=${hasMp4Media})`);
      } else if (textRuns < 20 || (!t.expectVideoEmbed && (picPortals < 2 || morphTags < 1))) {
        allPassed = false;
        checks.push(`FAIL: XML check (<a:t>=${textRuns}, !!pic=${picPortals}, morph=${morphTags})`);
      } else {
        if (t.expectVideoEmbed) {
          const polish = await polishPptx(pptxFile, {
            style: getStylePack('executive-consulting'),
          });
          const tinyIss = polish.issues.find((iss) => iss.code === 'TINY_TEXT');
          if (tinyIss) {
            allPassed = false;
            checks.push(`FAIL POLISH: ${tinyIss.message} (slides ${tinyIss.slides.join(',')})`);
          }
        }
        checks.push(
          `PPTX(${Math.round(buf.length / 1024)}KB, slides=${slideFiles.length}, charts=${
            chartFiles.length
          }[FmtOK], shapes=${shapes + cxnShapes}, <a:t>=${textRuns}, <a:tbl>=${tables}, OMML=${
            defectReport.ommlFormulaCount
          }, custGeom=${defectReport.custGeomCount}, svg=${svgBlips}, video=${videoTags}, 0-DupIDs, 0-Defects)`
        );
      }
    }

    console.log(`[${t.base}] -> ${checks.join(' | ')}`);
  }

  const gateFailures = await runUnitGates();
  if (gateFailures.length > 0) {
    allPassed = false;
    for (const gf of gateFailures) console.error(`[UNIT GATE] ${gf}`);
  } else {
    console.log('[unit-gates] -> Strict Data Provenance Negative Test OK | Empty Chart Palette Schema Gate OK');
  }

  const reportPath = path.resolve(root, 'showcase/verification-report.json');
  if (fs.existsSync(reportPath)) {
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf-8'));
    for (const r of report) {
      if (r.overflowsRemaining > 0 || r.collisionsRemaining > 0) {
        allPassed = false;
        console.error(
          `[FAIL LINT] ${r.slug}: overflows=${r.overflowsRemaining}, collisions=${r.collisionsRemaining}`
        );
      }
    }
  }

  if (!allPassed) {
    console.error('\n[VERIFICATION FAILED] 存在未通过校验项！');
    process.exit(1);
  }
  console.log(`\n[VERIFICATION PASSED] 全部 ${TARGETS.length} 套样板、竞赛证据嵌入与严格数据门禁 100% 通过终极零缺陷验收！`);
}

verifyAll().catch((e) => {
  console.error(e);
  process.exit(1);
});
