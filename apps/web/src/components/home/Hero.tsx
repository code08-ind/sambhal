'use client';
// The top of the home page: the headline, then the app itself (phone and web dashboard) playing the
// four steps from a paper bill to a claim.
import { Pause, Play } from 'lucide-react';
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import { homeText } from '@/homeText';
import type { Lang } from '@/site';
import { text } from '@/text';
import { Dashboard } from './Dashboard';
import css from './home.module.css';
import { after, Phone } from './PhoneScenes';

/** How long each step stays: long enough to read its last line */
const STAY = ['4600ms', '5200ms', '4800ms', '5000ms'];

export function Hero({ lang, children }: { lang: Lang; children: ReactNode }) {
  const t = text[lang].hero;
  const { badge, story, tracks } = homeText[lang];
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [seen, setSeen] = useState(true);
  const stage = useRef<HTMLDivElement>(null);

  // Nothing plays while the demo is off the screen
  useEffect(() => {
    if (!stage.current) return;
    const watch = new IntersectionObserver(([e]) => setSeen(e!.isIntersecting), {
      threshold: 0.15,
    });
    watch.observe(stage.current);
    return () => watch.disconnect();
  }, []);

  return (
    <section className={`${playing ? '' : css.paused}`}>
      <div className="mx-auto flex max-w-[1080px] flex-col items-center px-5 pt-14 md:pt-20">
        <div
          id="get-app"
          className="flex w-full max-w-[800px] scroll-mt-24 flex-col items-center gap-6 text-center"
        >
          <p
            className={`${css.rise} rounded-pill border border-line bg-surface px-4 py-2 text-caption font-medium text-ink-600`}
          >
            {badge}
          </p>
          <h1 className={`hero-title ${css.rise} font-semibold`} style={after(60)}>
            {t.title} <span className="text-covered-600">{t.accent}</span>
          </h1>
          <p
            className={`${css.rise} max-w-[580px] text-body-l font-normal text-ink-600`}
            style={after(140)}
          >
            {t.body}
          </p>
          <div
            className={`${css.rise} flex w-full max-w-[480px] flex-col items-center gap-3`}
            style={after(220)}
          >
            {children}
          </div>
        </div>

        <div
          id="how"
          ref={stage}
          role="group"
          aria-label={story.label}
          className="w-full scroll-mt-20 pt-14"
        >
          <div
            className={`${css.band} ${css.rise} relative flex justify-center overflow-hidden rounded-xl py-8 lg:h-[660px] lg:py-0`}
            style={after(300)}
          >
            <div className="absolute bottom-12 left-8 right-[290px] top-12 hidden lg:block">
              <Dashboard lang={lang} step={step} />
            </div>
            <div className="lg:absolute lg:right-10 lg:top-[30px]">
              <Phone lang={lang} step={step} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-3 lg:grid-cols-4">
            {story.steps.map((s, i) => (
              <button
                key={s.title}
                type="button"
                aria-pressed={i === step}
                onClick={() => {
                  setStep(i);
                  setPlaying(false); // they chose this one: it stays
                }}
                className={`${css.smooth} relative flex flex-col items-start gap-3 overflow-hidden rounded-lg border p-4 text-left lg:flex-row lg:p-5 ${
                  i === step
                    ? 'border-covered-600 bg-surface shadow-1'
                    : 'border-line bg-surface/60 hover:bg-surface'
                }`}
              >
                <span
                  aria-hidden
                  className={`${css.smooth} flex h-8 w-8 shrink-0 items-center justify-center rounded-pill text-label font-semibold ${
                    i === step ? 'bg-brand-start text-white' : 'bg-covered-50 text-covered-600'
                  }`}
                >
                  {i + 1}
                </span>
                <span>
                  <span className="block text-body font-semibold">{s.title}</span>
                  <span className="mt-1 block text-label font-normal text-ink-600">{s.body}</span>
                </span>
                {i === step ? (
                  <span
                    aria-hidden
                    key={`${step}-${playing}`}
                    style={{ '--stay': STAY[i] } as CSSProperties}
                    onAnimationEnd={() => playing && setStep((step + 1) % story.steps.length)}
                    className={`${playing ? css.progress : ''} ${seen ? '' : css.wait} absolute inset-x-0 bottom-0 h-1 bg-brand-start`}
                  />
                ) : null}
              </button>
            ))}
          </div>
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={() => setPlaying(!playing)}
              className="flex min-h-11 items-center gap-2 rounded-pill px-4 text-label text-ink-600 hover:text-ink-900 motion-reduce:hidden"
            >
              {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
              {playing ? story.pause : story.play}
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[900px] px-5 pt-14">
        <p className="pb-5 text-center text-label text-ink-600">{tracks.title}</p>
        <div className={`${css.marquee} overflow-hidden`}>
          <div className={`${css.run} flex w-max`}>
            {[0, 1].map((copy) => (
              <ul key={copy} aria-hidden={copy === 1} className="flex">
                {tracks.list.map((name) => (
                  <li key={name} className="flex items-center gap-3 pr-10 text-body-l text-ink-900">
                    <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-covered-dot" />
                    {name}
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
