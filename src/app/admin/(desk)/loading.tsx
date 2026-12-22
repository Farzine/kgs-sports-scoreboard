/** Shown at once while the next page of the desk is on its way. */
export default function Loading() {
  return (
    <div role="status" className="animate-pulse space-y-6">
      <span className="sr-only">Loading</span>
      <div className="h-9 w-56 max-w-full rounded-md bg-secondary" />
      <div className="h-11 rounded-md bg-card" />
      <div className="grid gap-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="h-18 rounded-lg bg-card" />
        ))}
      </div>
    </div>
  );
}
