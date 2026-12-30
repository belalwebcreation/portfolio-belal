// datetime-local <-> ISO conversion in the viewer's local timezone.
// Bug fixed: slicing the UTC ISO string showed Dhaka 10:00 as 04:00.
// offsetMinutes is minutes east of UTC (Dhaka = +360); defaults to local.
const pad = (n) => String(n).padStart(2, '0')

export function toLocalInputValue(iso, offsetMinutes) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const offset = offsetMinutes ?? -date.getTimezoneOffset()
  const shifted = new Date(date.getTime() + offset * 60000)
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`
}

export function fromLocalInputValue(value, offsetMinutes) {
  if (!value) return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value)
  if (!match) return ''
  const [, y, mo, d, h, mi] = match.map(Number)
  const offset = offsetMinutes ?? -new Date(y, mo - 1, d, h, mi).getTimezoneOffset()
  return new Date(Date.UTC(y, mo - 1, d, h, mi) - offset * 60000).toISOString()
}
