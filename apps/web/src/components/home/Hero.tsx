'use client';
// The top of the home page: the app's launch screen, with a phone that plays the four steps.
import { Pause, Play } from 'lucide-react';
import {
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { Lang } from '@/site';
import { text } from '@/text';
import { homeText } from '@/homeText';
import {
  Fridge,
  Invoice,
  PhoneAndKey,
  ReceiptAndCalendar,
  ScooterAndShield,
  WasherAndTv,
} from './art';
import css from './home.module.css';
import { after, Phone } from './PhoneScenes';

/** How long each step stays: long enough to read its last line */
const STAY = ['4600ms', '5200ms', '4800ms', '5000ms'];

const objects: {
  Art: () => ReactNode;
  at: string;
  depth: number;
  from: [string, string, string];
}[] = [
  {
    Art: Fridge,
    at: 'left-[3%] top-14 w-32 xl:w-40',
    depth: 16,
    from: ['-160px', '-120px', '-30deg'],
  },
  {
    Art: PhoneAndKey,
    at: 'right-[3%] top-12 w-32 xl:w-40',
    depth: -20,
    from: ['160px', '-120px', '30deg'],
  },
  {
    Art: Invoice,
    at: 'left-[11%] top-[290px] w-24 xl:w-28',
    depth: -12,
    from: ['-200px', '40px', '-20deg'],
  },
  {
    Art: ReceiptAndCalendar,
    at: 'right-[11%] top-[300px] w-24 xl:w-28',
    depth: 14,
    from: ['200px', '40px', '20deg'],
  },
  {
    Art: WasherAndTv,
    at: 'bottom-10 left-[2%] w-36 xl:w-44',
    depth: 18,
    from: ['-160px', '140px', '20deg'],
  },
  {
    Art: ScooterAndShield,
    at: 'bottom-12 right-[2%] w-36 xl:w-44',
    depth: -18,
    from: ['160px', '140px', '-20deg'],
  },
];

const place = [
  'lg:col-start-1 lg:row-start-1',
  'lg:col-start-1 lg:row-start-2',
  'lg:col-start-3 lg:row-start-1',
  'lg:col-start-3 lg:row-start-2',
];

export function Hero({ lang, children }: { lang: Lang; children: ReactNode }) {
  const t = text[lang].hero;
  const { story } = homeText[lang];
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [seen, setSeen] = useState(true);
  const band = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  // Nothing plays while the phone is off the screen
  useEffect(() => {
    if (!stage.current) return;
    const watch = new IntersectionObserver(([e]) => setSeen(e!.isIntersecting), { threshold: 0.2 });
    watch.observe(stage.current);
    return () => watch.disconnect();
  }, []);

  function lean(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = band.current!;
    el.style.setProperty('--mx', String((e.clientX / innerWidth - 0.5) * 2));
    el.style.setProperty('--my', String((e.clientY / innerHeight - 0.5) * 2));
  }

  return (
    <section
      ref={band}
      onPointerMove={lean}
      className={`${css.band} ${playing ? '' : css.paused} relative overflow-hidden rounded-b-[40px] text-white`}
    >
      <div aria-hidden className="absolute inset-0 mx-auto hidden max-w-[1500px] lg:block">
        {objects.map(({ Art, at, depth, from: [fx, fy, fr] }, i) => (
          <div
            key={i}
            className={`${css.object} ${at}`}
            style={{ '--depth': depth } as CSSProperties}
          >
            <div
              className={css.fly}
              style={{ ...after(i * 60), '--fx': fx, '--fy': fy, '--fr': fr } as CSSProperties}
            >
              <div className={css.drift} style={after(i * -1300)}>
                <Art />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="relative mx-auto flex max-w-[1080px] flex-col items-center px-5 pb-16 pt-14 md:pt-20">
        <div
          id="get-app"
          className="flex max-w-[760px] scroll-mt-24 flex-col items-center gap-6 text-center"
        >
          <h1 className={`${css.title} ${css.rise} font-display font-semibold`}>
            {t.title} <span className="text-[#BDF3CD]">{t.accent}</span>
          </h1>
          <p className={`${css.rise} max-w-[560px] text-body-l`} style={after(120)}>
            {t.body}
          </p>
          <div
            className={`${css.rise} flex w-full max-w-[520px] flex-col items-center gap-5`}
            style={after(240)}
          >
            {children}
          </div>
        </div>

        <div
          ref={stage}
          id="how"
          role="group"
          aria-label={story.label}
          className="mt-14 grid w-full scroll-mt-24 grid-cols-2 items-center gap-x-3 gap-y-3 lg:grid-cols-[1fr_292px_1fr] lg:gap-x-12 lg:gap-y-0"
        >
          <div
            className={`${css.rise} col-span-2 mb-4 justify-self-center lg:col-span-1 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mb-0`}
            style={after(360)}
          >
            <Phone lang={lang} step={step} />
          </div>
          {story.steps.map((s, i) => (
            <button
              key={s.title}
              type="button"
              aria-pressed={i === step}
              onClick={() => {
                setStep(i);
                setPlaying(false); // they chose this one: it stays
              }}
              className={`${place[i]} relative h-full overflow-hidden rounded-md p-4 text-left lg:h-auto lg:p-6 ${css.smooth} ${
                i === step
                  ? 'bg-white text-[#111214] shadow-2'
                  : 'bg-black/15 text-white hover:bg-black/25'
              }`}
            >
              <span className="block font-display text-headline font-semibold leading-tight lg:text-[28px]">
                {s.title}
              </span>
              <span className="mt-1.5 block text-label font-normal lg:text-body">{s.body}</span>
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
        <button
          type="button"
          onClick={() => setPlaying(!playing)}
          className="mt-6 flex min-h-11 items-center gap-2 rounded-pill px-4 text-label font-semibold hover:bg-black/15 motion-reduce:hidden"
        >
          {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          {playing ? story.pause : story.play}
        </button>
      </div>
    </section>
  );
}
