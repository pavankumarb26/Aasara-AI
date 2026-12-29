import re

_ORDINALS_EN = {
    1: "First",
    2: "Second",
    3: "Third",
    4: "Fourth",
    5: "Fifth",
    6: "Sixth",
    7: "Seventh",
    8: "Eighth",
    9: "Ninth",
    10: "Tenth",
}

_TELUGU_RE = re.compile(r"[\u0c00-\u0c7f]")


def _ensure_terminal_punctuation(line: str) -> str:
    s = line.strip()
    if not s:
        return ""
    if s[-1] not in ".!?।,:;":
        return s + "."
    return s


def clean_text_for_tts(text: str) -> str:
    """
    Convert Markdown-formatted assistant text into clean, natural spoken sentences
    for Text-to-Speech while preserving all Telugu, Tenglish, English words,
    numbers, amounts, and dates. Does NOT modify the displayed chat text.
    """
    if not text or not text.strip():
        return ""

    cleaned = text.replace("\r\n", "\n").replace("\r", "\n")

    # Remove fenced code blocks' triple backticks (keep inner text if any)
    cleaned = re.sub(r"```[a-zA-Z0-9_-]*\n?", "", cleaned)
    cleaned = cleaned.replace("```", "")

    # Strip HTML tags if present
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)

    # Markdown links: [Title](https://example.com) -> Title
    cleaned = re.sub(r"\[([^\]]+)\]\((?:https?://|mailto:|tel:)[^)]+\)", r"\1", cleaned)
    # Remove bare URLs in parentheses like (https://example.com)
    cleaned = re.sub(r"\(\s*https?://[^)\s]+\s*\)", "", cleaned)
    # Remove standalone bare URLs so TTS doesn't spell out https colon slash slash
    cleaned = re.sub(r"https?://\S+", "", cleaned)

    # Remove inline code backticks and strikethrough/bold/italic markers
    cleaned = cleaned.replace("`", "")
    cleaned = re.sub(r"\*\*\*([^*]+)\*\*\*", r"\1", cleaned)
    cleaned = re.sub(r"\*\*([^*]+)\*\*", r"\1", cleaned)
    cleaned = re.sub(r"\*([^*\n]+)\*", r"\1", cleaned)
    cleaned = re.sub(r"__([^_]+)__", r"\1", cleaned)
    cleaned = re.sub(r"(?<!\w)_([^_\n]+)_(?!\w)", r"\1", cleaned)
    cleaned = re.sub(r"~~([^~]+)~~", r"\1", cleaned)

    # Remove stray asterisks or hash symbols not part of words
    cleaned = cleaned.replace("**", "").replace("__", "")

    is_telugu = bool(_TELUGU_RE.search(cleaned))

    spoken_lines: list[str] = []
    for raw_line in cleaned.split("\n"):
        line = raw_line.strip()
        if not line:
            continue

        # Markdown horizontal rules
        if re.match(r"^[-*_]{3,}$", line):
            continue

        # Blockquotes
        line = re.sub(r"^>\s*", "", line)

        # Headings: # Heading -> Heading.
        heading_match = re.match(r"^#{1,6}\s+(.+)$", line)
        if heading_match:
            line = heading_match.group(1).strip()
            spoken_lines.append(_ensure_terminal_punctuation(line))
            continue

        # Ordered list: 1. Aadhaar Card -> First, Aadhaar Card. (or clean sentence in Telugu)
        ordered_match = re.match(r"^(\d+)[.)]\s+(.+)$", line)
        if ordered_match:
            num = int(ordered_match.group(1))
            item_text = ordered_match.group(2).strip()
            if not is_telugu and num in _ORDINALS_EN:
                prefix = f"{_ORDINALS_EN[num]}, "
            elif not is_telugu and num > 10:
                prefix = "Next, "
            else:
                prefix = ""
            spoken_lines.append(_ensure_terminal_punctuation(f"{prefix}{item_text}"))
            continue

        # Unordered bullet list: - Item / * Item / • Item -> Item.
        bullet_match = re.match(r"^[-*•+]\s+(.+)$", line)
        if bullet_match:
            item_text = bullet_match.group(1).strip()
            spoken_lines.append(_ensure_terminal_punctuation(item_text))
            continue

        # Strip any remaining stray markdown symbols
        line = re.sub(r"[#*`~|]", "", line).strip()
        if line:
            spoken_lines.append(_ensure_terminal_punctuation(line))

    result = " ".join(spoken_lines)
    # Normalize multiple spaces and repeated punctuation
    result = re.sub(r"\s+", " ", result).strip()
    result = re.sub(r"\.{2,}", ".", result)
    return result


def split_text_for_tts(text: str, max_chars: int = 450) -> list[str]:
    """
    Split cleaned text into sequential chunks <= max_chars at natural sentence
    boundaries without ever discarding or truncating any part of the response.
    """
    clean = (text or "").strip()
    if not clean:
        return []
    if len(clean) <= max_chars:
        return [clean]

    # Split at sentence boundaries (. ! ? ।) followed by whitespace
    sentences = re.split(r"(?<=[.!?।])\s+", clean)
    chunks: list[str] = []
    current = ""

    for sentence in sentences:
        s = sentence.strip()
        if not s:
            continue

        # If a single sentence exceeds max_chars, split cleanly at comma/word boundaries
        if len(s) > max_chars:
            if current:
                chunks.append(current.strip())
                current = ""
            words = s.split(" ")
            part = ""
            for w in words:
                if len(part) + len(w) + 1 <= max_chars:
                    part = f"{part} {w}".strip()
                else:
                    if part:
                        chunks.append(part)
                    part = w
            if part:
                chunks.append(part)
            continue

        if len(current) + len(s) + 1 <= max_chars:
            current = f"{current} {s}".strip()
        else:
            if current:
                chunks.append(current.strip())
            current = s

    if current:
        chunks.append(current.strip())

    return chunks
