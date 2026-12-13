import { useState, type ImgHTMLAttributes, type MouseEvent } from 'react';
import { IonIcon, IonModal } from '@ionic/react';
import { closeOutline, expandOutline } from 'ionicons/icons';
import { t, useI18n } from '../i18n';
import './zoomable-image.css';

type ZoomableImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'onClick'> & {
  src: string;
  /** Show the small "enlarge" badge. Turn off for tiny thumbnails. */
  hint?: boolean;
  /** Class for the wrapping button, e.g. to size a thumbnail. */
  frameClassName?: string;
};

/** An image that opens full screen on tap, with a close button, double-tap zoom and Android back support. */
export default function ZoomableImage({ src, alt = '', hint = true, frameClassName = '', className = '', ...image }: ZoomableImageProps) {
  useI18n();
  const [open, setOpen] = useState(false);
  // A broken link hides the image instead of showing an empty frame; a new address is tried again.
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  if (brokenSrc === src) return null;
  return <>
    <button type="button" className={`lo-zoomable ${frameClassName}`} aria-label={alt ? t('Agrandir l’image : {name}', { name: alt }) : t('Agrandir l’image')}
      onClick={(event: MouseEvent) => { event.stopPropagation(); setOpen(true); }}>
      <img {...image} className={className} src={src} alt={alt} onError={() => setBrokenSrc(src)} />
      {hint && <span className="lo-zoomable__hint" aria-hidden="true"><IonIcon icon={expandOutline} /></span>}
    </button>
    <ImageViewer src={open ? src : null} alt={alt} referrerPolicy={image.referrerPolicy} onClose={() => setOpen(false)} />
  </>;
}

export function ImageViewer({ src, alt = '', referrerPolicy, onClose }: { src: string | null; alt?: string; referrerPolicy?: ImgHTMLAttributes<HTMLImageElement>['referrerPolicy']; onClose: () => void }) {
  useI18n();
  const [zoomed, setZoomed] = useState(false);
  return <IonModal isOpen={!!src} className="lo-viewer" onDidDismiss={() => { setZoomed(false); onClose(); }} aria-label={alt || t('Image')}>
    <div className={`lo-viewer__stage ${zoomed ? 'lo-viewer__stage--zoomed' : ''}`} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      {src && <img className="lo-viewer__image" src={src} alt={alt} referrerPolicy={referrerPolicy} onDoubleClick={() => setZoomed(value => !value)} />}
    </div>
    <button type="button" className="lo-viewer__close" aria-label={t('Fermer')} onClick={onClose}><IonIcon icon={closeOutline} aria-hidden="true" /></button>
    {alt && <p className="lo-viewer__caption">{alt}</p>}
  </IonModal>;
}
