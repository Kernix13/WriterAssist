// 将光标索引规范化为 [0, text.length] 范围内的整数。
function normalizeCursor(text, cursorPos) {
    const pos = typeof cursorPos === "number" && !Number.isNaN(cursorPos)
        ? Math.trunc(cursorPos)
        : 0;
    return Math.max(0, Math.min(pos, text.length));
}

// 计算当前光标所在逻辑行（以 \n 分隔，并兼容 \r\n）的行首索引。
export function getLineStartIndex(text, cursorPos) {
    const clampedPos = normalizeCursor(text, cursorPos);
    if (clampedPos === 0) {
        return 0;
    }
    const prevNewline = text.lastIndexOf("\n", clampedPos - 1);
    return prevNewline === -1 ? 0 : prevNewline + 1;
}

// 计算当前光标所在逻辑行的行尾索引（不含 \n 或成对的 \r\n）。
export function getLineEndIndex(text, cursorPos) {
    const clampedPos = normalizeCursor(text, cursorPos);
    const nextNewline = text.indexOf("\n", clampedPos);
    if (nextNewline === -1) {
        return text.length;
    }
    if (nextNewline > 0 && text[nextNewline - 1] === "\r") {
        return nextNewline - 1;
    }
    return nextNewline;
}
