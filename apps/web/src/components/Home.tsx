// Home page (FR-WEB-1). First drawn in Designs/Web - Home page; since 23 Dec 2026 it opens like the app's
// launch screen and plays the app. Its moving parts are in ./home, its words in homeText.ts.
import { BellRing, Check, FileText, Plus } from 'lucide-react';
import { Anek_Devanagari, Anek_Latin } from 'next/font/google';
import Link from 'next/link';
import { href, type Lang, site } from '@/site';
import { homeText } from '@/homeText';
import { text } from '@/text';
import { Fridge, Invoice, ScooterAndShield, WasherAndTv } from './home/art';
import { Hero } from './home/Hero';
import css from './home/home.module.css';
import { after } from './home/PhoneScenes';
import { SimpleMode } from './home/SimpleMode';
import { WarrantySlider } from './home/WarrantySlider';
import { Stores } from './Stores';
import { Waitlist } from './Waitlist';

const anek = Anek_Latin({ subsets: ['latin'], variable: '--font-anek' });
const anekHindi = Anek_Devanagari({
  subsets: ['devanagari'],
  variable: '--font-anek-hindi',
  preload: false,
});

const wrap = 'mx-auto w-full max-w-[1080px] px-5';
const heading = `${css.heading} font-display font-semibold`;

/** A small picture for each feature, in the order of text.ts */
function FeatureArt({ lang, index }: { lang: Lang; index: number }) {
  const t = homeText[lang];
  if (index === 0) {
    return (
      <div className="flex flex-col gap-2">
        {t.features.forwards.map((f, i) => (
          <span
            key={f}
            style={after(i * 350)}
            className={`${css.slide} flex items-center gap-3 rounded-sm bg-surface-2 px-4 py-3 text-label`}
          >
            <FileText size={18} className="shrink-0 text-brand-700" />
            <span className="min-w-0 flex-1 truncate">{f}</span>
            <Check size={16} strokeWidth={3} className="text-covered-600" />
          </span>
        ))}
      </div>
    );
  }
  if (index === 1) {
    return (
      <div className="flex items-center gap-4 rounded-md bg-expiring-50 p-5 text-expiring-700">
        <BellRing size={28} className="shrink-0" />
        <span className="text-body-l font-semibold">{t.app.alert}</span>
      </div>
    );
  }
  if (index === 2) {
    return (
      <div className="flex items-center gap-5">
        <span className="w-20 shrink-0">
          <Invoice />
        </span>
        <span className="flex flex-col gap-1.5">
          {t.app.files.slice(0, 3).map((f) => (
            <span key={f} className="flex items-center gap-2 text-label">
              <Check size={16} strokeWidth={3} className="text-[#5CCB7E]" /> {f}
            </span>
          ))}
        </span>
      </div>
    );
  }
  const looks = [
    'bg-brand-start text-white',
    'bg-[#F5B400] text-[#111214]',
    'bg-primary text-on-primary',
  ];
  return (
    <div className="flex flex-wrap items-center gap-4">
      <span className="flex">
        {t.features.members.map((m, i) => (
          <span
            key={m}
            className={`-ml-3 flex h-16 w-16 items-center justify-center rounded-pill border-4 border-surface font-display text-title font-semibold first:ml-0 ${looks[i]}`}
          >
            {[...new Intl.Segmenter(lang).segment(m)][0]!.segment}
          </span>
        ))}
      </span>
      <span className="text-label text-ink-600">{t.features.membersNote}</span>
    </div>
  );
}

export function Home({ lang }: { lang: Lang }) {
  const t = text[lang];
  const h = homeText[lang];
  // Reading order kept, widths uneven: the two with most to show get the room
  const spans = ['md:col-span-3', 'md:col-span-2', 'md:col-span-2', 'md:col-span-3'];
  return (
    <div data-wide className={`${anek.variable} ${anekHindi.variable} flex flex-col`}>
      <Hero lang={lang}>
        {site.supabaseUrl && site.supabaseKey ? <Waitlist lang={lang} /> : null}
        <Stores lang={lang} />
      </Hero>

      <section className={`${wrap} pt-20 md:pt-32`} aria-labelledby="warranty-title">
        <div
          className={`${css.reveal} grid gap-4 pb-8 md:grid-cols-2 md:items-end md:gap-12 md:pb-12`}
        >
          <h2 id="warranty-title" className={heading}>
            {h.slider.title}
          </h2>
          <p className="text-body-l text-ink-600">{h.slider.body}</p>
        </div>
        <WarrantySlider lang={lang} />
      </section>

      <section
        id="features"
        className={`${wrap} scroll-mt-16 pt-20 md:pt-32`}
        aria-labelledby="features-title"
      >
        <h2 id="features-title" className={`${heading} ${css.reveal} pb-8 md:pb-12`}>
          {h.features.title}
        </h2>
        <ul className="grid gap-4 md:grid-cols-5">
          {t.features.list.map((f, i) => (
            <li
              key={f.title}
              className={`${spans[i]} ${css.reveal} flex flex-col justify-between gap-8 rounded-xl p-6 md:p-8 ${
                i === 2 ? 'border border-line bg-[#111214] text-white' : 'bg-surface'
              }`}
            >
              <div aria-hidden className="flex min-h-36 flex-col justify-center">
                <FeatureArt lang={lang} index={i} />
              </div>
              <div className="flex flex-col gap-2">
                <h3 className="font-display text-[26px] font-semibold leading-tight">{f.title}</h3>
                <p
                  className={`max-w-[460px] text-body ${i === 2 ? 'text-[#C9CBC8]' : 'text-ink-600'}`}
                >
                  {f.body}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <div className={`${css.reveal} pt-4`}>
          <SimpleMode lang={lang} />
        </div>
      </section>

      <section className={`${wrap} pt-20 md:pt-32`} aria-labelledby="privacy-title">
        <div className="grid gap-10 md:grid-cols-[2fr_3fr] md:gap-16">
          <div className={`${css.reveal} flex flex-col items-start gap-5`}>
            <h2 id="privacy-title" className={heading}>
              {h.privacy.title}
            </h2>
            <Link
              href={href(lang, 'privacy')}
              className="flex min-h-11 items-center text-body-l font-semibold text-brand-700 underline underline-offset-4"
            >
              {h.privacy.more}
            </Link>
          </div>
          <ul className="flex flex-col">
            {h.privacy.list.map((p) => (
              <li
                key={p.title}
                className={`${css.reveal} flex flex-col gap-1 border-t border-line py-6 first:border-t-0 first:pt-0`}
              >
                <h3 className="font-display text-[26px] font-semibold leading-tight">{p.title}</h3>
                <p className="text-body-l text-ink-600">{p.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        id="pricing"
        className={`${wrap} scroll-mt-16 pt-20 md:pt-32`}
        aria-labelledby="pricing-title"
      >
        <div
          className={`${css.reveal} grid gap-4 pb-8 md:grid-cols-2 md:items-end md:gap-12 md:pb-12`}
        >
          <h2 id="pricing-title" className={heading}>
            {t.pricing.title}
          </h2>
          <p className="text-body-l text-ink-600">{t.pricing.beta}</p>
        </div>
        <ul className="grid gap-4 md:grid-cols-3">
          {t.pricing.plans.map((p, i) => (
            <li
              key={p.name}
              className={`${css.reveal} flex flex-col gap-3 rounded-xl p-6 md:p-8 ${
                i === 1 ? `${css.band} text-white` : 'bg-surface'
              }`}
            >
              <h3 className="text-headline font-semibold">{p.name}</h3>
              <p className="font-display text-[40px] font-semibold leading-tight tracking-tight">
                {p.price}
              </p>
              <p className={`text-body-l ${i === 1 ? '' : 'text-ink-600'}`}>{p.about}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className={`${wrap} pt-20 md:pt-32`} aria-labelledby="faq-title">
        <div className="grid gap-8 md:grid-cols-[2fr_3fr] md:gap-16">
          <h2 id="faq-title" className={`${heading} ${css.reveal}`}>
            {h.faq.title}
          </h2>
          <div>
            {h.faq.list.map(({ q, a }) => (
              <details key={q} className={`${css.question} border-b border-line`}>
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 text-body-l font-semibold">
                  {q}
                  <Plus size={22} aria-hidden className={`${css.plus} shrink-0 text-ink-600`} />
                </summary>
                <p className="max-w-[600px] pb-6 text-body text-ink-600">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="px-3 pb-3 pt-20 md:pt-32" aria-labelledby="end-title">
        <div
          className={`${css.band} relative overflow-hidden rounded-[40px] px-5 pb-44 pt-16 text-center text-white md:py-28`}
        >
          <h2 id="end-title" className={`${heading} mx-auto max-w-[620px]`}>
            {h.end.title}
          </h2>
          <a
            href="#get-app"
            className="mt-8 inline-flex min-h-14 items-center rounded-pill bg-white px-8 text-body-l font-semibold text-[#111214]"
          >
            {h.end.button}
          </a>
          <div aria-hidden>
            <span className="absolute -bottom-4 left-[4%] w-28 -rotate-6 md:w-44">
              <WasherAndTv />
            </span>
            <span className="absolute -left-6 -top-10 hidden w-36 rotate-12 md:block">
              <Fridge />
            </span>
            <span className="absolute -bottom-2 right-[4%] w-28 md:w-44">
              <ScooterAndShield />
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
