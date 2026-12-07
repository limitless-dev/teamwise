# A model writes on in the backend, and is watched as it writes

**Status:** accepted

## Context

Every text a model writes (a briefing, risk notes, a Merge Request summary, an order of Findings, a handover plan, a guide, an answer, a draft) was one request the browser waited on: nothing to see until the whole answer was there, and a model that thinks first can take a minute. A screen that was left lost sight of the request, showed nothing was under way when it was opened again, and a second click asked the model a second time.

## Decision

Asking for a text starts a Writing in the backend and answers at once. The Writing goes on whatever the screen that asked does, and there is one at a time of a kind about a subject: asking again while it is under way joins it. Writings are kept in memory, from the click until an hour after they ended.

The model is asked to stream. What teamwise does on the way (what it reads, which model it waits for, that the model is thinking or writing, that it ran out of room and was given more), the end of the model's thinking and the answer as far as it is written are part of the Writing, and the web app is told of every change over one stream of server-sent events it holds open for as long as it is open. That stream is the web app's only source of Writings.

A note is stored by the backend when its Writing ends, as before. An answer and a draft are stored nowhere, so they stay with the ended Writing until a screen takes them.

## Alternatives rejected

- **Keep the request open and only stream into it.** The least change. Rejected because the stream dies with the page, which is the half of the problem that costs the lead a second wait.
- **A BullMQ job for each Writing**, as collections are. It would survive a restart of the backend. Rejected because a model's answer cannot be resumed halfway, so a restart costs the same click either way, and each piece of text would have had to go through Redis to reach the browser.
- **Polling, or a long wait as `refresh/written` is.** No new kind of connection. Rejected because text that arrives a few words at a time means a request every tenth of a second; one stream carries it.
- **Showing steps only, without asking the gateway to stream.** Nothing unproven. Rejected because the long wait is the model's, and steps of teamwise's own say nothing during it.

## Consequences

- A restart of the backend ends every Writing under way. The web app finds none when its stream reconnects and reads the notes again; the lead asks again.
- What cannot be written (a Project without sprint data, a Merge Request GitLab does not have, a gateway that refuses) is said by the Writing, as `failed` with the reason, and no longer by the request that asked. It stays said for an hour, or until it is asked again.
- Whether the company's gateway streams is unproven. A gateway that answers a streamed request all at once is read as it is; one that refuses a streamed request is asked the plain way and that model is not asked to stream again until a restart. Either way notes are written and the screen shows teamwise's own steps only. The connection check has a row for it.
- A model's thinking is shown as it comes and kept nowhere. It is the model talking to itself, shown as proof of life; nothing reads it.
- The text shown while a Writing is under way is unfinished and carries no links. The stored note replaces it when the Writing ends.
- Two browser tabs, or two people on one copy of teamwise, see the same Writing: the stream tells every Writing to everyone.
