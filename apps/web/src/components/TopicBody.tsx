import type { Topic } from '@/docs/types';
import type { Lang } from '@/site';
import { text } from '@/text';

/** What it is for, the steps, and what is good to know: on the Docs page and in the search box */
export function TopicBody({ topic, lang }: { topic: Topic; lang: Lang }) {
  return (
    <div className="flex max-w-[640px] flex-col gap-4 text-body text-ink-600">
      <p>{topic.about}</p>
      {topic.steps ? (
        <ol className="flex flex-col gap-2.5">
          {topic.steps.map((s, i) => (
            <li key={s} className="flex gap-3">
              <span
                aria-hidden
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-pill bg-brand-50 text-caption font-semibold tabular-nums text-brand-700"
              >
                {i + 1}
              </span>
              <span className="min-w-0 text-ink-900">{s}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {topic.notes ? (
        <div className="rounded-md bg-surface-2 p-4">
          <p className="pb-1 text-label font-semibold text-ink-900">{text[lang].docs.goodToKnow}</p>
          <ul className="flex list-disc flex-col gap-1 pl-5 marker:text-brand-600">
            {topic.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
