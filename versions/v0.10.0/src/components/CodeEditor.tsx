import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { basicSetup } from 'codemirror';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { json } from '@codemirror/lang-json';

export interface CodeEditorHandle {
  goToLine(line: number): void;
  focus(): void;
}

interface CodeEditorProps {
  value: string;
  onChange?: (value: string) => void;
  onCursorLineChange?: (line: number) => void;
  language?: 'json';
  ariaLabel?: string;
  className?: string;
}

const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: 'transparent',
    color: 'var(--ui-ink)',
    fontSize: '14px',
  },
  '.cm-scroller': {
    fontFamily:
      '"JetBrains Mono", "Noto Sans SC Variable", ui-monospace, monospace',
    lineHeight: '1.68',
    overflow: 'auto',
  },
  '.cm-content': {
    padding: '18px 0 96px',
    caretColor: 'var(--ui-accent)',
  },
  '.cm-line': {
    padding: '0 22px 0 12px',
  },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    border: 'none',
    color: 'var(--ui-muted-2)',
    paddingLeft: '10px',
  },
  '.cm-lineNumbers .cm-gutterElement': {
    padding: '0 12px 0 8px',
    minWidth: '42px',
  },
  '.cm-activeLine': {
    backgroundColor: 'rgba(201, 91, 51, 0.045)',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'transparent',
    color: 'var(--ui-accent)',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
    backgroundColor: 'rgba(201, 91, 51, 0.19) !important',
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: 'var(--ui-accent)',
  },
  '.cm-foldPlaceholder': {
    backgroundColor: 'transparent',
    border: 'none',
    color: 'var(--ui-muted)',
  },
  '.cm-tooltip': {
    border: '1px solid var(--ui-border-strong)',
    backgroundColor: 'var(--ui-surface)',
    color: 'var(--ui-ink)',
    borderRadius: '8px',
    boxShadow: '0 14px 40px rgba(26, 22, 17, 0.18)',
    overflow: 'hidden',
  },
  '.cm-tooltip-autocomplete ul li[aria-selected]': {
    backgroundColor: 'rgba(201, 91, 51, 0.12)',
    color: 'var(--ui-ink)',
  },
  '.cm-searchMatch': {
    backgroundColor: 'rgba(236, 168, 72, 0.32)',
  },
  '.cm-searchMatch.cm-searchMatch-selected': {
    backgroundColor: 'rgba(201, 91, 51, 0.32)',
  },
});

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  function CodeEditor(
    {
      value,
      onChange,
      onCursorLineChange,
      ariaLabel = '主题 JSON 代码编辑器',
      className,
    },
    ref,
  ) {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);
    const onChangeRef = useRef(onChange);
    const onCursorRef = useRef(onCursorLineChange);
    const externalSyncRef = useRef(false);
    onChangeRef.current = onChange;
    onCursorRef.current = onCursorLineChange;

    useEffect(() => {
      if (!hostRef.current) return;
      const languageExtension = json();
      const view = new EditorView({
        parent: hostRef.current,
        state: EditorState.create({
          doc: value,
          extensions: [
            basicSetup,
            languageExtension,
            EditorView.lineWrapping,
            EditorView.contentAttributes.of({ 'aria-label': ariaLabel }),
            EditorView.updateListener.of((update) => {
              // Programmatic source updates (theme / aspect ratio / settings)
              // must not be mistaken for cursor movement: otherwise the active
              // preview slide would jump back to slide 1 when the theme changes.
              if (externalSyncRef.current) return;
              if (update.docChanged) {
                onChangeRef.current?.(update.state.doc.toString());
              }
              if (update.docChanged || update.selectionSet) {
                const head = update.state.selection.main.head;
                const line = update.state.doc.lineAt(head).number;
                onCursorRef.current?.(line);
              }
            }),
            editorTheme,
          ],
        }),
      });
      viewRef.current = view;
      return () => {
        view.destroy();
        viewRef.current = null;
      };
    }, [ariaLabel]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const current = view.state.doc.toString();
      if (current === value) return;
      externalSyncRef.current = true;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
        selection: { anchor: 0 },
      });
      externalSyncRef.current = false;
    }, [value]);

    useImperativeHandle(
      ref,
      () => ({
        goToLine(line: number) {
          const view = viewRef.current;
          if (!view) return;
          const doc = view.state.doc;
          const targetLine = Math.max(1, Math.min(doc.lines, line));
          const info = doc.line(targetLine);
          view.dispatch({
            selection: { anchor: info.from },
            effects: EditorView.scrollIntoView(info.from, { y: 'center' }),
          });
          view.focus();
        },
        focus() {
          viewRef.current?.focus();
        },
      }),
      [],
    );

    return <div ref={hostRef} className={`code-editor ${className ?? ''}`} />;
  },
);
