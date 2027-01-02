import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { DrawerTab } from '../types/viewer';

interface RightDrawerProps {
  activeTab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
  onClose: () => void;
  themeDisabled?: boolean;
  children: ReactNode;
}

export function RightDrawer({
  activeTab,
  onTabChange,
  onClose,
  themeDisabled = false,
  children,
}: RightDrawerProps) {
  useEffect(() => {
    const tab =
      document.getElementById(activeTab === 'theme' ? 'dp-tab-theme' : 'dp-tab-settings') ??
      document.getElementById('dp-tab-settings');
    if (tab instanceof HTMLElement && !(tab as HTMLButtonElement).disabled) {
      tab.focus({ preventScroll: true });
    }
    // Only on mount: later tab switches should not pull focus out of the panel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <aside className="dp-drawer" role="region" aria-label="主题与设置" data-testid="right-drawer" data-aux-root>
      <header className="dp-drawer-head">
        <div className="dp-drawer-tabs" role="tablist" aria-label="主题与设置">
          <button
            type="button"
            role="tab"
            id="dp-tab-theme"
            aria-selected={activeTab === 'theme'}
            aria-controls="dp-drawer-body"
            className={`dp-drawer-tab${activeTab === 'theme' ? ' is-active' : ''}`}
            onClick={() => onTabChange('theme')}
            disabled={themeDisabled}
            title={themeDisabled ? '打开演示后可编辑主题' : undefined}
          >
            主题
          </button>
          <button
            type="button"
            role="tab"
            id="dp-tab-settings"
            aria-selected={activeTab === 'settings'}
            aria-controls="dp-drawer-body"
            className={`dp-drawer-tab${activeTab === 'settings' ? ' is-active' : ''}`}
            onClick={() => onTabChange('settings')}
          >
            设置
          </button>
        </div>
        <button
          type="button"
          className="dp-icon-button"
          onClick={onClose}
          aria-label="关闭抽屉"
          title="关闭（Esc）"
        >
          <X size={17} />
        </button>
      </header>
      <div
        className="dp-drawer-body"
        id="dp-drawer-body"
        role="tabpanel"
        aria-labelledby={activeTab === 'theme' ? 'dp-tab-theme' : 'dp-tab-settings'}
      >
        {children}
      </div>
    </aside>
  );
}
