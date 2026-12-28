import assert from "node:assert/strict";
import test from "node:test";
import { getLineEndIndex, getLineStartIndex } from "../js/navigation.js";

function createElementStub(id = "") {
    const listeners = new Map();
    return {
        id,
        value: "",
        textContent: "",
        innerHTML: "",
        className: "",
        children: [],
        classList: {
            add() {},
            remove() {},
            toggle() {},
            contains() {
                return false;
            },
        },
        append() {},
        addEventListener(event, handler) {
            if (!listeners.has(event)) {
                listeners.set(event, []);
            }
            listeners.get(event).push(handler);
        },
        dispatch(event) {
            for (const handler of listeners.get(event) ?? []) {
                handler({ target: this });
            }
        },
    };
}

function createTextBoxMock(initialValue, selectionStart, selectionEnd) {
    let value = initialValue;
    let valueWriteCount = 0;
    let focusCount = 0;
    const selectionCalls = [];
    const calls = [];
    const mock = {
        get value() {
            return value;
        },
        set value(nextValue) {
            valueWriteCount += 1;
            value = nextValue;
        },
        selectionStart,
        selectionEnd,
        focus() {
            focusCount += 1;
            calls.push(["focus"]);
        },
        setSelectionRange(start, end) {
            selectionCalls.push([start, end]);
            calls.push(["setSelectionRange", start, end]);
            mock.selectionStart = start;
            mock.selectionEnd = end;
        },
        get valueWriteCount() {
            return valueWriteCount;
        },
        get focusCount() {
            return focusCount;
        },
        get selectionCalls() {
            return selectionCalls;
        },
        get calls() {
            return calls;
        },
        reset(nextValue, start, end) {
            value = nextValue;
            valueWriteCount = 0;
            focusCount = 0;
            selectionCalls.length = 0;
            calls.length = 0;
            mock.selectionStart = start;
            mock.selectionEnd = end;
        },
    };
    return mock;
}

async function loadMainWithDomStub() {
    const elements = new Map();
    const textBox = createTextBoxMock("", 0, 0);
    elements.set("text-box", textBox);

    const prevDocument = globalThis.document;
    const prevWindow = globalThis.window;

    globalThis.document = {
        getElementById(id) {
            if (!elements.has(id)) {
                elements.set(id, createElementStub(id));
            }
            return elements.get(id);
        },
        createElement(tag) {
            return createElementStub(tag);
        },
        createTextNode(text) {
            return { textContent: text };
        },
        querySelectorAll() {
            return [];
        },
        getElementsByClassName() {
            return [];
        },
    };
    globalThis.window = {
        addEventListener() {},
    };

    try {
        await import("../js/main.js?test=home-end");
    } finally {
        globalThis.document = prevDocument;
        globalThis.window = prevWindow;
    }

    return {
        textBox,
        homeButton: elements.get("homekey"),
        endButton: elements.get("end"),
    };
}

test("单行文本与越界光标夹紧", () => {
    const text = "hello";
    for (const pos of [-5, 0, 2, 5, 99]) {
        assert.equal(getLineStartIndex(text, pos), 0);
        assert.equal(getLineEndIndex(text, pos), 5);
    }
});

test("多行文本（LF）：首行、中间行、末行的行首/行中/行尾", () => {
    const text = "alpha\nbeta\ngamma";
    // 首行: [0, 5]
    for (const pos of [0, 3, 5]) {
        assert.equal(getLineStartIndex(text, pos), 0);
        assert.equal(getLineEndIndex(text, pos), 5);
    }
    // 中间行: [6, 10]
    for (const pos of [6, 8, 10]) {
        assert.equal(getLineStartIndex(text, pos), 6);
        assert.equal(getLineEndIndex(text, pos), 10);
    }
    // 末行: [11, 16]
    for (const pos of [11, 13, 16]) {
        assert.equal(getLineStartIndex(text, pos), 11);
        assert.equal(getLineEndIndex(text, pos), 16);
    }
});

test("空文本、纯换行、以换行开头和结尾边界", () => {
    assert.equal(getLineStartIndex("", 0), 0);
    assert.equal(getLineEndIndex("", 0), 0);

    // "\n" -> 第 1 行为空行 [0, 0]，第 2 行为空行 [1, 1]
    assert.equal(getLineStartIndex("\n", 0), 0);
    assert.equal(getLineEndIndex("\n", 0), 0);
    assert.equal(getLineStartIndex("\n", 1), 1);
    assert.equal(getLineEndIndex("\n", 1), 1);

    // "\n\n" -> 三个空行分别在 0、1、2
    for (const pos of [0, 1, 2]) {
        assert.equal(getLineStartIndex("\n\n", pos), pos);
        assert.equal(getLineEndIndex("\n\n", pos), pos);
    }

    // "\nabc" 光标在 0 时必须返回 0，防止 lastIndexOf("\n", -1) 陷阱
    assert.equal(getLineStartIndex("\nabc", 0), 0);
    assert.equal(getLineEndIndex("\nabc", 0), 0);
    assert.equal(getLineStartIndex("\nabc", 1), 1);
    assert.equal(getLineStartIndex("\nabc", 3), 1);
    assert.equal(getLineEndIndex("\nabc", 1), 4);

    // "abc\n" 末尾空行
    assert.equal(getLineStartIndex("abc\n", 3), 0);
    assert.equal(getLineEndIndex("abc\n", 3), 3);
    assert.equal(getLineStartIndex("abc\n", 4), 4);
    assert.equal(getLineEndIndex("abc\n", 4), 4);
});

test("CRLF 换行边界（含光标落在 \\r 与 \\n 之间）", () => {
    const text = "abc\r\n\r\ndef";
    // 第一行 "abc": [0, 3]，光标在 4（\r 与 \n 之间）仍归属第一行
    for (const pos of [0, 2, 3, 4]) {
        assert.equal(getLineStartIndex(text, pos), 0);
        assert.equal(getLineEndIndex(text, pos), 3);
    }
    // 第二行空行: [5, 5]，光标在 6（\r 与 \n 之间）仍归属第二行
    for (const pos of [5, 6]) {
        assert.equal(getLineStartIndex(text, pos), 5);
        assert.equal(getLineEndIndex(text, pos), 5);
    }
    // 第三行 "def": [7, 10]
    for (const pos of [7, 8, 10]) {
        assert.equal(getLineStartIndex(text, pos), 7);
        assert.equal(getLineEndIndex(text, pos), 10);
    }

    // 以 CRLF 开头
    assert.equal(getLineStartIndex("\r\nabc", 0), 0);
    assert.equal(getLineEndIndex("\r\nabc", 0), 0);
    assert.equal(getLineStartIndex("\r\nabc", 1), 0);
    assert.equal(getLineEndIndex("\r\nabc", 1), 0);
    assert.equal(getLineStartIndex("\r\nabc", 2), 2);
    assert.equal(getLineEndIndex("\r\nabc", 2), 5);

    // 末尾孤立 \r（无后续 \n）不作为换行拆分
    assert.equal(getLineEndIndex("abc\r", 0), 4);
});

test("非法、小数与非有限 cursorPos 的规范化与一致性", () => {
    const casesForLeadingNewline = [
        [Number.NaN, 0, 0],
        [0.5, 0, 0],
        [-0.5, 0, 0],
        [undefined, 0, 0],
        ["bad", 0, 0],
        [Symbol("cursor"), 0, 0],
        [null, 0, 0],
        [Number.NEGATIVE_INFINITY, 0, 0],
        [Number.POSITIVE_INFINITY, 1, 4],
        [1.9, 1, 4],
    ];
    for (const [cursorPos, expectedStart, expectedEnd] of casesForLeadingNewline) {
        const text = "\nabc";
        const start = getLineStartIndex(text, cursorPos);
        const end = getLineEndIndex(text, cursorPos);
        assert.ok(0 <= start && start <= end && end <= text.length);
        assert.equal(start, expectedStart);
        assert.equal(end, expectedEnd);
    }

    const casesForMultiLine = [
        [Number.NaN, 0, 1],
        [0.5, 0, 1],
        [-0.5, 0, 1],
        [undefined, 0, 1],
        ["bad", 0, 1],
        [Symbol("cursor"), 0, 1],
        [null, 0, 1],
        [Number.NEGATIVE_INFINITY, 0, 1],
        [Number.POSITIVE_INFINITY, 4, 5],
        [2.9, 2, 3],
    ];
    for (const [cursorPos, expectedStart, expectedEnd] of casesForMultiLine) {
        const text = "a\nb\nc";
        const start = getLineStartIndex(text, cursorPos);
        const end = getLineEndIndex(text, cursorPos);
        assert.ok(0 <= start && start <= end && end <= text.length);
        assert.equal(start, expectedStart);
        assert.equal(end, expectedEnd);
    }
});

test("DOM 处理器（main.js）：无选区、有选区折叠、调用顺序与不改写 textBox.value", async () => {
    const { textBox, homeButton, endButton } = await loadMainWithDomStub();

    // 多行中间无选区：setSelectionRange 严格早于 focus 调用
    textBox.reset("first\nsecond\nthird", 9, 9);
    homeButton.dispatch("click");
    assert.equal(textBox.selectionStart, 6);
    assert.equal(textBox.selectionEnd, 6);
    assert.equal(textBox.focusCount, 1);
    assert.equal(textBox.valueWriteCount, 0);
    assert.deepEqual(textBox.selectionCalls, [[6, 6]]);
    assert.deepEqual(textBox.calls, [["setSelectionRange", 6, 6], ["focus"]]);

    textBox.reset("first\nsecond\nthird", 9, 9);
    endButton.dispatch("click");
    assert.equal(textBox.selectionStart, 12);
    assert.equal(textBox.selectionEnd, 12);
    assert.equal(textBox.focusCount, 1);
    assert.equal(textBox.valueWriteCount, 0);
    assert.deepEqual(textBox.selectionCalls, [[12, 12]]);
    assert.deepEqual(textBox.calls, [["setSelectionRange", 12, 12], ["focus"]]);

    // 跨行有选区：Home 基于 selectionStart 所在行行首折叠，End 基于 selectionEnd 所在行行尾折叠
    textBox.reset("first\nsecond\nthird", 8, 15);
    homeButton.dispatch("click");
    assert.equal(textBox.selectionStart, 6);
    assert.equal(textBox.selectionEnd, 6);
    assert.equal(textBox.focusCount, 1);
    assert.equal(textBox.valueWriteCount, 0);
    assert.deepEqual(textBox.selectionCalls, [[6, 6]]);
    assert.deepEqual(textBox.calls, [["setSelectionRange", 6, 6], ["focus"]]);

    textBox.reset("first\nsecond\nthird", 2, 9);
    endButton.dispatch("click");
    assert.equal(textBox.selectionStart, 12);
    assert.equal(textBox.selectionEnd, 12);
    assert.equal(textBox.focusCount, 1);
    assert.equal(textBox.valueWriteCount, 0);
    assert.deepEqual(textBox.selectionCalls, [[12, 12]]);
    assert.deepEqual(textBox.calls, [["setSelectionRange", 12, 12], ["focus"]]);

    // 以换行开头且光标在 0
    textBox.reset("\nabc", 0, 0);
    homeButton.dispatch("click");
    assert.equal(textBox.selectionStart, 0);
    assert.equal(textBox.selectionEnd, 0);
    assert.equal(textBox.valueWriteCount, 0);
    assert.deepEqual(textBox.calls, [["setSelectionRange", 0, 0], ["focus"]]);

    // CRLF 选区与行尾（停在 \r 之前）
    textBox.reset("one\r\ntwo\r\nthree", 6, 7);
    endButton.dispatch("click");
    assert.equal(textBox.selectionStart, 8);
    assert.equal(textBox.selectionEnd, 8);
    assert.equal(textBox.valueWriteCount, 0);
    assert.deepEqual(textBox.calls, [["setSelectionRange", 8, 8], ["focus"]]);

    textBox.reset("one\r\ntwo\r\nthree", 6, 12);
    homeButton.dispatch("click");
    assert.equal(textBox.selectionStart, 5);
    assert.equal(textBox.selectionEnd, 5);
    assert.equal(textBox.valueWriteCount, 0);
    assert.deepEqual(textBox.calls, [["setSelectionRange", 5, 5], ["focus"]]);
});
