"""
文本归一化
审核匹配的预处理：把各种绕过变体收敛到同一个写法

设计要点
--------
1. **零第三方依赖**。只依赖标准库 unicodedata。
   归一化要覆盖的是「刻意规避」而不是「自然语言 Understanding」，
   精心维护的字符映射表比引入 jieba / pypinyin 更可控、更可测。
   确实需要分词或拼音级别能力时，在 NORMALIZE_STEPS 里追加一步即可，
   不要重写调用方。

2. **词表和输入走同一条管线**。词表加载时对每个词条做一次 normalize，
   运行时对输入文本做一次 normalize，两边落到同一个表示后，
   命中判定退化成一次 substring 查询。这样新增一种变体只需往表里加一行，
   不需要往词表里重复写「微信 / 薇信 / 嶶信」这些同义词。

3. **顺序不可调换**。NFKC 会把全角兼容字符折叠成半角，必须先于自定义映射；
   变体映射又必须先于去分隔符，否则「微 信」里的空格会挡住 薇→微 之后的整词匹配。
"""

from __future__ import annotations

import unicodedata

__all__ = ["normalize", "strip_separators"]

# ---------------------------------------------------------------------------
# 变体字符映射
#
# 只收录「明确被用来绕过审核」的写法，不收一切同音字。收得太宽会把正常
# 内容误伤掉，而误伤的代价比漏放更高（用户被无缘无故拒绝后会流失）。
# ---------------------------------------------------------------------------

# 繁体 → 简体（常见商业/社交场景用字）
_TRADITIONAL_TO_SIMPLIFIED: dict[str, str] = {
    "個": "个", "網": "网", "買": "买", "賣": "卖", "聯": "联",
    "資": "资", "訊": "讯", "電": "电", "時": "时", "產": "产",
    "優": "优", "質": "质", "錢": "钱", "場": "场", "團": "团",
    "廣": "广", "務": "务", "業": "业", "營": "营", "詢": "询",
}

# 形近 / 同音 / 替换用字 → 规范写法
_VARIANT_TO_CANONICAL: dict[str, str] = {
    # 微信相关
    "薇": "微", "嶶": "微", "溦": "微", "徾": "微",
    "伩": "信", "訫": "信", "芯": "信",
    # 联系方式相关
    "扣": "q", "釦": "q",
    "加": "加",
    # 常见形近替换
    "色": "色", "情": "情",
}

# 字母的数字/符号替身（NFKC 处理不到的刻意替换）
_LEET_MAP: dict[str, str] = {
    "0": "o", "⓪": "o",
    "1": "l", "①": "l",
    "3": "e",
    "4": "a",
    "5": "s",
    "7": "t",
    "@": "a",
    "$": "s",
    "!": "i",
}

# 归一化的联合映射表（一次性构建，避免每次调用重复合并）
_VARIANT_MAP: dict[str, str] = {
    **_TRADITIONAL_TO_SIMPLIFIED,
    **_VARIANT_TO_CANONICAL,
}

# ---------------------------------------------------------------------------
# 短语级变体映射
#
# 单字符表解决不了「V信」「VX」这类：把 v 直接映射成 微 会波及所有含 v 的正常文本
# （vip、video、v1）。所以再补一层短语替换，精度高得多。
#
# 放在**去分隔符之后**执行，这样「V 信」「V-信」也能先收敛成 v信 再命中。
# key 必须已经是「小写且无分隔符」的形态。匹配时长串优先，避免 wx 抢先吃掉 wx号。
# ---------------------------------------------------------------------------

_PHRASE_MAP: tuple[tuple[str, str], ...] = (
    ("微信号", "微信"),
    ("wx号", "微信"),
    ("vx号", "微信"),
    ("vx", "微信"),
    ("wx", "微信"),
    ("v信", "微信"),
    ("加v", "微信"),
    ("扣扣号", "qq号"),
    ("扣扣", "qq号"),
)

# 长串优先
_PHRASE_MAP = tuple(sorted(_PHRASE_MAP, key=lambda kv: len(kv[0]), reverse=True))


def _apply_phrases(text: str) -> str:
    """按短语表做整串替换（长串优先）"""
    result = text
    for src, dst in _PHRASE_MAP:
        if src in result:
            result = result.replace(src, dst)
    return result


# 参与干扰移除的字符（防「微 信」「微-信」这类插空绕过）
_SEPARATORS = (" ", "\t", "\n", "\r", "-", "_", ".", "·", "•", "　", "​", "﻿")


def _strip_invisible(text: str) -> str:
    """移除零宽字符与 Unicode 格式字符（Cf 类）"""
    return "".join(ch for ch in text if unicodedata.category(ch) != "Cf")


def strip_separators(text: str) -> str:
    """移除空白与常见分隔符，用于防御插空拆分绕过

    只在**紧凑匹配副本**上使用，不要把它的结果直接落库或展示。
    """
    result = text
    for sep in _SEPARATORS:
        result = result.replace(sep, "")
    return result


def normalize(text: str, leet: bool = False) -> str:
    """把输入文本归一化为可比对的标准形式

    步骤：移除隐形字符 → NFKC → 变体映射 → leet → 小写 → 去分隔符 → 短语替换。

    Args:
        text: 原始文本
        leet: 是否启用 leetspeak 折叠（0→o、1→l 等）。默认关闭，
              因为它在数字密集场景（如「50元」）误伤率很高，只在
              确有绕过的业务场景按需开启。

    Returns:
        归一化后的文本
    """
    if not text:
        return ""

    # 1. 去掉零宽 / 隐形字符（它们纯粹是用来打断匹配的）
    result = _strip_invisible(text)

    # 2. NFKC：全角转半角、兼容字符折叠、连字拆分
    #    必须在自定义映射之前，否则自定义表要handle重复覆盖全角
    result = unicodedata.normalize("NFKC", result)

    # 3. 繁简 / 形近变体映射到规范写法
    result = "".join(_VARIANT_MAP.get(ch, ch) for ch in result)

    # 4. leetspeak 折叠（可选）
    if leet:
        result = "".join(_LEET_MAP.get(ch, ch) for ch in result)

    # 5. 英文统一小写
    result = result.lower()

    # 6. 去掉空白与分隔符，让「微 信」收敛成「微信」
    result = strip_separators(result)

    # 7. 短语级变体（V信 / VX / wx → 微信）。必须在去分隔符之后，
    #    否则「V 信」里的空格会挡住整串匹配
    result = _apply_phrases(result)

    return result
