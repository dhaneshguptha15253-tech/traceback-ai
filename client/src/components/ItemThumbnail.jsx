import { useState } from 'react';
import {
  Wallet,
  Smartphone,
  Backpack,
  KeyRound,
  Watch,
  Headphones,
  FileBadge,
  Package,
} from 'lucide-react';

function pickCategoryIcon(category = '', title = '') {
  const txt = `${category} ${title}`.toLowerCase();
  if (txt.includes('wallet') || txt.includes('purse')) return Wallet;
  if (txt.includes('earbud') || txt.includes('airpod') || txt.includes('headphone')) return Headphones;
  if (txt.includes('phone') || txt.includes('electronic') || txt.includes('laptop') || txt.includes('charger')) return Smartphone;
  if (txt.includes('bag') || txt.includes('backpack')) return Backpack;
  if (txt.includes('key')) return KeyRound;
  if (txt.includes('watch')) return Watch;
  if (txt.includes('id') || txt.includes('card') || txt.includes('document')) return FileBadge;
  return Package;
}

export function ItemThumbnail({ imageUrl, category, title, size = 'card' }) {
  const [imgFailed, setImgFailed] = useState(false);
  const Icon = pickCategoryIcon(category, title);

  const dims =
    size === 'sm'
      ? { width: 56, height: 56, iconSize: 22, borderRadius: '6px' }
      : size === 'detail'
        ? { width: '100%', height: 220, iconSize: 44, borderRadius: '8px' }
        : { width: '100%', height: 156, iconSize: 34, borderRadius: '0px' };

  const showFallback = !imageUrl || imgFailed;

  if (showFallback) {
    return (
      <div
        style={{
          width: dims.width,
          height: dims.height,
          borderRadius: dims.borderRadius,
          backgroundColor: 'var(--surface-muted-blue)',
          color: 'var(--text-secondary)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          flexShrink: 0,
          borderBottom: size === 'card' ? '1px solid var(--border-hairline)' : 'none',
        }}
        aria-label={title || category || 'Item placeholder'}
      >
        <Icon size={dims.iconSize} strokeWidth={1.6} />
        {size !== 'sm' && (
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>
            {category || 'No photo attached'}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={title || 'Reported item'}
      onError={() => setImgFailed(true)}
      style={{
        width: dims.width,
        height: dims.height,
        borderRadius: dims.borderRadius,
        objectFit: 'cover',
        backgroundColor: 'var(--surface-muted-blue)',
        flexShrink: 0,
      }}
    />
  );
}
