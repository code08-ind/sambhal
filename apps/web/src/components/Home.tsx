// Home page (Designs/Web - Home page; FR-WEB-1)
import { BellRing, FileCheck, Refrigerator, ScanLine, Users, WashingMachine } from 'lucide-react';
import { type Lang, site } from '@/site';
import { text } from '@/text';
import { Stores } from './Stores';
import { Waitlist } from './Waitlist';

const icons = [
  { icon: ScanLine, look: 'bg-brand-50 text-brand-700' },
  { icon: BellRing, look: 'bg-expiring-50 text-expiring-700' },
  { icon: FileCheck, look: 'bg-covered-50 text-covered-600' },
  { icon: Users, look: 'bg-brand-50 text-brand-700' },
];

function Phone({ lang }: { lang: Lang }) {
  const t = text[lang].phone;
  const rows = [
    { icon: WashingMachine, name: t.washer, left: t.washerLeft, tone: 'text-covered-600' },
    { icon: Refrigerator, name: t.fridge, left: t.fridgeLeft, tone: 'text-expiring-700' },
  ];
  return (
    <div role="img" aria-label={t.label} className="mx-auto w-full max-w-[280px] rotate-3">
      <div
        aria-hidden
        className="flex flex-col gap-3 rounded-xl border-4 border-[#111214] bg-canvas p-4 text-ink-900"
      >
        <p className="text-label font-semibold">{t.hello}</p>
        <div className="rounded-lg bg-gradient-to-br from-brand-start to-brand-end p-4 text-white">
          <p className="text-title font-semibold">{t.things}</p>
          <p className="text-caption">{t.summary}</p>
        </div>
        {rows.map(({ icon: Icon, name, left, tone }) => (
          <div key={name} className="flex items-center gap-3 rounded-lg bg-surface p-3">
            <span className="rounded-md bg-surface-2 p-2">
              <Icon size={20} />
            </span>
            <span className="flex flex-col">
              <span className="text-label font-semibold">{name}</span>
              <span className={`text-caption ${tone}`}>{left}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Home({ lang }: { lang: Lang }) {
  const t = text[lang];
  return (
    <div className="flex flex-col gap-6">
      <section
        id="get-app"
        className="grid scroll-mt-6 items-center gap-10 overflow-hidden rounded-xl bg-gradient-to-br from-brand-start to-brand-end p-6 text-white md:grid-cols-[3fr_2fr] md:p-12"
      >
        <div className="flex flex-col gap-6">
          <h1 className="text-display font-semibold md:text-[40px] md:leading-[1.2]">
            {t.hero.title}
          </h1>
          <p className="text-body-l">{t.hero.body}</p>
          {site.supabaseUrl && site.supabaseKey ? <Waitlist lang={lang} /> : null}
          <Stores lang={lang} />
        </div>
        <Phone lang={lang} />
      </section>

      <section id="features" className="scroll-mt-6" aria-labelledby="features-title">
        <h2 id="features-title" className="pb-4 pt-6 text-title font-semibold">
          {t.features.title}
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {t.features.list.map((f, i) => {
            const { icon: Icon, look } = icons[i]!;
            return (
              <li key={f.title} className="flex flex-col gap-3 rounded-lg bg-surface p-6">
                <span className={`self-start rounded-md p-3 ${look}`}>
                  <Icon size={24} aria-hidden />
                </span>
                <h3 className="text-headline font-semibold">{f.title}</h3>
                <p className="text-body text-ink-600">{f.body}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <section id="pricing" className="scroll-mt-6" aria-labelledby="pricing-title">
        <h2 id="pricing-title" className="pb-2 pt-6 text-title font-semibold">
          {t.pricing.title}
        </h2>
        <p className="pb-4 text-body text-ink-600">{t.pricing.beta}</p>
        <ul className="grid gap-4 sm:grid-cols-3">
          {t.pricing.plans.map((p) => (
            <li key={p.name} className="flex flex-col gap-1 rounded-lg bg-surface p-6">
              <h3 className="text-headline font-semibold">{p.name}</h3>
              <p className="text-title font-semibold">{p.price}</p>
              <p className="text-body text-ink-600">{p.about}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
