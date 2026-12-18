export const SAMPLE_FILE_NAME = 'Decklide-demo.md';

/**
 * Built-in sample content is original to Decklide. It intentionally uses the
 * legacy global-command header (no leading YAML block) so readers can try the
 * same code path as existing Deckset-style Markdown files.
 */
export const SAMPLE_DECK = `title: Decklide · 只读演示
theme: Quarto, 1
build-lists: true
slidenumbers: true
slidecount: true
footer: Decklide · 外部编辑器写作，浏览器只读呈现
aspect-ratio: 16:9

# [fit] Decklide

## 外部编辑器写作，浏览器只读呈现

^ 你正在查看内置示例。编辑在外部编辑器中进行，Decklide 只负责只读展示与实时刷新。

---

## 这一版关心什么

- 默认全片网格，双击卡片进入单页
- 外部编辑器保存后自动刷新
- 主题可视觉编辑，也可切换高级 JSON
- 公式、图片、代码和演讲者视图都在本地完成

---

[.build-lists: false]

## 内容留在 Markdown 里

本页关闭了列表构建，方便一次看清全部要点：

- Markdown 是唯一内容真源
- 应用不会写回源文件
- 主题选择只影响当前查看会话

::: center color="#3d4ccf" size="1.08"
**结构在源文件，呈现交给 Decklide。**
:::

---

## 公式与中文

行内公式：$e^{i\\pi}+1=0$，以及带中文文本的公式：

$$\\operatorname{softmax}(z_i)=\\frac{e^{z_i}}{\\sum_{j=1}^{n}e^{z_j}}$$

在公式文本中使用中文：$\\text{这是一个只读演示}$。

---

## 代码只读，也能被看见

[.code-highlight: 3-4]
[.code-highlight: 5]

\`\`\`python
from math import exp

def softmax(values):
    total = sum(exp(v) for v in values)
    return [exp(v) / total for v in values]
\`\`\`

局部强调：[临时颜色]{color="#3d4ccf" weight="700"} 只作用于这一小段文字。

---

## 六套原创主题

| 主题家族 | 配色变体 | 适合场景 |
| --- | --- | --- |
| Quarto | Ivory / Dusk / Press | 讲座、编辑感叙事 |
| Monolith | Obsidian / Midnight / Terminal | 技术、产品 |
| Quiet | Paper / Fog / Sand | 极简、留白 |
| Kestrel | Cobalt / Ember / Citrus | 发布、宣言 |
| Studio | Linen / Clay / Moss | 设计与创意 |
| Academy | Oxford / Slate / Parchment | 教学、论文 |

^ 主题面板会展示这六套原创主题；Deckset 的常见主题名通过映射表转为本应用主题，并在报告里说明。

---

## 两个入口，一份 Markdown

[.column]
### 写作
外部编辑器写作与保存。

保存即刷新，Decklide 从不写回。

[.column: width(2)]
### 阅读
全片网格、单页、放映、演讲者窗口与导出共用同一份解析。

主题编辑只存在于浏览器主题库，不会改变 Markdown。

[.end-columns]

---

## 保存之后

1. 在外部编辑器中保存 Markdown。
2. Chromium 中的 Decklide 会重新读取并更新网格、单页与放映。
3. 按空格在单页和全片网格之间切换；按方向键翻页。

^ 谢谢使用 Decklide。
`;
