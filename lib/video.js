'use strict';
// Reconhece links de vídeo (Google Drive, YouTube, Vimeo) e monta o endereço do player
// para assistir dentro da própria página. Links não reconhecidos viram só um botão "Abrir".

const VERTICAL = ['reels', 'stories', 'tiktok'];

function videoEmbed(raw, format) {
  if (!raw) return null;
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.replace(/^(www|m)\./, '');
  const vertical = VERTICAL.includes(format);
  const out = (provider, embed, open) => ({ provider, embed, open, vertical });

  if (host === 'drive.google.com' || host === 'docs.google.com') {
    const id = (u.pathname.match(/\/file\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{10,})/) || [])[1] || u.searchParams.get('id');
    if (id && /^[A-Za-z0-9_-]{10,}$/.test(id)) {
      return out('drive', `https://drive.google.com/file/d/${id}/preview`, `https://drive.google.com/file/d/${id}/view`);
    }
    return out('link', null, u.href); // pasta ou outro tipo de link do Drive
  }
  let yt = null;
  if (host === 'youtu.be') yt = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    yt = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/) || [])[1];
  }
  if (yt && /^[A-Za-z0-9_-]{11}$/.test(yt)) {
    return out('youtube', `https://www.youtube-nocookie.com/embed/${yt}?rel=0`, `https://www.youtube.com/watch?v=${yt}`);
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = u.pathname.match(/^\/(?:video\/)?(\d{6,})(?:\/([0-9a-f]{6,}))?/);
    if (m) {
      const h = m[2] || u.searchParams.get('h');
      return out('vimeo', `https://player.vimeo.com/video/${m[1]}${h ? `?h=${h}` : ''}`, `https://vimeo.com/${m[1]}${m[2] ? '/' + m[2] : ''}`);
    }
  }
  return out('link', null, u.href);
}

const PROVIDER_LABEL = { drive: 'Google Drive', youtube: 'YouTube', vimeo: 'Vimeo', link: 'link' };
const FRAME_SRC = 'https://drive.google.com https://www.youtube-nocookie.com https://player.vimeo.com';

module.exports = { videoEmbed, PROVIDER_LABEL, FRAME_SRC };
