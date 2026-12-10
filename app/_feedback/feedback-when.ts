// When something happened, in words.
//
// The kit brings its own rather than reaching for the app's date helper,
// because every app names that something different and the kit has to drop in
// without edits. If this app has its own and you'd rather see its format, swap
// the two calls in the pages — nothing else uses this.
export function when(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
