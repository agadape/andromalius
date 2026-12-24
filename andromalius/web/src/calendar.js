// A calendar file made in the browser. No calendar service hears about it.
const text = s => String(s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/[\\;,]/g, c => '\\' + c);
const stamp = t => new Date(t * 1000).toISOString().replace(/[-:]|\.\d+/g, '');
// lines may be 75 bytes long at most; longer ones continue on the next line after a space
const fold = line => { const out = []; let now = '', size = 0; for (const c of line) { const n = new TextEncoder().encode(c).length; if (size + n > 74) { out.push(now); now = ' '; size = 1; } now += c; size += n; } return [...out, now].join('\r\n'); };

/** `events` are { id, at, title, about, early }: `early` is how many seconds before `at` the reminder rings. The same id replaces an older entry. */
export const calendar = (events, url, made) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Andromalius//Reminders//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
  ...events.flatMap(e => ['BEGIN:VEVENT', `UID:${e.id}@andromalius`, `SEQUENCE:${made}`, `DTSTAMP:${stamp(made)}`, `DTSTART:${stamp(e.at)}`, `DTEND:${stamp(e.at + 1800)}`, `SUMMARY:${text(e.title)}`, `DESCRIPTION:${text(e.about)}`, `URL:${url}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(e.title)}`, `TRIGGER:-PT${Math.round((e.early ?? 0) / 60)}M`, 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR', ''].map(fold).join('\r\n');

export function save(file, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([file], { type: 'text/calendar;charset=utf-8' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
