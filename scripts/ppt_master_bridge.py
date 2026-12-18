#!/usr/bin/env python3
"""
Artistic-PPT <-> PPT-Master 统一后处理与能力桥接器

复用 ppt-master/skills/ppt-master/scripts 中的官方 OOXML/TTS/音效/体检模块
（严禁复制拆分官方脚本，通过 sys.path 动态挂载调用）：
1. 读取 SlideDeckIR JSON (slides[].notes) 或 Markdown notes 目录，调用 notes_to_audio 后端生成逐页配音
2. 使用 svg_to_pptx.pptx_package.narration 嵌入隐藏音频载体与延迟自动播放节点
3. 使用 pptx_transitions 写入逐页自动翻页时长 (advTm) 与 presProps.xml (useTimings / kiosk)，
   默认严格保留 Artistic-PPT 已注入的 <p159:morph> 转场不被覆盖
4. 可选通过 pptx_animations 为非背景/非 `!!` Morph 锚点的可见形状注入原生 <p:timing> 入场动画，
   并与音频播放时序安全共存
5. 可选嵌入 ppt-master CC0 音效库转场音效 (<p:sndAc>)
6. 输出后调用 pptx_delivery_check 做全包 OPC 交付体检，向 stdout 输出结构化 JSON 摘要
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import posixpath
import re
import shutil
import sys
import tempfile
import wave
import zipfile
from dataclasses import asdict
from pathlib import Path
from typing import Any
from xml.etree import ElementTree as ET

try:
    from lxml import etree as LET
except ImportError:
    LET = None


PML_NS = "http://schemas.openxmlformats.org/presentationml/2006/main"
DML_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
CONTENT_TYPES_NS = "http://schemas.openxmlformats.org/package/2006/content-types"
MC_NS = "http://schemas.openxmlformats.org/markup-compatibility/2006"
P14_NS = "http://schemas.microsoft.com/office/powerpoint/2010/main"
CHART_NS = "http://schemas.openxmlformats.org/drawingml/2006/chart"

_DEFAULT_SLIDE_W_EMU = 12191695
_DEFAULT_SLIDE_H_EMU = 6858000
_FULL_BLEED_COVERAGE_THRESHOLD = 0.85
_SHAPE_TAGS = {
    f"{{{PML_NS}}}sp",
    f"{{{PML_NS}}}pic",
    f"{{{PML_NS}}}graphicFrame",
    f"{{{PML_NS}}}cxnSp",
    f"{{{PML_NS}}}grpSp",
}


def _qn(namespace: str, tag: str) -> str:
    return f"{{{namespace}}}{tag}"


def _log(msg: str) -> None:
    print(msg, file=sys.stderr)


def resolve_ppt_master_root(explicit_root: str | None = None) -> Path:
    """定位合法的 ppt-master 根目录（包含 skills/ppt-master/SKILL.md 与 scripts/）。"""
    repo_root = Path(__file__).resolve().parent.parent
    candidates: list[Path] = []
    if explicit_root:
        candidates.append(Path(explicit_root))
    env_root = os.environ.get("PPT_MASTER_DIR", "").strip()
    if env_root:
        candidates.append(Path(env_root))
    candidates.extend([
        repo_root.parent / "ppt-master",
    ])

    checked: list[str] = []
    for candidate in candidates:
        resolved = candidate.expanduser().resolve()
        checked.append(str(resolved))
        scripts_dir = resolved / "skills" / "ppt-master" / "scripts"
        skill_md = resolved / "skills" / "ppt-master" / "SKILL.md"
        if scripts_dir.is_dir() and skill_md.is_file() and (scripts_dir / "pptx_transitions.py").is_file():
            return resolved

    raise FileNotFoundError(
        "未找到可用的 ppt-master 目录。已探测路径: "
        + ", ".join(checked)
        + "。\n请设置环境变量 PPT_MASTER_DIR=<ppt-master根目录>，或克隆到同级目录:\n"
        + "  git clone https://github.com/hugohe3/ppt-master ../ppt-master"
    )


def _mount_ppt_master_scripts(ppt_master_root: Path) -> dict[str, Any]:
    """将 ppt-master/skills/ppt-master/scripts 挂载到 sys.path 并导入官方模块。"""
    scripts_dir = ppt_master_root / "skills" / "ppt-master" / "scripts"
    scripts_str = str(scripts_dir)
    if scripts_str not in sys.path:
        sys.path.insert(0, scripts_str)

    import notes_to_audio  # noqa: E402
    import pptx_animations  # noqa: E402
    import pptx_delivery_check  # noqa: E402
    import pptx_opc_validation  # noqa: E402
    import pptx_transitions  # noqa: E402
    import sound_sync  # noqa: E402
    from svg_to_pptx.pptx_package import narration  # noqa: E402

    return {
        "scripts_dir": scripts_dir,
        "notes_to_audio": notes_to_audio,
        "pptx_animations": pptx_animations,
        "pptx_delivery_check": pptx_delivery_check,
        "pptx_opc_validation": pptx_opc_validation,
        "pptx_transitions": pptx_transitions,
        "sound_sync": sound_sync,
        "narration": narration,
    }


def _strip_json_fences(raw_text: str) -> str:
    text = raw_text.lstrip("\ufeff").strip()
    fence_match = re.search(r"```[a-zA-Z]*[ \t]*\r?\n([\s\S]*?)\r?\n?```", text)
    if fence_match and fence_match.group(1).strip().startswith("{"):
        return fence_match.group(1).strip()
    if not text.startswith("{"):
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end > start:
            return text[start : end + 1]
    return text


def _load_ir_json(ir_path: Path) -> dict[str, Any]:
    raw = ir_path.read_text(encoding="utf-8")
    data = json.loads(_strip_json_fences(raw))
    if not isinstance(data, dict) or not isinstance(data.get("slides"), list):
        raise ValueError(f"无效的 SlideDeckIR JSON 文件: {ir_path}")
    return data


def _resolve_ordered_slide_parts(extract_dir: Path) -> tuple[list[str], int, int]:
    """按 ppt/presentation.xml 声明顺序解析幻灯片部件路径，并读取画布尺寸 (EMU)。"""
    pres_path = extract_dir / "ppt" / "presentation.xml"
    pres_rels_path = extract_dir / "ppt" / "_rels" / "presentation.xml.rels"
    if not pres_path.is_file() or not pres_rels_path.is_file():
        raise ValueError("PPTX 缺少 ppt/presentation.xml 或 ppt/_rels/presentation.xml.rels")

    pres_root = ET.fromstring(pres_path.read_bytes())
    rels_root = ET.fromstring(pres_rels_path.read_bytes())

    slide_w = _DEFAULT_SLIDE_W_EMU
    slide_h = _DEFAULT_SLIDE_H_EMU
    sld_sz = pres_root.find(_qn(PML_NS, "sldSz"))
    if sld_sz is not None:
        try:
            slide_w = int(sld_sz.get("cx") or slide_w)
            slide_h = int(sld_sz.get("cy") or slide_h)
        except (TypeError, ValueError):
            pass

    rel_targets: dict[str, str] = {}
    for rel in rels_root:
        rid = rel.get("Id")
        target = rel.get("Target")
        if rid and target:
            rel_targets[rid] = target

    ordered_parts: list[str] = []
    sld_id_lst = pres_root.find(_qn(PML_NS, "sldIdLst"))
    if sld_id_lst is not None:
        for sld_id in sld_id_lst.findall(_qn(PML_NS, "sldId")):
            rid = sld_id.get(_qn(REL_NS, "id"))
            target = rel_targets.get(rid or "")
            if not target:
                continue
            normalized = target.replace("\\", "/")
            if normalized.startswith("/"):
                part = normalized.lstrip("/")
            else:
                part = posixpath.normpath(posixpath.join("ppt", normalized))
            if (extract_dir / part).is_file():
                ordered_parts.append(part)

    if not ordered_parts:
        slide_files = sorted(
            (extract_dir / "ppt" / "slides").glob("slide*.xml"),
            key=lambda p: int(re.search(r"(\d+)", p.stem).group(1)) if re.search(r"(\d+)", p.stem) else 0,
        )
        ordered_parts = [f"ppt/slides/{p.name}" for p in slide_files]

    if not ordered_parts:
        raise ValueError("PPTX 中未找到任何幻灯片 XML")
    return ordered_parts, slide_w, slide_h


def _rels_path_for_slide(extract_dir: Path, slide_part: str) -> Path:
    p = Path(slide_part)
    return extract_dir / p.parent / "_rels" / f"{p.name}.rels"


def _read_slide_relationships(rels_path: Path) -> dict[str, tuple[str, str, str | None]]:
    if not rels_path.is_file():
        return {}
    root = ET.fromstring(rels_path.read_bytes())
    result: dict[str, tuple[str, str, str | None]] = {}
    for rel in root:
        rid = rel.get("Id")
        if rid:
            result[rid] = (
                rel.get("Type") or "",
                rel.get("Target") or "",
                rel.get("TargetMode"),
            )
    return result


def _append_slide_relationship(
    rels_path: Path,
    rel_type: str,
    target: str,
    *,
    target_mode: str | None = None,
) -> str:
    if rels_path.is_file():
        root = ET.fromstring(rels_path.read_bytes())
    else:
        rels_path.parent.mkdir(parents=True, exist_ok=True)
        root = ET.Element(_qn(PACKAGE_REL_NS, "Relationships"))

    max_id = 0
    for rel in root:
        match = re.fullmatch(r"rId(\d+)", rel.get("Id") or "")
        if match:
            max_id = max(max_id, int(match.group(1)))
    next_rid = f"rId{max_id + 1}"

    attrs = {"Id": next_rid, "Type": rel_type, "Target": target}
    if target_mode is not None:
        attrs["TargetMode"] = target_mode
    ET.SubElement(root, _qn(PACKAGE_REL_NS, "Relationship"), attrs)
    ET.register_namespace("", PACKAGE_REL_NS)
    rels_path.write_bytes(ET.tostring(root, encoding="utf-8", xml_declaration=True))
    return next_rid


def _remove_slide_relationships(rels_path: Path, rids: set[str]) -> None:
    if not rids or not rels_path.is_file():
        return
    root = ET.fromstring(rels_path.read_bytes())
    changed = False
    for rel in list(root):
        if rel.get("Id") in rids:
            root.remove(rel)
            changed = True
    if changed:
        ET.register_namespace("", PACKAGE_REL_NS)
        rels_path.write_bytes(ET.tostring(root, encoding="utf-8", xml_declaration=True))


def _ensure_default_content_types(extract_dir: Path, ext_to_mime: dict[str, str]) -> None:
    if not ext_to_mime:
        return
    ct_path = extract_dir / "[Content_Types].xml"
    root = ET.fromstring(ct_path.read_bytes())
    existing_exts = {
        (node.get("Extension") or "").strip().lower()
        for node in root
        if node.tag == _qn(CONTENT_TYPES_NS, "Default")
    }
    first_override_idx = next(
        (i for i, node in enumerate(list(root)) if node.tag == _qn(CONTENT_TYPES_NS, "Override")),
        len(root),
    )
    inserted = 0
    for ext, mime in sorted(ext_to_mime.items()):
        clean_ext = ext.lstrip(".").lower()
        if not clean_ext or clean_ext in existing_exts:
            continue
        elem = ET.Element(
            _qn(CONTENT_TYPES_NS, "Default"),
            {"Extension": clean_ext, "ContentType": mime},
        )
        root.insert(first_override_idx + inserted, elem)
        inserted += 1
        existing_exts.add(clean_ext)
    if inserted:
        ET.register_namespace("", CONTENT_TYPES_NS)
        ct_path.write_bytes(ET.tostring(root, encoding="utf-8", xml_declaration=True))


def _unused_media_path(media_dir: Path, filename: str) -> Path:
    media_dir.mkdir(parents=True, exist_ok=True)
    occupied = {p.name.casefold() for p in media_dir.iterdir() if p.is_file()}
    req = Path(filename)
    candidate = media_dir / req.name
    idx = 1
    while candidate.name.casefold() in occupied:
        candidate = media_dir / f"{req.stem}_{idx}{req.suffix}"
        idx += 1
    return candidate


def _sanitize_slide_xml_for_postprocess(slide_xml: str, transitions_mod: Any) -> str:
    """
    防御性修复 PptxGenJS / 外部编译器可能遗留的 OpenXML 隐患：
    1. 若表格 <p:graphicFrame><p:nvPr> 内意外嵌入了 <p:transition> 或含 <p:transition> 的 <mc:AlternateContent>，
       将其抢救移至根 <p:sld>（仅当根级尚无 transition 载体时）；
    2. 若同页存在重复的 <p:cNvPr@id>（例如 PptxGenJS 表格默认 id 与文本框冲突），重新分配唯一 id，
       避免后续 narration.py / pptx_animations.py / pptx_delivery_check.py 报重复 id 错误。
    """
    parse_source_xml = transitions_mod.parse_source_xml
    serialize_source_xml = transitions_mod.serialize_source_xml
    transition_carriers = transitions_mod.transition_carriers

    root = parse_source_xml(slide_xml)
    if root.tag != _qn(PML_NS, "sld"):
        return slide_xml

    changed = False

    # 1. 抢救 <p:nvPr> 中错位的 <p:transition>
    root_carriers = transition_carriers(root)
    rescued_carrier: ET.Element | None = None
    for nv_pr in root.iter(_qn(PML_NS, "nvPr")):
        for child in list(nv_pr):
            is_trans = child.tag == _qn(PML_NS, "transition")
            is_mc_trans = child.tag == _qn(MC_NS, "AlternateContent") and any(
                node.tag == _qn(PML_NS, "transition") for node in child.iter()
            )
            if is_trans or is_mc_trans:
                nv_pr.remove(child)
                changed = True
                if rescued_carrier is None and not root_carriers:
                    rescued_carrier = child

    if rescued_carrier is not None:
        insert_idx = len(root)
        for i, child in enumerate(list(root)):
            if child.tag in {_qn(PML_NS, "timing"), _qn(PML_NS, "extLst")}:
                insert_idx = i
                break
        root.insert(insert_idx, rescued_carrier)

    # 2. 去重碰撞的 <p:cNvPr@id>
    cnv_nodes = list(root.iter(_qn(PML_NS, "cNvPr")))
    numeric_ids: list[int] = []
    for node in cnv_nodes:
        raw_id = node.get("id")
        if raw_id and raw_id.isdigit():
            numeric_ids.append(int(raw_id))
    max_id = max(numeric_ids, default=1)

    seen_ids: set[int] = set()
    # 第一遍优先保留 !! Morph 锚点和较早出现的对象
    reassigned: dict[int, int] = {}
    for node in cnv_nodes:
        raw_id = node.get("id")
        if not raw_id or not raw_id.isdigit() or int(raw_id) <= 0:
            max_id += 1
            node.set("id", str(max_id))
            seen_ids.add(max_id)
            changed = True
            continue
        val = int(raw_id)
        if val not in seen_ids:
            seen_ids.add(val)
        else:
            max_id += 1
            reassigned.setdefault(val, max_id)
            node.set("id", str(max_id))
            seen_ids.add(max_id)
            changed = True

    if not changed:
        return slide_xml
    return serialize_source_xml(root, slide_xml).decode("utf-8")


def _extract_embedded_notes_from_pptx(
    extract_dir: Path,
    slide_part: str,
    spoken_text_fn: Any,
) -> str:
    rels_path = _rels_path_for_slide(extract_dir, slide_part)
    rels = _read_slide_relationships(rels_path)
    notes_rel_type = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide"
    for _rid, (rtype, target, tmode) in rels.items():
        if rtype != notes_rel_type or tmode == "External" or not target:
            continue
        norm_target = target.replace("\\", "/")
        notes_part = (
            norm_target.lstrip("/")
            if norm_target.startswith("/")
            else posixpath.normpath(posixpath.join(posixpath.dirname(slide_part), norm_target))
        )
        notes_file = extract_dir / notes_part
        if not notes_file.is_file():
            continue
        root = ET.fromstring(notes_file.read_bytes())
        texts: list[str] = []
        for sp in root.iter(_qn(PML_NS, "sp")):
            ph = sp.find(f"{_qn(PML_NS, 'nvSpPr')}/{_qn(PML_NS, 'nvPr')}/{_qn(PML_NS, 'ph')}")
            if ph is None or ph.get("type") != "body":
                continue
            for p in sp.iter(_qn(DML_NS, "p")):
                line = "".join(t.text or "" for t in p.iter(_qn(DML_NS, "t"))).strip()
                if line:
                    texts.append(line)
        return spoken_text_fn("\n".join(texts))
    return ""


def _resolve_notes_per_slide(
    extract_dir: Path,
    ordered_slide_parts: list[str],
    *,
    ir_path: Path | None,
    notes_dir: Path | None,
    spoken_text_fn: Any,
) -> list[str]:
    count = len(ordered_slide_parts)
    if ir_path is not None:
        deck = _load_ir_json(ir_path)
        slides = deck.get("slides", [])
        notes_list: list[str] = []
        for i in range(count):
            if i < len(slides) and isinstance(slides[i], dict):
                raw = slides[i].get("notes") or ""
                notes_list.append(spoken_text_fn(str(raw)) if raw else "")
            else:
                notes_list.append("")
        return notes_list

    if notes_dir is not None:
        if not notes_dir.is_dir():
            raise FileNotFoundError(f"notes 目录不存在: {notes_dir}")
        md_files = [p for p in sorted(notes_dir.glob("*.md")) if p.name.lower() != "total.md"]
        by_index: dict[int, Path] = {}
        unindexed: list[Path] = []
        for md in md_files:
            m = re.match(r"^(?:slide[_-]?)?(\d+)(?:_|\b|$)", md.stem, re.IGNORECASE)
            if m:
                by_index[int(m.group(1))] = md
            else:
                unindexed.append(md)
        notes_list = []
        for i in range(1, count + 1):
            candidate = by_index.get(i)
            if candidate is None and i - 1 < len(unindexed):
                candidate = unindexed[i - 1]
            if candidate is not None and candidate.is_file():
                notes_list.append(spoken_text_fn(candidate.read_text(encoding="utf-8")))
            else:
                notes_list.append("")
        return notes_list

    # 回退尝试从 PPTX 内置 notesSlide 读取
    return [
        _extract_embedded_notes_from_pptx(extract_dir, part, spoken_text_fn)
        for part in ordered_slide_parts
    ]


def _probe_duration_seconds(audio_path: Path, narration_mod: Any) -> float | None:
    dur = narration_mod.probe_audio_duration(audio_path)
    if dur is not None and dur > 0:
        return dur
    if audio_path.suffix.lower() == ".wav":
        try:
            with wave.open(str(audio_path), "rb") as wf:
                frames = wf.getnframes()
                rate = wf.getframerate()
                if rate > 0 and frames > 0:
                    return frames / float(rate)
        except Exception:
            pass
    return None


def _synthesize_tts_audio(
    notes_per_slide: list[str],
    audio_out_dir: Path,
    *,
    provider: str,
    voice: str | None,
    voice_id: str | None,
    rate: str,
    pitch: str,
    volume: str,
    notes_to_audio_mod: Any,
) -> dict[int, Path]:
    """按页生成音频文件，跳过空白 notes 页，返回 {1-based slide_num: audio_path}。"""
    notes_to_audio_mod._load_tts_env_file()
    audio_out_dir.mkdir(parents=True, exist_ok=True)

    jobs: list[tuple[int, str]] = [
        (idx, text) for idx, text in enumerate(notes_per_slide, 1) if text.strip()
    ]
    if not jobs:
        return {}

    provider_lower = provider.strip().lower()
    if provider_lower == "edge":
        backend_edge = notes_to_audio_mod.backend_edge
        edge_voice = voice or voice_id or "zh-CN-XiaoxiaoNeural"
        ext = backend_edge.edge_output_extension()
        paths = {idx: audio_out_dir / f"slide_{idx:02d}{ext}" for idx, _ in jobs}

        async def _run_all() -> None:
            sem = asyncio.Semaphore(3)

            async def _one(slide_idx: int, text: str) -> None:
                async with sem:
                    await backend_edge.generate(
                        text,
                        paths[slide_idx],
                        voice=edge_voice,
                        rate=rate,
                        pitch=pitch,
                        volume=volume,
                    )

            await asyncio.gather(*(_one(idx, text) for idx, text in jobs))

        asyncio.run(_run_all())
        return paths

    chosen_voice_id = voice_id or (
        voice if voice and voice != "zh-CN-XiaoxiaoNeural" else None
    )
    if not chosen_voice_id:
        raise ValueError(
            f"--provider {provider_lower} 需要通过 --voice-id 或 --voice 指定对应提供商的音色 ID"
        )

    result_paths: dict[int, Path] = {}
    if provider_lower == "elevenlabs":
        be = notes_to_audio_mod.backend_elevenlabs
        api_key = be.read_elevenlabs_api_key("ELEVENLABS_API_KEY")
        ext = be.output_extension("mp3_44100_128")
        for idx, text in jobs:
            out = audio_out_dir / f"slide_{idx:02d}{ext}"
            be.generate(
                text,
                out,
                api_key=api_key,
                voice_id=chosen_voice_id,
                model="eleven_multilingual_v2",
                output_format="mp3_44100_128",
            )
            result_paths[idx] = out
        return result_paths

    if provider_lower == "minimax":
        be = notes_to_audio_mod.backend_minimax
        api_key = be.read_minimax_api_key("MINIMAX_API_KEY")
        ext = be.output_extension("mp3")
        for idx, text in jobs:
            out = audio_out_dir / f"slide_{idx:02d}{ext}"
            be.generate(
                text,
                out,
                api_key=api_key,
                voice_id=chosen_voice_id,
                model="speech-2.8-hd",
                audio_format="mp3",
                sample_rate=32000,
                bitrate=128000,
                channel=1,
                speed=1.0,
                volume=1.0,
                pitch=0,
                language_boost="auto",
                base_url=None,
            )
            result_paths[idx] = out
        return result_paths

    if provider_lower == "qwen":
        be = notes_to_audio_mod.backend_qwen
        api_key = be.read_qwen_api_key(None)
        ext = be.output_extension()
        for idx, text in jobs:
            out = audio_out_dir / f"slide_{idx:02d}{ext}"
            be.generate(
                text,
                out,
                api_key=api_key,
                voice_id=chosen_voice_id,
                model="qwen3-tts-flash",
                language_type="Chinese",
                instructions=None,
                optimize_instructions=None,
                base_url=None,
            )
            result_paths[idx] = out
        return result_paths

    if provider_lower == "cosyvoice":
        be = notes_to_audio_mod.backend_cosyvoice
        api_key = be.read_cosyvoice_api_key("COSYVOICE_API_KEY")
        ext = be.output_extension("mp3")
        for idx, text in jobs:
            out = audio_out_dir / f"slide_{idx:02d}{ext}"
            be.generate(
                text,
                out,
                api_key=api_key,
                voice_id=chosen_voice_id,
                model="cosyvoice-v3-flash",
                audio_format="mp3",
                sample_rate=24000,
                volume=None,
                rate=None,
                pitch=None,
                instruction=None,
                language_hint=None,
                base_url=None,
            )
            result_paths[idx] = out
        return result_paths

    if provider_lower == "openai":
        be = getattr(notes_to_audio_mod, "backend_openai", None)
        if be is None:
            raise ValueError("当前 ppt-master 版本尚未包含 backend_openai")
        api_key = be.read_openai_api_key("OPENAI_API_KEY")
        ext = be.output_extension()
        model = os.environ.get("OPENAI_TTS_MODEL") or be.DEFAULT_MODEL
        for idx, text in jobs:
            out = audio_out_dir / f"slide_{idx:02d}{ext}"
            asyncio.run(
                be.generate(
                    text,
                    out,
                    api_key=api_key,
                    voice_id=chosen_voice_id,
                    model=model,
                )
            )
            result_paths[idx] = out
        return result_paths

    raise ValueError(
        f"不支持的 TTS provider: {provider!r} (支持: edge, minimax, qwen, cosyvoice, elevenlabs, openai)"
    )


def _resolve_sound_file(sound_spec: str, sound_sync_mod: Any) -> tuple[Path, str]:
    """将 sound_id（如 kenney-interface/click_001）或本地 .wav 路径解析为已验证的 WAV 文件。"""
    candidate = Path(sound_spec).expanduser()
    if candidate.is_file():
        if candidate.suffix.lower() != ".wav":
            raise ValueError(f"转场音效文件必须为 .wav 格式: {candidate}")
        return candidate.resolve(), candidate.name

    global_dir = Path(sound_sync_mod._GLOBAL_SOUNDS_DIR)
    catalog = {str(item["id"]): item for item in sound_sync_mod._load_sounds(global_dir)}
    entry = catalog.get(sound_spec)
    if entry is None:
        # 容错提示
        query = sound_spec.split("/")[-1].split("_")[0]
        suggestions = [str(item["id"]) for item in sound_sync_mod.list_sounds(query, global_dir)[:6]]
        hint = f" 相近可选 ID: {', '.join(suggestions)}" if suggestions else ""
        raise ValueError(f"未在 ppt-master 音效库找到 sound ID {sound_spec!r}。{hint}")
    wav_path = (global_dir / str(entry["file"])).resolve()
    if not wav_path.is_file():
        raise FileNotFoundError(f"音效库 WAV 文件缺失: {wav_path}")
    return wav_path, wav_path.name


def _extract_shape_xfrm_box(shape_elem: ET.Element) -> tuple[int, int, int, int] | None:
    """读取形状或 graphicFrame 的 (x, y, cx, cy) EMU 尺寸。"""
    local_tag = shape_elem.tag.rsplit("}", 1)[-1]
    xfrm = None
    if local_tag == "graphicFrame":
        xfrm = shape_elem.find(_qn(PML_NS, "xfrm"))
    else:
        sp_pr = shape_elem.find(_qn(PML_NS, "spPr"))
        if sp_pr is not None:
            xfrm = sp_pr.find(_qn(DML_NS, "xfrm"))
        if xfrm is None:
            grp_pr = shape_elem.find(_qn(PML_NS, "grpSpPr"))
            if grp_pr is not None:
                xfrm = grp_pr.find(_qn(DML_NS, "xfrm"))
    if xfrm is None:
        return None
    off = xfrm.find(_qn(DML_NS, "off"))
    ext = xfrm.find(_qn(DML_NS, "ext"))
    if off is None or ext is None:
        return None
    try:
        return (
            int(off.get("x") or 0),
            int(off.get("y") or 0),
            int(ext.get("cx") or 0),
            int(ext.get("cy") or 0),
        )
    except (TypeError, ValueError):
        return None


def _shape_cnvpr_and_audio_check(shape_elem: ET.Element) -> tuple[int | None, str, bool]:
    local_tag = shape_elem.tag.rsplit("}", 1)[-1]
    nv_map = {
        "sp": "nvSpPr",
        "pic": "nvPicPr",
        "graphicFrame": "nvGraphicFramePr",
        "cxnSp": "nvCxnSpPr",
        "grpSp": "nvGrpSpPr",
    }
    nv_name = nv_map.get(local_tag)
    cnv = None
    if nv_name:
        cnv = shape_elem.find(f"{_qn(PML_NS, nv_name)}/{_qn(PML_NS, 'cNvPr')}")
    if cnv is None:
        cnv = next(shape_elem.iter(_qn(PML_NS, "cNvPr")), None)
    if cnv is None:
        return None, "", False
    raw_id = cnv.get("id")
    shape_id = int(raw_id) if raw_id and raw_id.isdigit() and int(raw_id) > 0 else None
    name = cnv.get("name") or ""
    has_audio = shape_elem.find(f".//{_qn(DML_NS, 'audioFile')}") is not None
    return shape_id, name, has_audio


def _semantic_hint_for_shape(
    shape_elem: ET.Element,
    box: tuple[int, int, int, int] | None,
    slide_h_emu: int,
) -> str:
    local_tag = shape_elem.tag.rsplit("}", 1)[-1]
    if local_tag == "graphicFrame":
        if shape_elem.find(f".//{_qn(CHART_NS, 'chart')}") is not None:
            return "chart"
        if shape_elem.find(f".//{_qn(DML_NS, 'tbl')}") is not None:
            return "table"
        return "chart"
    if local_tag == "pic":
        return "image"

    max_sz = 0
    has_text = False
    for rpr in shape_elem.iter(_qn(DML_NS, "rPr")):
        sz_raw = rpr.get("sz")
        if sz_raw and sz_raw.isdigit():
            max_sz = max(max_sz, int(sz_raw))
    for t in shape_elem.iter(_qn(DML_NS, "t")):
        if (t.text or "").strip():
            has_text = True
            break

    if has_text:
        y = box[1] if box else slide_h_emu // 2
        if max_sz >= 2200 or y < int(slide_h_emu * 0.22):
            return "title"
        return "item-"

    if box is not None and (box[2] <= 50000 or box[3] <= 50000):
        return "timeline"
    return "card-"


def _discover_animatable_shapes(
    slide_root: ET.Element,
    slide_w_emu: int,
    slide_h_emu: int,
) -> list[tuple[int, str]]:
    """
    安全探测可注入入场动画的形状列表 [(shape_id, semantic_hint), ...]：
    - 严禁触碰 `!!` 开头的 Morph 锚点对象
    - 跳过隐藏旁白音频形状
    - 跳过覆盖画布 >= 85% 的全屏背景底图/蒙层
    """
    sp_tree = slide_root.find(f"{_qn(PML_NS, 'cSld')}/{_qn(PML_NS, 'spTree')}")
    if sp_tree is None:
        return []

    found: list[tuple[int, str]] = []
    seen_ids: set[int] = set()
    for child in list(sp_tree):
        shape_elem = child
        if child.tag == _qn(MC_NS, "AlternateContent"):
            choice = child.find(_qn(MC_NS, "Choice"))
            if choice is None:
                continue
            nested = next((c for c in list(choice) if c.tag in _SHAPE_TAGS), None)
            if nested is None:
                continue
            shape_elem = nested
        elif child.tag not in _SHAPE_TAGS:
            continue

        shape_id, name, has_audio = _shape_cnvpr_and_audio_check(shape_elem)
        if shape_id is None or shape_id in seen_ids:
            continue
        if name.startswith("!!") or name.startswith("PPT Master narration: ") or has_audio:
            continue

        box = _extract_shape_xfrm_box(shape_elem)
        if box is not None:
            _x, _y, cx, cy = box
            if cx <= 0 or cy <= 0:
                continue
            if (
                cx >= slide_w_emu * _FULL_BLEED_COVERAGE_THRESHOLD
                and cy >= slide_h_emu * _FULL_BLEED_COVERAGE_THRESHOLD
            ):
                continue

        seen_ids.add(shape_id)
        found.append((shape_id, _semantic_hint_for_shape(shape_elem, box, slide_h_emu)))

    return found


def _inject_object_animations(
    slide_xml: str,
    *,
    slide_index: int,
    slide_w_emu: int,
    slide_h_emu: int,
    animate_mode: str,
    animate_duration: float,
    animate_trigger: str,
    transitions_mod: Any,
    animations_mod: Any,
) -> tuple[str, int, float]:
    """为单页注入原生 <p:timing> 入场动画（保留 !! Morph 锚点不动），返回 (新xml, 动画元素数, 动画总时长秒)。"""
    mode = animations_mod.normalize_animation_effect(
        animate_mode, allow_none=True, allow_modes=True
    )
    if mode is None:
        return slide_xml, 0, 0.0
    trigger = animations_mod.normalize_animation_trigger(animate_trigger)

    root = transitions_mod.parse_source_xml(slide_xml)
    shapes = _discover_animatable_shapes(root, slide_w_emu, slide_h_emu)
    if not shapes:
        return slide_xml, 0, 0.0

    # 清除旧的根级 timing / AlternateContent timing 载体（如有）
    for child in list(root):
        if child.tag == _qn(PML_NS, "timing"):
            root.remove(child)
        elif child.tag == _qn(MC_NS, "AlternateContent") and (
            child.find(f".//{_qn(PML_NS, 'timing')}") is not None
        ):
            root.remove(child)

    n = len(shapes)
    if trigger == "with-previous" and n > 1:
        # 并行交错入场：将总错峰跨度收敛在 1.4s 以内，防止多元素页面拖垮旁白节奏
        step_ms = min(90, max(20, 1400 // (n - 1)))
    else:
        step_ms = 0

    targets = []
    for idx, (shape_id, hint) in enumerate(shapes):
        effect = animations_mod.pick_animation_effect(
            mode, idx, offset=slide_index, group_id=hint
        )
        delay_ms = idx * step_ms if trigger == "with-previous" else 0
        targets.append((shape_id, delay_ms, effect, animate_duration))

    timing_fragment = animations_mod.create_sequence_timing_xml(
        targets,
        duration=animate_duration,
        trigger=trigger,
    )
    if not timing_fragment.strip():
        return slide_xml, 0, 0.0

    wrapper = ET.fromstring(
        f'<p:sld xmlns:p="{PML_NS}" xmlns:a="{DML_NS}" xmlns:r="{REL_NS}" '
        f'xmlns:mc="{MC_NS}" xmlns:p14="{P14_NS}">{timing_fragment}</p:sld>'
    )
    timing_elem = wrapper[0]
    ext_idx = next(
        (i for i, child in enumerate(list(root)) if child.tag == _qn(PML_NS, "extLst")),
        len(root),
    )
    root.insert(ext_idx, timing_elem)
    updated_xml = transitions_mod.serialize_source_xml(root, slide_xml).decode("utf-8")
    anim_errors = animations_mod.validate_slide_animation_structure(
        transitions_mod.parse_source_xml(updated_xml),
        require_supported_effects=True,
    )
    if anim_errors:
        raise ValueError(f"对象动画 XML 校验失败: {'; '.join(anim_errors)}")

    if trigger == "with-previous":
        total_anim_sec = ((n - 1) * step_ms) / 1000.0 + animate_duration
    elif trigger == "after-previous":
        total_anim_sec = n * animate_duration
    else:
        total_anim_sec = animate_duration

    return updated_xml, len(targets), total_anim_sec


def _inject_transition_sound_into_slide(
    slide_xml: str,
    *,
    sound_rid: str,
    sound_name: str,
    transitions_mod: Any,
) -> str:
    """将 <p:sndAc> 注入到页面全部 <p:transition>（含 mc:Choice 与 mc:Fallback）。"""
    root = transitions_mod.parse_source_xml(slide_xml)
    carriers = transitions_mod.transition_carriers(root)
    if not carriers:
        transition_elem = ET.Element(_qn(PML_NS, "transition"))
        insert_idx = len(root)
        for i, child in enumerate(list(root)):
            if child.tag in {_qn(PML_NS, "timing"), _qn(PML_NS, "extLst")}:
                insert_idx = i
                break
        root.insert(insert_idx, transition_elem)
        carriers = [transition_elem]

    for carrier in carriers:
        for trans in transitions_mod._transition_elements(carrier):
            for old_snd in [c for c in list(trans) if c.tag == _qn(PML_NS, "sndAc")]:
                trans.remove(old_snd)
            snd_ac = ET.SubElement(trans, _qn(PML_NS, "sndAc"))
            st_snd = ET.SubElement(snd_ac, _qn(PML_NS, "stSnd"))
            ET.SubElement(
                st_snd,
                _qn(PML_NS, "snd"),
                {_qn(REL_NS, "embed"): sound_rid, "name": sound_name},
            )

    updated = transitions_mod.serialize_source_xml(root, slide_xml).decode("utf-8")
    errors = transitions_mod.validate_slide_transition_xml(updated)
    if errors:
        raise ValueError(f"转场音效 XML 校验失败: {'; '.join(errors)}")
    return updated


def _run_narrate(args: argparse.Namespace) -> int:
    input_pptx = Path(args.pptx).expanduser().resolve()
    if not input_pptx.is_file():
        raise FileNotFoundError(f"输入 PPTX 不存在: {input_pptx}")

    output_pptx = (
        Path(args.output).expanduser().resolve()
        if args.output
        else input_pptx.with_name(f"{input_pptx.stem}_narrated.pptx")
    )

    ir_path = Path(args.ir).expanduser().resolve() if args.ir else None
    if ir_path is not None and not ir_path.is_file():
        raise FileNotFoundError(f"IR JSON 文件不存在: {ir_path}")

    notes_dir = Path(args.notes_dir).expanduser().resolve() if args.notes_dir else None
    if notes_dir is not None and not notes_dir.is_dir():
        raise FileNotFoundError(f"notes 目录不存在: {notes_dir}")

    ppt_master_root = resolve_ppt_master_root(args.ppt_master_root)
    mods = _mount_ppt_master_scripts(ppt_master_root)

    transitions_mod = mods["pptx_transitions"]
    animations_mod = mods["pptx_animations"]
    narration_mod = mods["narration"]
    notes_to_audio_mod = mods["notes_to_audio"]
    sound_sync_mod = mods["sound_sync"]
    delivery_mod = mods["pptx_delivery_check"]
    opc_mod = mods["pptx_opc_validation"]

    if args.transition and args.transition not in {"preserve", "none"}:
        transitions_mod.normalize_transition_effect_request(
            args.transition, allow_none=True
        )
    if args.animate and args.animate != "none":
        animations_mod.normalize_animation_effect(
            args.animate, allow_none=True, allow_modes=True
        )

    sound_wav_path: Path | None = None
    sound_display_name: str | None = None
    if args.sound:
        sound_wav_path, sound_display_name = _resolve_sound_file(args.sound, sound_sync_mod)

    work_dir_obj = None
    if args.keep_temp:
        temp_base = Path(tempfile.mkdtemp(prefix="new-ppt-bridge-"))
    else:
        work_dir_obj = tempfile.TemporaryDirectory(prefix="new-ppt-bridge-")
        temp_base = Path(work_dir_obj.name)

    try:
        extract_dir = temp_base / "unpacked"
        extract_dir.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(input_pptx, "r") as zin:
            zin.extractall(extract_dir)

        ordered_slide_parts, slide_w_emu, slide_h_emu = _resolve_ordered_slide_parts(extract_dir)
        slide_count = len(ordered_slide_parts)
        _log(f"[ppt-master-bridge] 已解包 {input_pptx.name} ({slide_count} 页)")

        notes_per_slide = _resolve_notes_per_slide(
            extract_dir,
            ordered_slide_parts,
            ir_path=ir_path,
            notes_dir=notes_dir,
            spoken_text_fn=notes_to_audio_mod.spoken_text,
        )

        audio_work_dir = (
            Path(args.audio_dir).expanduser().resolve()
            if args.audio_dir
            else (temp_base / "audio")
        )
        generated_audio = _synthesize_tts_audio(
            notes_per_slide,
            audio_work_dir,
            provider=args.provider,
            voice=args.voice,
            voice_id=args.voice_id,
            rate=args.rate,
            pitch=args.pitch,
            volume=args.volume,
            notes_to_audio_mod=notes_to_audio_mod,
        )
        if generated_audio:
            _log(
                f"[ppt-master-bridge] 已生成 {len(generated_audio)}/{slide_count} 页语音旁白 ({args.provider})"
            )
        else:
            _log("[ppt-master-bridge] 未检测到可配音的 notes，将仅执行转场/动画/音效/体检管线")

        media_dir = extract_dir / "ppt" / "media"
        media_dir.mkdir(parents=True, exist_ok=True)
        audio_exts_used: dict[str, str] = {}
        package_uses_timings = False

        # 若使用音效，仅写入一次共享音频文件到 ppt/media/
        shared_sound_media_name: str | None = None
        if sound_wav_path is not None:
            wav_bytes = sound_wav_path.read_bytes()
            wav_hash = hashlib.sha256(wav_bytes).hexdigest()[:16]
            shared_sound_media_name = f"transition_sound_{wav_hash}.wav"
            shared_sound_dest = media_dir / shared_sound_media_name
            if not shared_sound_dest.exists():
                shared_sound_dest.write_bytes(wav_bytes)
            audio_exts_used["wav"] = narration_mod.AUDIO_CONTENT_TYPES[".wav"]

        poster_name: str | None = None
        if generated_audio:
            poster_candidate = media_dir / "narration_poster.png"
            if (
                poster_candidate.exists()
                and poster_candidate.read_bytes() != narration_mod.AUDIO_MARKER_PNG_BYTES
            ):
                poster_candidate = _unused_media_path(media_dir, "narration_poster.png")
            if not poster_candidate.exists():
                poster_candidate.write_bytes(narration_mod.AUDIO_MARKER_PNG_BYTES)
            poster_name = poster_candidate.name
            audio_exts_used["png"] = "image/png"

        per_slide_summary: list[dict[str, Any]] = []
        preserved_morph_slides: list[int] = []
        animated_slides: list[int] = []
        narrated_slides: list[int] = []

        for idx, slide_part in enumerate(ordered_slide_parts, 1):
            slide_xml_path = extract_dir / slide_part
            rels_path = _rels_path_for_slide(extract_dir, slide_part)
            slide_xml = slide_xml_path.read_text(encoding="utf-8")

            # Step 0: 防御性清理错位 transition 与重复 cNvPr@id
            slide_xml = _sanitize_slide_xml_for_postprocess(slide_xml, transitions_mod)

            # 若本页需要重新注入旁白，先清理旧旁白载体与关系
            audio_file = generated_audio.get(idx)
            if audio_file is not None:
                slide_xml, removed_rids = narration_mod.remove_narration(slide_xml)
                if removed_rids:
                    _remove_slide_relationships(rels_path, removed_rids)

            # Step 1: 转场处理 —— 未显式指定 --transition 时绝不覆盖已有 <p159:morph>！
            trans_before = transitions_mod.read_slide_transition_xml(slide_xml)
            if args.transition and args.transition != "preserve":
                if args.transition == "none":
                    slide_xml, _ = transitions_mod.apply_slide_motion_xml(
                        slide_xml,
                        enter=transitions_mod.EnterUpdate(policy="none"),
                        advance=transitions_mod.AdvanceUpdate(mode="preserve"),
                    )
                else:
                    slide_xml, _ = transitions_mod.apply_slide_motion_xml(
                        slide_xml,
                        enter=transitions_mod.EnterUpdate(
                            policy="replace",
                            effect=args.transition,
                            duration=args.transition_duration,
                        ),
                        advance=transitions_mod.AdvanceUpdate(mode="preserve"),
                    )
            elif trans_before.canonical_effect == "morph":
                preserved_morph_slides.append(idx)

            # Step 2: 物体入场动画（必须在 inject_narration 之前写入，以保证两者共享同一 <p:timing> 根）
            anim_count = 0
            anim_total_sec = 0.0
            if args.animate and args.animate != "none":
                slide_xml, anim_count, anim_total_sec = _inject_object_animations(
                    slide_xml,
                    slide_index=idx - 1,
                    slide_w_emu=slide_w_emu,
                    slide_h_emu=slide_h_emu,
                    animate_mode=args.animate,
                    animate_duration=args.animate_duration,
                    animate_trigger=args.animate_trigger,
                    transitions_mod=transitions_mod,
                    animations_mod=animations_mod,
                )
                if anim_count > 0:
                    animated_slides.append(idx)

            # Step 3: 注入旁白音频与自动翻页时长
            audio_dur_sec: float | None = None
            advance_after_sec: float | None = None
            trans_summary = transitions_mod.read_slide_transition_xml(slide_xml)
            trans_dur_sec = (
                trans_summary.duration_ms / 1000.0
                if trans_summary.duration_ms is not None
                else 0.0
            )

            if audio_file is not None:
                ext = audio_file.suffix.lower()
                mime = narration_mod.AUDIO_CONTENT_TYPES.get(ext)
                if mime:
                    audio_exts_used[ext.lstrip(".")] = mime
                dest_audio = _unused_media_path(media_dir, f"narration{idx}{ext}")
                shutil.copy2(audio_file, dest_audio)

                media_rid = _append_slide_relationship(
                    rels_path,
                    narration_mod.MEDIA_REL_TYPE,
                    f"../media/{dest_audio.name}",
                )
                audio_rid = _append_slide_relationship(
                    rels_path,
                    narration_mod.AUDIO_REL_TYPE,
                    f"../media/{dest_audio.name}",
                )
                poster_rid = _append_slide_relationship(
                    rels_path,
                    narration_mod.IMAGE_REL_TYPE,
                    f"../media/{poster_name}",
                )

                audio_dur_sec = _probe_duration_seconds(dest_audio, narration_mod)
                if audio_dur_sec is None:
                    raise RuntimeError(
                        f"无法读取音频时长 (请确认 ffprobe 可用): {dest_audio}"
                    )

                lead_in = narration_mod.narration_lead_in_seconds(
                    trans_dur_sec,
                    start_floor=narration_mod.DEFAULT_NARRATION_START_FLOOR,
                )
                shape_id = narration_mod.next_shape_id(slide_xml)
                slide_xml = narration_mod.inject_narration(
                    slide_xml,
                    shape_id=shape_id,
                    shape_name=dest_audio.name,
                    audio_rid=audio_rid,
                    media_rid=media_rid,
                    poster_rid=poster_rid,
                    start_delay=lead_in,
                )
                advance_after_sec = max(
                    lead_in + audio_dur_sec + args.padding,
                    (anim_total_sec + 0.3) if anim_count > 0 else 0.0,
                )
                slide_xml = narration_mod.apply_recorded_timing(
                    slide_xml,
                    advance_after=advance_after_sec,
                    transition_duration=trans_dur_sec or args.transition_duration,
                    transition_effect=None,
                )
                package_uses_timings = True
                narrated_slides.append(idx)
            elif args.auto_advance is not None:
                advance_after_sec = max(
                    float(args.auto_advance),
                    (anim_total_sec + 0.3) if anim_count > 0 else 0.0,
                )
                slide_xml, _ = transitions_mod.apply_slide_motion_xml(
                    slide_xml,
                    enter=transitions_mod.EnterUpdate(policy="preserve"),
                    advance=transitions_mod.AdvanceUpdate(
                        mode="narration", after=advance_after_sec
                    ),
                )
                package_uses_timings = True

            # Step 4: 若开启转场音效，注入 <p:sndAc> 到页面全部 <p:transition>
            if shared_sound_media_name is not None and sound_display_name is not None:
                sound_rid = _append_slide_relationship(
                    rels_path,
                    narration_mod.AUDIO_REL_TYPE,
                    f"../media/{shared_sound_media_name}",
                )
                slide_xml = _inject_transition_sound_into_slide(
                    slide_xml,
                    sound_rid=sound_rid,
                    sound_name=sound_display_name,
                    transitions_mod=transitions_mod,
                )

            slide_xml_path.write_text(slide_xml, encoding="utf-8")
            final_trans = transitions_mod.read_slide_transition_xml(slide_xml)
            per_slide_summary.append({
                "slide": idx,
                "part": slide_part,
                "narrated": audio_file is not None,
                "audioDurationSec": round(audio_dur_sec, 3) if audio_dur_sec is not None else None,
                "advanceAfterSec": round(advance_after_sec, 3) if advance_after_sec is not None else None,
                "transitionEffect": final_trans.canonical_effect or final_trans.effect,
                "animatedShapes": anim_count,
            })

        _ensure_default_content_types(extract_dir, audio_exts_used)

        if package_uses_timings or args.kiosk:
            transitions_mod.set_directory_use_timings(
                extract_dir,
                enabled=True if package_uses_timings else None,
                kiosk=bool(args.kiosk),
            )

        rels_problems = opc_mod.verify_internal_relationships(extract_dir)
        if rels_problems:
            raise RuntimeError(
                "PPTX 内部关系校验失败:\n" + "\n".join(f"  - {p}" for p in rels_problems)
            )

        output_pptx.parent.mkdir(parents=True, exist_ok=True)
        fd, staged_name = tempfile.mkstemp(
            prefix=f".{output_pptx.stem}.",
            suffix=".pptx",
            dir=str(output_pptx.parent),
        )
        os.close(fd)
        staged_path = Path(staged_name)
        delivery_report = None
        try:
            with zipfile.ZipFile(staged_path, "w", zipfile.ZIP_DEFLATED) as zout:
                for file_path in sorted(extract_dir.rglob("*")):
                    if file_path.is_file():
                        zout.write(file_path, file_path.relative_to(extract_dir).as_posix())
            if not args.skip_check:
                delivery_report = delivery_mod.audit_pptx_delivery(staged_path)
                if delivery_report.get("status") == "failed":
                    raise RuntimeError(
                        "输出 PPTX 未通过 pptx_delivery_check 交付体检:\n"
                        + json.dumps(delivery_report.get("errors", []), ensure_ascii=False, indent=2)
                    )
            os.replace(staged_path, output_pptx)
        finally:
            staged_path.unlink(missing_ok=True)

        result: dict[str, Any] = {
            "ok": True,
            "pptMasterRoot": str(ppt_master_root),
            "inputPptx": str(input_pptx),
            "outputPptx": str(output_pptx),
            "slideCount": slide_count,
            "narratedSlides": narrated_slides,
            "animatedSlides": animated_slides,
            "preservedMorphSlides": preserved_morph_slides,
            "provider": args.provider,
            "voice": args.voice_id or args.voice,
            "transition": args.transition or "preserve",
            "animate": args.animate,
            "sound": args.sound,
            "kiosk": bool(args.kiosk),
            "useTimings": package_uses_timings,
            "slides": per_slide_summary,
            "deliveryCheck": (
                {
                    "status": delivery_report.get("status"),
                    "errors": delivery_report.get("errors", []),
                    "advisoriesCount": len(delivery_report.get("advisories", [])),
                    "motion": delivery_report.get("motion"),
                }
                if delivery_report is not None
                else None
            ),
        }
        if args.keep_temp:
            result["tempDir"] = str(temp_base)

        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    finally:
        if work_dir_obj is not None:
            work_dir_obj.cleanup()


def _run_probe(args: argparse.Namespace) -> int:
    ppt_master_root = resolve_ppt_master_root(args.ppt_master_root)
    mods = _mount_ppt_master_scripts(ppt_master_root)
    sound_sync_mod = mods["sound_sync"]

    edge_available = False
    try:
        import edge_tts  # noqa: F401
        edge_available = True
    except ImportError:
        pass

    ffprobe_path = shutil.which("ffprobe")
    sounds = sound_sync_mod._load_sounds(Path(sound_sync_mod._GLOBAL_SOUNDS_DIR))

    payload = {
        "ok": True,
        "python": sys.executable,
        "pptMasterRoot": str(ppt_master_root),
        "scriptsDir": str(mods["scripts_dir"]),
        "lxmlAvailable": LET is not None,
        "edgeTtsAvailable": edge_available,
        "ffprobePath": ffprobe_path,
        "soundCatalogCount": len(sounds),
    }
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Artistic-PPT <-> PPT-Master 统一 Python 能力桥接器"
    )
    parser.add_argument(
        "--ppt-master-root",
        default=None,
        help="显式指定 ppt-master 根目录（覆盖 PPT_MASTER_DIR 环境变量）",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    probe_p = sub.add_parser("probe", help="检测 ppt-master 环境、依赖与音效目录")
    probe_p.add_argument(
        "--ppt-master-root",
        default=None,
        help="显式指定 ppt-master 根目录",
    )

    for cmd_name in ("narrate", "enhance"):
        p = sub.add_parser(
            cmd_name,
            help="为 PPTX 合成语音旁白、保留 Morph/注入转场、入场动画、音效与自动翻页",
        )
        p.add_argument(
            "--ppt-master-root",
            default=None,
            help="显式指定 ppt-master 根目录",
        )
        p.add_argument("--pptx", required=True, help="输入 .pptx 文件路径")
        p.add_argument(
            "-o", "--output", default=None, help="输出 .pptx 路径（默认 <stem>_narrated.pptx）"
        )
        p.add_argument("--ir", default=None, help="SlideDeckIR JSON 路径（优先提取 slides[].notes）")
        p.add_argument("--notes-dir", default=None, help="按页 Markdown notes 目录")
        p.add_argument("--audio-dir", default=None, help="保存生成音频文件的目录")
        p.add_argument(
            "--voice",
            default="zh-CN-XiaoxiaoNeural",
            help="TTS 音色名称（默认 zh-CN-XiaoxiaoNeural）",
        )
        p.add_argument("--voice-id", default=None, help="云端 TTS 提供商音色 ID")
        p.add_argument(
            "--provider",
            choices=["edge", "minimax", "qwen", "cosyvoice", "elevenlabs", "openai"],
            default="edge",
            help="TTS 提供商（默认 edge）",
        )
        p.add_argument("--rate", default="+0%", help="edge-tts 语速（默认 +0%%）")
        p.add_argument("--pitch", default="+0Hz", help="edge-tts 音高（默认 +0Hz）")
        p.add_argument("--volume", default="+0%", help="edge-tts 音量（默认 +0%%）")
        p.add_argument(
            "--padding",
            type=float,
            default=0.5,
            help="每页旁白播完后的留白秒数（默认 0.5）",
        )
        p.add_argument(
            "--auto-advance",
            type=float,
            default=None,
            help="无旁白页面可选自动翻页停留秒数",
        )
        p.add_argument(
            "--transition",
            default=None,
            help="转场效果（如 fade/push/none；默认不指定，严格保留原 Morph 转场）",
        )
        p.add_argument(
            "--transition-duration",
            type=float,
            default=0.6,
            help="显式指定 --transition 时的转场时长（秒，默认 0.6）",
        )
        p.add_argument(
            "--animate",
            default="none",
            help="对象入场动画模式或预设（如 auto/mixed/entrance_fade/none，默认 none）",
        )
        p.add_argument(
            "--animate-duration",
            type=float,
            default=0.4,
            help="单个对象入场动画时长（秒，默认 0.4）",
        )
        p.add_argument(
            "--animate-trigger",
            choices=["with-previous", "after-previous", "on-click"],
            default="with-previous",
            help="对象入场触发方式（默认 with-previous 交错并行入场）",
        )
        p.add_argument(
            "--sound",
            default=None,
            help="转场音效 ID（如 kenney-interface/click_001）或本地 .wav 路径",
        )
        p.add_argument("--kiosk", action="store_true", help="启用循环 Kiosk 展台模式")
        p.add_argument("--keep-temp", action="store_true", help="保留解包与音频临时目录")
        p.add_argument("--skip-check", action="store_true", help="跳过末尾 pptx_delivery_check")

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        if args.command == "probe":
            return _run_probe(args)
        if args.command in ("narrate", "enhance"):
            return _run_narrate(args)
        parser.error(f"未知子命令: {args.command}")
        return 2
    except Exception as exc:
        print(
            json.dumps(
                {"ok": False, "error": str(exc), "type": type(exc).__name__},
                ensure_ascii=False,
            ),
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
