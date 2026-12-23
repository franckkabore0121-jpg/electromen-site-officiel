import type { MouseEvent } from "react";
const APP_DOWNLOAD_URL =
  import.meta.env.VITE_APP_DOWNLOAD_URL?.trim() ||
  "https://electro-men-six.vercel.app";

export interface MobileAppButtonProps {
  className?: string;
  label?: string;
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
}

const DIRECT_FILE_REGEX = /\.(apk|aab|zip|exe|dmg|msix|ipa)(\?.*)?$/i;

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

export function MobileAppButton({
  className = "",
  label = "Télécharger",
  onClick,
}: MobileAppButtonProps) {
  const targetUrl = APP_DOWNLOAD_URL;
  const isDirectFile = DIRECT_FILE_REGEX.test(targetUrl);

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented) return;

    // Sur iPhone/iPad, on laisse la navigation normale ouvrir Safari / la PWA
    if (isIosDevice()) {
      return;
    }

    // Sur Android / PC avec un fichier direct, on force un clic sur un lien [download]
    if (isDirectFile) {
      e.preventDefault();
      const link = document.createElement("a");
      link.href = targetUrl;
      link.download = "";
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  };

  return (
    <a
      href={targetUrl}
      onClick={handleClick}
      download={isDirectFile && !isIosDevice() ? "" : undefined}
      target={isDirectFile ? "_self" : "_blank"}
      rel="noopener noreferrer"
      className={className}
      aria-label={label}
    >
      {label}
    </a>
  );
}

export default MobileAppButton;
