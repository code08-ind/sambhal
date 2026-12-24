'use client';
// Home page (FR-WEB-1). First drawn in Designs/Web - Home page; since 23 Dec 2026 it shows the app at
// work. Its moving parts are in ./home, its words in homeText.ts. A client component, so that the page
// isn't also sent as data in inline scripts: each one adds to the security header (scripts/headers.mjs).
import { Bell, Car, Check, ChevronDown, FileText, Refrigerator, Tv } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useRef } from 'react';
import { homeText } from '@/homeText';
import { href, type Lang, site } from '@/site';
import { text } from '@/text';
import { Hero } from './home/Hero';
import { useReveal } from './home/useReveal';
import { after } from './home/PhoneScenes';
import css from './home/home.module.css';
import { SimpleMode } from './home/SimpleMode';
import { WarrantySlider } from './home/WarrantySlider';
import { Stores } from './Stores';
import { Waitlist } from './Waitlist';

const section = 'mx-auto w-full max-w-[1080px] scroll-mt-0 px-5 pt-24 md:pt-36';
const card = 'rounded-lg border border-line bg-surface';

function Heading({ id, title, body }: { id: string; title: string; body?: string }) {
  return (
    <div
      data-reveal
      className="mx-auto flex max-w-[680px] flex-col items-center gap-4 pb-10 text-center md:pb-14"
    >
      <h2 id={id} className="section-title font-semibold">
        {title}
      </h2>
      <span aria-hidden className="h-[3px] w-12 rounded-pill bg-brand-start" />
      {body ? <p className="text-balance text-body-l font-normal text-ink-600">{body}</p> : null}
    </div>
  );
}

const Avatar = ({ name, look }: { name: string; look: string }) => (
  <span
    className={`-ml-2 flex h-9 w-9 items-center justify-center rounded-pill border-2 border-surface text-label font-semibold first:ml-0 ${look}`}
  >
    {name}
  </span>
);

/** A piece of the app for each feature, in the order of text.ts */
function Piece({ lang, index }: { lang: Lang; index: number }): ReactNode {
  const { app, features, window: w } = homeText[lang];
  if (index === 0) {
    return features.forwards.map((f, i) => (
      <span
        key={f}
        data-reveal="left"
        style={after(200 + i * 140)}
        className="flex items-center gap-3 rounded-md border border-line bg-surface px-4 py-3 text-label"
      >
        <FileText size={18} className="shrink-0 text-brand-700" />
        <span className="min-w-0 flex-1 leading-snug">{f}</span>
        <span className="flex h-5 w-5 items-center justify-center rounded-pill bg-covered-50 text-covered-600">
          <Check size={13} strokeWidth={3} />
        </span>
      </span>
    ));
  }
  if (index === 1) {
    return [
      { icon: Refrigerator, title: app.alert },
      { icon: Car, title: app.second },
    ].map(({ icon: Icon, title }, i) => (
      <span
        key={title}
        data-reveal="drop"
        style={after(250 + i * 180)}
        className="flex items-center gap-3 rounded-md border border-line bg-surface p-3.5 shadow-1"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-expiring-50 text-expiring-700">
          <Icon size={20} />
        </span>
        <span className="flex flex-col">
          <span className="flex items-center gap-1 text-micro font-normal text-ink-600">
            <Bell size={11} /> {`${text[lang].name} · ${app.now}`}
          </span>
          <span className="text-label font-semibold">{title}</span>
        </span>
      </span>
    ));
  }
  if (index === 2) {
    return (
      <div className="mx-auto -mb-8 w-full max-w-[250px] rounded-t-md bg-white p-5 text-[#111214] shadow-2">
        <p className="text-label font-semibold">{app.kit}</p>
        <p className="text-micro font-normal text-[#5B5F66]">{app.thing}</p>
        <div className="mt-3 flex flex-col">
          {app.files.map((f, i) => (
            <span
              key={f}
              data-reveal="left"
              style={after(200 + i * 120)}
              className="flex items-center gap-2 border-t border-[#E6E6E3] py-2 text-micro"
            >
              <Check size={13} strokeWidth={3} className="text-[#1F7A43]" /> {f}
            </span>
          ))}
        </div>
      </div>
    );
  }
  const looks = [
    'bg-brand-start text-white',
    'bg-[#F5B400] text-[#111214]',
    'bg-primary text-on-primary',
  ];
  const [amit, sunita, papa] = features.members.map((name, i) => (
    <Avatar key={name} name={name} look={looks[i]!} />
  ));
  return (
    <div className="rounded-md border border-line bg-surface">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <span className="text-label font-semibold">{features.membersNote}</span>
        <span className="flex">
          {amit}
          {sunita}
          {papa}
        </span>
      </div>
      {[
        { icon: Refrigerator, name: w.fridge, who: sunita },
        { icon: Tv, name: w.tv, who: papa },
      ].map(({ icon: Icon, name, who }) => (
        <div
          key={name}
          className="flex items-center gap-3 border-t border-line px-4 py-2.5 text-label"
        >
          <Icon size={18} className="text-brand-700" />
          <span className="min-w-0 flex-1 leading-snug">{name}</span>
          {who}
        </div>
      ))}
    </div>
  );
}

export function Home({ lang }: { lang: Lang }) {
  const t = text[lang];
  const h = homeText[lang];
  const page = useRef<HTMLDivElement>(null);
  useReveal(page);
  const spans = ['md:col-span-3', 'md:col-span-2', 'md:col-span-2', 'md:col-span-3'];
  const button =
    'flex min-h-12 items-center justify-center rounded-pill px-6 text-label font-semibold';
  return (
    <div ref={page} data-wide className={`${css.page} flex flex-col pb-24 md:pb-36`}>
      <Hero lang={lang}>
        {site.supabaseUrl && site.supabaseKey ? <Waitlist lang={lang} /> : null}
        {site.playUrl || site.appStoreUrl ? (
          <Stores lang={lang} />
        ) : (
          <p className="text-label font-normal text-ink-600">{h.soon}</p>
        )}
      </Hero>

      <section className={section} aria-labelledby="warranty-title">
        <Heading id="warranty-title" title={h.slider.title} body={h.slider.body} />
        <div data-reveal="zoom">
          <WarrantySlider lang={lang} />
        </div>
      </section>

      <section id="features" className={section} aria-labelledby="features-title">
        <Heading id="features-title" title={h.features.title} body={h.features.body} />
        <ul className="grid gap-4 md:grid-cols-5">
          {t.features.list.map((f, i) => {
            const green = i === 2;
            return (
              <li
                key={f.title}
                data-reveal
                style={after((i % 2) * 120)}
                className={`${spans[i]} flex flex-col gap-6 overflow-hidden p-6 md:p-8 ${
                  green
                    ? `${css.band} flex-col justify-between rounded-lg text-white`
                    : `${card} justify-between`
                }`}
              >
                <div className="flex flex-col gap-2">
                  <h3 className="font-display text-[26px] font-semibold leading-tight">
                    {f.title}
                  </h3>
                  <p className={`max-w-[460px] text-body ${green ? '' : 'text-ink-600'}`}>
                    {f.body}
                  </p>
                </div>
                <div
                  aria-hidden
                  className={`flex flex-col gap-2.5 ${green ? '' : 'rounded-md bg-surface-2 p-4'}`}
                >
                  <Piece lang={lang} index={i} />
                </div>
              </li>
            );
          })}
        </ul>
        <div data-reveal className="pt-4">
          <SimpleMode lang={lang} />
        </div>
      </section>

      <section className={section} aria-labelledby="privacy-title">
        <div
          data-reveal="zoom"
          className={`${css.band} rounded-xl px-5 py-12 text-center text-white md:px-10 md:py-16`}
        >
          <h2 id="privacy-title" className="section-title font-semibold">
            {h.privacy.title}
          </h2>
          <ul className="grid gap-4 pb-6 pt-10 text-left md:grid-cols-3">
            {h.privacy.list.map((p, i) => (
              <li
                key={p.title}
                data-reveal
                style={after(150 + i * 130)}
                className="flex flex-col gap-2 rounded-lg bg-black/20 p-6"
              >
                <h3 className="text-body-l font-semibold">{p.title}</h3>
                <p className="text-body">{p.body}</p>
              </li>
            ))}
          </ul>
          <Link
            href={href(lang, 'privacy')}
            className="inline-flex min-h-11 items-center text-body font-semibold underline underline-offset-4"
          >
            {h.privacy.more}
          </Link>
        </div>
      </section>

      <section id="pricing" className={section} aria-labelledby="pricing-title">
        <Heading id="pricing-title" title={t.pricing.title} body={t.pricing.intro} />
        <ul className="grid gap-4 md:grid-cols-3">
          {t.pricing.plans.map((p, i) => (
            <li
              key={p.name}
              data-reveal
              style={after(i * 130)}
              className={`${card} flex flex-col gap-5 p-6 md:p-8 ${i === 1 ? 'border-2 !border-brand-start shadow-1' : ''}`}
            >
              <div>
                <h3 className="text-headline font-semibold">{p.name}</h3>
                <p className="pt-2 font-display text-[40px] font-semibold leading-tight tracking-tight">
                  {p.price}
                </p>
                <p className="text-body text-ink-600">{p.about}</p>
              </div>
              <ul className="flex flex-1 flex-col gap-3 border-t border-line pt-5">
                {h.plans.has[i]!.map((line) => (
                  <li key={line} className="flex gap-3 text-label font-normal">
                    <Check
                      size={17}
                      strokeWidth={2.5}
                      aria-hidden
                      className="mt-0.5 shrink-0 text-covered-600"
                    />
                    {line}
                  </li>
                ))}
              </ul>
              <a
                href="#get-app"
                className={`${button} ${i === 1 ? 'bg-primary text-on-primary' : 'border border-line-strong hover:bg-surface-2'}`}
              >
                {h.plans.button}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className={section} aria-labelledby="faq-title">
        <Heading id="faq-title" title={h.faq.title} />
        <div className="mx-auto flex max-w-[720px] flex-col gap-3">
          {h.faq.list.map(({ q, a }, i) => (
            <details
              key={q}
              data-reveal
              style={after(i * 80)}
              className={`${css.question} ${card}`}
            >
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-body font-semibold">
                {q}
                <ChevronDown
                  size={20}
                  aria-hidden
                  className={`${css.plus} shrink-0 text-ink-600`}
                />
              </summary>
              <p className="px-5 pb-5 text-body text-ink-600">{a}</p>
            </details>
          ))}
          <p className="pt-4 text-center text-body text-ink-600">
            {h.ask.text}{' '}
            <Link
              href={href(lang, 'support')}
              className="font-semibold text-ink-900 underline underline-offset-4"
            >
              {h.ask.link}
            </Link>
          </p>
        </div>
      </section>

      <section className={`${section} text-center`} aria-labelledby="end-title">
        <div data-reveal="zoom" className="flex flex-col items-center gap-5">
          <h2 id="end-title" className="section-title font-semibold">
            {h.end.title}
          </h2>
          <p className="text-body-l font-normal text-ink-600">{h.end.body}</p>
          <a
            href="#get-app"
            className={`${button} mt-2 min-h-14 bg-primary px-8 text-body text-on-primary`}
          >
            {h.end.button}
          </a>
        </div>
      </section>
    </div>
  );
}
