# Library seat allocation

Students tap an RFID card to enter the library and are given a seat. Tapping out frees it.

**Status: phase 1 of 6.** Schema, seed and entry allocation work. Exit, break, waitlist offers,
ETA, background jobs, live updates and screens come in later phases.

## Run it

You need Docker and Node 20.19+, 22.12+ or 24+.

```sh
cp apps/api/.env.example apps/api/.env
npm install
npm run db:up        # PostgreSQL on localhost:5433
npm run db:migrate
npm run db:seed      # 3,000 seats, 5,000 students, 4 gates. Prints the gate keys.
npm run dev          # http://localhost:3000
npm test             # needs db:up. Uses its own databases, never your dev data.
```

Tap a card from Git Bash, using the `ENTRY-1` key the seed printed. Student 7's card is `04000000000007`.

```sh
curl localhost:3000/gate/entry \
  -H "x-gate-id: ENTRY-1" -H "x-gate-key: <key>" -H "content-type: application/json" \
  -d '{"eventId":"6f1c1b9e-52f5-4c1e-9d5e-0f6f5f0a7c11","cardUid":"04000000000007","occurredAt":"2026-01-05T09:00:00Z"}'
```

## POST /gate/entry

| `outcome` | Meaning | `openGate` |
| --- | --- | --- |
| `allocated` | New session. `session.seat.code` is the seat. | yes |
| `already_seated` | The student already has a seat. It is shown again. | yes |
| `waitlisted` | Library full. `waitlist.position` is their place. | no |
| `already_waiting` | Already in the queue, same place. | no |
| `ignored` | Same card, same gate, within 5 seconds. | no |
| `rejected` | `unknown_card` or `blocked_card`. | no |

Every processed tap answers 200. On any other status or a timeout, send the same event again with
the same `eventId`: it is processed once, and repeats return the first answer with `replayed: true`.

## How a seat is allocated

`EntryService` does all of this in one transaction, so a failure leaves nothing half done:

1. Insert the gate event. If its `event_id` exists, return the stored answer.
2. Lock the student's row, so two taps by one student run one after the other.
3. Stop if the tap is a duplicate, or the student is already seated or waiting.
4. Lock a free seat with `FOR UPDATE SKIP LOCKED`, so simultaneous taps never fight over one seat.
5. Start the session, or join the waitlist if there is no seat.

If the code were ever wrong, partial unique indexes still stop a second open session for a student
or a seat. They are at the end of `prisma/migrations/*_init/migration.sql`, because Prisma's schema
language cannot express them.

## Where to change things

Each class has one job and gets its dependencies through its constructor.

| To change | Edit |
| --- | --- |
| How seats are chosen | Add a `SeatStrategy` class and list it in `seats/seats.module.ts`. They are tried in order. |
| A duration or its limits | `settings/settings.schema.ts`. Changed values are read from the `settings` table on the next tap. |
| Which outcomes open the gate | `OPENS_GATE` in `gate/entry-result.ts` |
| Accepted tap format | `gate/gate-tap.ts` |
| How gates prove who they are | `gate/gate-device.guard.ts` |
| The size of the library | `LIBRARY_LAYOUT` in `prisma/seed/seats.ts` |
| Where "now" comes from | `Clock` in `common/clock.ts`. Tests replace it with a fake. |

To change the schema, edit `prisma/schema.prisma` and run
`npx prisma migrate dev --name <what_changed>` in `apps/api`.

## Assumptions

1. Waitlisted students wait outside: the gate stays shut. When a seat is held for them, they claim
   it by tapping in, since the API has no separate claim endpoint.
2. A saved preference is a level, a zone letter, or both, and a seat must match all of it. If none
   is free, the student gets the emptiest zone anywhere.
3. The emptiest zone is the one with the most available seats. Ties go to the lowest level, zone
   and seat number.
4. While anyone is waiting, new arrivals join the queue even if a seat is free at that moment.
5. Sessions start at server time, including for taps a gate stored while offline. The gate's own
   clock is used only for the 5-second rule.
6. The 5-second rule compares taps of the same type (entry, exit or break). An ignored tap is
   recorded but does not open the gate again.
7. A student can have more than one card, but only one session.
8. Two tables were added to the seven in the brief: `gate_devices` for per-device keys, and
   `settings` for durations an admin can change.
