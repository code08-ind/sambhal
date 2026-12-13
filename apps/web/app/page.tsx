import en from '@sambhal/shared/i18n/en.json';

// Phase 0 placeholder. The home page and dashboard (Designs/web_*) are built in Phase 4.
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-[560px] flex-col justify-center gap-6 px-5 py-10">
      <div className="rounded-lg bg-gradient-to-br from-brand-start to-brand-end p-6">
        <p className="text-metric-l text-on-brand">{en.app.name}</p>
      </div>
      <h1 className="text-display">{en.welcome.title}</h1>
      <p className="text-body text-ink-600">{en.welcome.body}</p>
    </main>
  );
}
