import { Play, Smartphone } from 'lucide-react';
import { type Lang, site } from '@/site';
import { text } from '@/text';

/** Store buttons; plain labels saying "Coming soon" until the app is listed */
export function Stores({ lang }: { lang: Lang }) {
  const t = text[lang].stores;
  const stores = [
    { name: t.play, url: site.playUrl, icon: Play },
    { name: t.apple, url: site.appStoreUrl, icon: Smartphone },
  ];
  return (
    <div className="flex flex-wrap justify-center gap-3">
      {stores.map(({ name, url, icon: Icon }) => {
        const inside = (
          <>
            <Icon size={20} aria-hidden />
            <span className="flex flex-col">
              <span className="text-caption">{url ? t.get : t.soon}</span>
              <span className="text-label font-semibold">{name}</span>
            </span>
          </>
        );
        // Only what can be pressed looks like a button
        const look = `flex min-h-14 items-center gap-3 rounded-md px-5 py-2 text-left ${
          url ? 'bg-[#111214] text-white' : 'border border-dashed border-line-strong text-ink-600'
        }`;
        return url ? (
          <a key={name} href={url} className={look}>
            {inside}
          </a>
        ) : (
          <div key={name} className={look}>
            {inside}
          </div>
        );
      })}
    </div>
  );
}
