import { useState } from 'react';

export default function PlacePhoto({ url, attribution, name }) {
  const [failedUrl, setFailedUrl] = useState('');
  const safeUrl = typeof url === 'string' && url.startsWith('https://') ? url : '';
  const showImage = safeUrl && failedUrl !== safeUrl;
  return <figure className={`detail-place-photo ${showImage ? 'has-photo' : ''}`}>
    {showImage ? <img src={safeUrl} alt={`Photo of ${name || 'green space'}`} loading="lazy"
      referrerPolicy="no-referrer" onError={() => setFailedUrl(safeUrl)} />
      : <div className="detail-photo-fallback"><span aria-hidden="true">♧</span><small>{failedUrl ? 'Photo could not be loaded' : 'Photo not provided'}</small></div>}
    {showImage && attribution && <figcaption>Photo: {attribution}</figcaption>}
  </figure>;
}
