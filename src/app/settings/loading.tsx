export default function SettingsLoading() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <div className="h-20 w-full animate-pulse rounded-2xl bg-[var(--bg-sunken)]" />
      <div className="h-96 w-full animate-pulse rounded-3xl bg-[var(--bg-sunken)]" />
    </div>
  );
}
