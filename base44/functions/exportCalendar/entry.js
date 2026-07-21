// NOT part of the frontend build — this is the Base44 backend function source.
// Once you run `npx base44 create` and have your backend project, deploy this
// file there as the `exportCalendar` function (Base44's backend functions run
// on Deno). The frontend wrapper at src/functions/exportCalendar.js calls it
// via base44.functions.fetch('/exportCalendar').
import { createClientFromRequest } from 'npm:@base44/sdk';

function escapeICS(text = '') {
  return String(text).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function toICSDate(dateStr) {
  // due_date is stored as YYYY-MM-DD; render as an all-day VALUE=DATE
  return dateStr.replace(/-/g, '');
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return new Response('Unauthorized', { status: 401 });
    }

    const tasks = await base44.entities.Task.list('-due_date', 5000);
    const eventsWithDates = tasks.filter((t) => t.due_date);

    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TheBinder//Calendar Export//EN', 'CALSCALE:GREGORIAN'];

    for (const task of eventsWithDates) {
      lines.push(
        'BEGIN:VEVENT',
        `UID:${task.id}@thebinder.app`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
        `DTSTART;VALUE=DATE:${toICSDate(task.due_date)}`,
        `SUMMARY:${escapeICS(`${task.type === 'reminder' ? 'Reminder' : 'Task'}: ${task.title}`)}`,
        task.description ? `DESCRIPTION:${escapeICS(task.description)}` : null,
        `PRIORITY:${task.priority === 'high' ? 1 : task.priority === 'medium' ? 5 : 9}`,
        'END:VEVENT'
      );
    }

    lines.push('END:VCALENDAR');
    const icsContent = lines.filter(Boolean).join('\r\n');

    return new Response(icsContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'attachment; filename="calendar.ics"',
      },
    });
  } catch (error) {
    console.error('exportCalendar error:', error);
    return new Response('Failed to generate calendar', { status: 500 });
  }
});
