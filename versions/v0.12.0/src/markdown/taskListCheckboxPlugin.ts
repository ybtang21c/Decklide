import type { MarkdownIt as MarkdownItType, Token } from 'markdown-it';

const CHECKED_INPUT =
  '<input class="task-list-item-checkbox" checked="" disabled="" type="checkbox">';
const UNCHECKED_INPUT =
  '<input class="task-list-item-checkbox" disabled="" type="checkbox">';

/**
 * markdown-it-task-lists generates its checkbox as an html_inline token. The
 * raw HTML whitelist intentionally rejects arbitrary <input> markup, so turn
 * only the fixed plugin-generated checkbox into a dedicated safe token.
 */
export function taskListCheckboxPlugin(md: MarkdownItType): void {
  md.core.ruler.after('github-task-lists', 'ds_task_list_checkboxes', (state) => {
    const tokens = state.tokens;
    for (let index = 0; index < tokens.length; index += 1) {
      const inline = tokens[index];
      if (inline.type !== 'inline' || !inline.children?.length) continue;
      const first = inline.children[0];
      if (!first || first.type !== 'html_inline') continue;
      if (first.content !== CHECKED_INPUT && first.content !== UNCHECKED_INPUT) {
        continue;
      }
      const paragraph = tokens[index - 1];
      const listItem = tokens[index - 2];
      if (
        paragraph?.type !== 'paragraph_open' ||
        listItem?.type !== 'list_item_open' ||
        !String(listItem.attrGet('class') ?? '').split(/\s+/).includes('task-list-item')
      ) {
        continue;
      }
      const checkbox: Token = new state.Token('ds_task_checkbox', '', 0);
      checkbox.meta = { checked: first.content === CHECKED_INPUT };
      inline.children[0] = checkbox;
    }
    return true;
  });

  md.renderer.rules.ds_task_checkbox = (tokens, index) => {
    const checked = Boolean(
      (tokens[index].meta as { checked?: boolean } | undefined)?.checked,
    );
    return checked
      ? '<input class="task-list-item-checkbox" checked="" disabled="" type="checkbox">'
      : '<input class="task-list-item-checkbox" disabled="" type="checkbox">';
  };
}
