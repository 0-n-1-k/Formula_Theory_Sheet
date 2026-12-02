import React from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallProps {
  onInstalled?: () => void;
  onCloseMenu?: () => void;
  onNotify?: (message: string) => void;
}

export const PWAInstallMenuItem: React.FC<PWAInstallProps> = ({
  onInstalled,
  onCloseMenu,
  onNotify,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  if (isInstalled) {
    return (
      <div
        className="dropdown-item is-disabled"
        role="menuitem"
        aria-disabled="true"
        id="pwaInstalledStatusRow"
      >
        <span>App installed for offline use</span>
      </div>
    );
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      onCloseMenu?.();
      if (accepted) {
        onInstalled?.();
      }
      return;
    }
    onCloseMenu?.();
    onNotify?.('USE BROWSER MENU -> ADD TO HOME SCREEN');
  };

  return (
    <button
      type="button"
      className="dropdown-item pwa-install-item"
      role="menuitem"
      id="pwaInstallMenuBtn"
      onClick={handleInstallClick}
    >
      <span>Install app for offline use</span>
      <img
        src="/assets/aistudio/image_1a427510.png"
        alt=""
        aria-hidden="true"
        className="pwa-install-icon"
        referrerPolicy="no-referrer"
      />
    </button>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="offline-status-banner" role="status" aria-live="polite">
      <span className="offline-status-dot" aria-hidden="true" />
      <span>Offline mode · serving cached reference</span>
    </div>
  );
};
