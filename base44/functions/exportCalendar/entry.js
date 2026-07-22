// NOT part of the frontend build — this is the Base44 backend function source.
// Once you run `npx base44 create` and have your backend project, deploy this
// file there as the `exportCalendar` function (Base44's backend functions run
// on Deno). The frontend wrapper at src/functions/exportCalendar.js calls it
// via base44.functions.fetch('/exportCalendar').
import { createClientFromRequest } from 'npm:@base44/sdk';

function escapeICS(text = '') {
  return String(text).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function formatICSDateTime(date) {
  // Floating local time (no Z/TZID) — matches the wall-clock time the user entered.
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return new Response('Unauthorized', { status: 401 });
    }

    // Only reminders are calendar events — tasks are a plain to-do list and never exported.
    const tasks = await base44.entities.Task.list('-due_date', 5000);
    const reminders = tasks.filter((t) => t.type === 'reminder' && t.due_date && t.due_time);

    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TheBinder//Calendar Export//EN', 'CALSCALE:GREGORIAN'];

    for (const reminder of reminders) {
      const start = new Date(`${reminder.due_date}T${reminder.due_time}:00`);
      const end = new Date(start.getTime() + 30 * 60000);
      lines.push(
        'BEGIN:VEVENT',
        `UID:${reminder.id}@thebinder.app`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
        `DTSTART:${formatICSDateTime(start)}`,
        `DTEND:${formatICSDateTime(end)}`,
        `SUMMARY:${escapeICS(`Reminder: ${reminder.title}`)}`,
        reminder.description ? `DESCRIPTION:${escapeICS(reminder.description)}` : null,
        `PRIORITY:${reminder.priority === 'high' ? 1 : reminder.priority === 'medium' ? 5 : 9}`,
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
