// Config-driven ad slot. Until a real AdSense publisher ID is set in
// site-config.js, the slot shows an honest house ad for our own product,
// labelled "Advertisement". No fake company ads, no fake stats.
import { h } from './util.js';
import { site } from './site-config.js';

export function adSlot() {
  const label = h('span', { class: 'ad-label', 'aria-hidden': 'true' }, 'Advertisement');
  const pub = (site.ads && site.ads.publisherId || '').trim();
  const slotId = (site.ads && site.ads.resultSlotId || '').trim();
  if (/^ca-pub-\d+$/.test(pub) && /^\d+$/.test(slotId)) {
    const ins = h('ins', {
      class: 'adsbygoogle', style: 'display:block;width:100%;height:100%',
      'data-ad-client': pub, 'data-ad-slot': slotId, 'data-ad-format': 'auto'
    });
    const wrap = h('div', { class: 'result-ad-slot', role: 'complementary', 'aria-label': 'Advertisement' }, label, ins);
    try {
      if (!document.querySelector('script[src*="adsbygoogle"]')) {
        const s = document.createElement('script');
        s.async = true;
        s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(pub);
        s.crossOrigin = 'anonymous';
        document.head.append(s);
      }
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch { /* house fallback stays labelled */ }
    return wrap;
  }
  // House ad: our own product only.
  return h('a', {
    class: 'result-ad-slot house-ad', href: 'https://ujjwalpratap001.github.io/unglitype/',
    target: '_blank', rel: 'noopener noreferrer',
    'aria-label': 'Advertisement: UngliType, our free typing platform'
  }, label,
    h('span', { class: 'house-ad-body' },
      h('b', {}, 'UngliType'),
      h('span', {}, 'Learn. Practice. Compete.'),
      h('span', {}, 'Free typing lessons, games & govt exam practice.'),
      h('span', { class: 'house-ad-cta' }, 'Try it free →')));
}
