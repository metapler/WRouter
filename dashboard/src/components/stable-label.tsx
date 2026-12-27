export function StableLabel({
  idle,
  busy,
  pending,
}: {
  idle: string
  busy: string
  pending: boolean
}) {
  return (
    <span className="stable-label" aria-busy={pending || undefined}>
      <span className={pending ? "invisible" : undefined} aria-hidden={pending || undefined}>
        {idle}
      </span>
      <span className={pending ? undefined : "invisible"} aria-hidden={!pending || undefined}>
        {busy}
      </span>
    </span>
  )
}
