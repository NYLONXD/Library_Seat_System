# Library seat allocation

For the Nava Nalanda Central Library of Thapar Institute of Engineering & Technology, Patiala.

Students tap their ID card at the entrance of a library with 3,000 seats and are told where to sit.
Tapping out frees the seat. When the library is full, they wait on the sofas in a first-come queue
and are called when a seat is ready.

```
 card reader ─ kiosk page ┐
                          ├─ gate agent ── web server ── API ── PostgreSQL
 ESP32 card reader ───────┘  keeps taps     nginx        NestJS
                             while offline    │            └─ a job every 30 seconds
                                              └─ student app, level displays, staff panel
```

| Folder | What it is |
| --- | --- |
| `apps/api` | The backend: rules, database, live updates, simulator, tests |
| `apps/web` | All screens: gate kiosk, student app (PWA), level display, staff panel |
| `apps/gate-agent` | Runs on the computer at a gate and stores taps while the network is down |
| `firmware/gate-reader` | ESP32 card reader, as an alternative to a USB reader |

## Start it

### With Docker

```sh
docker compose up --build -d
docker compose logs setup       # prints a link for each gate kiosk
```

Open <http://localhost:8080>. Phones on the same Wi-Fi can use `http://<this computer's address>:8080`.

### For development

You need Node 22.22+ or 24+, and Docker for the database.

```sh
npm install
npm run setup      # settings, database, demo data. Prints a link for each gate kiosk.
npm run dev        # http://localhost:5173
```

With Node 25, npm warns that `@nestjs/schematics` and `@angular-devkit` do not support it. They only
generate code, and nothing here uses them.

### Demo accounts

| Who | Sign in as | Password | Card number |
| --- | --- | --- | --- |
| Students 1 to 5000 | `S00001` to `S05000` | `library` | `04` and the number as 12 hex digits. Student 7: `04000000000007` |
| Staff | `staff` | `library` | |
| Admin | `admin` | `library` | |

**The library is open from 8 AM to 8 PM, so outside those hours every entry is refused.** To test in
the evening, run `npm run sim -- open`. Go back with `npm run sim -- hours`.

## Try everything

The commands are for development. With Docker, write `docker compose run --rm sim` in place of
`npm run sim --`, and port 8080 in place of 5173.

1. **Get a seat.** Open the `ENTRY-1` link, type `04000000000007` under "Card number" and press Tap.
   A USB card reader works too: it types the number and presses Enter.
2. **Student app.** Open <http://localhost:5173/student> and sign in as `S00007`. It shows the same
   seat, how long it is yours, and a button to extend.
3. **Break.** Open the `EXIT-1` link, press Break and tap card 7. Tap at `ENTRY-1` again within 20
   minutes to get the same seat back.
4. **500 at once.** `npm run sim -- rush --free 100` empties the library, leaves 100 seats and sends
   500 taps at the same moment. 100 get a seat, 400 wait.
5. **Queue.** Open <http://localhost:5173/display/1> and the staff panel, <http://localhost:5173/staff>.
   Release a seat in the staff panel. The first student in line is called on the display and has 10
   minutes. Sign in to the student app with their number to claim it, or tap their card at the
   `SOFA-1` link.
6. **Overstay.** In Settings (as `admin`), set Session to 1 minute, then let a new student in. After
   the minute and the next check, their seat turns red on the map. It is never given away until they
   tap out or staff release it.
7. **Exam days.** In Settings, add today as an exam day. Closing time moves to 10 PM.
8. **A busy day.** `npm run sim -- day --rate 20` keeps students coming and going, and all screens
   follow live. Stop it with Ctrl+C.
9. **Network failure.** See [the gate agent](#the-gate-agent).

`npm run sim` lists all simulator commands.

## The rules, and where to change them

Each class has one job and is given what it needs, so most changes touch one file.

| Rule | Where |
| --- | --- |
| All durations and opening hours | The Settings page. Defaults and limits: `settings/settings.schema.ts` |
| How a seat is chosen: saved preference first, then the emptiest zone | Classes in `seats/strategies`, listed in `seats/seats.module.ts`. They are tried in order. |
| What an entry, exit or break tap does | `gate/entry.handler.ts`, `exit.handler.ts`, `break.handler.ts` |
| Which answers open the gate | `OPENS_GATE` in `gate/tap-result.ts` |
| Who is next, and how long a seat is held for them | `waitlist/waitlist.service.ts`, `offers/offers.service.ts` |
| "Expected around 6:30 PM" | `waitlist/eta.service.ts` |
| When a session can be extended | `sessions/sessions.service.ts` |
| What the 30-second job does | Classes in `jobs/tasks`, listed in `jobs/jobs.module.ts` |
| When the library is open | `hours/opening-hours.ts` |
| Who can sign in | `auth/university-directory.ts` |
| Size of the library | `LIBRARY_LAYOUT` in `prisma/seed/seats.ts`, before the first start |
| What the kiosk says | `apps/web/src/screens/kiosk/describe-answer.ts` |
| The university's logo, names and colours, and the colours of the levels | `apps/web/src/brand` |
| App icon, and the app's name on a phone | `apps/web/public`, `apps/web/index.html` |

Paths without a folder are in `apps/api/src`. After changing `prisma/schema.prisma`, run
`npx prisma migrate dev --name <what_changed>` in `apps/api`.

### Why two students never get the same seat

A tap is one database transaction. It locks the student, takes a free seat with
`FOR UPDATE SKIP LOCKED`, so simultaneous taps pass over each other's seats without waiting, and
starts the session. Joining, leaving and serving the queue happen one at a time behind one lock.
Partial unique indexes allow only one open session per student and per seat, so even a bug in the
code could not seat two people on one chair.

Locks are always taken in the same order, or two taps could wait for each other for ever: gate
event, student, queue, then sessions and seats.

## API

Behind the web server every address starts with `/api`. Errors have the form `{ statusCode, message }`.

| Address | Who | What |
| --- | --- | --- |
| `POST /gate/entry`, `/gate/exit`, `/gate/break` | gate | A card tap |
| `GET /auth/accounts` | anyone | `isDemo`: whether the accounts are made up |
| `POST /auth/login` | anyone | `{ username, password }`, returns a token |
| `GET /me/session` | student | Seat, times, and whether it can be extended |
| `POST /me/extend` | student | More time, only while nobody is waiting |
| `GET /waitlist/me` | student | Place in line and expected time, or the seat on offer |
| `POST /me/claim` | student | Take the seat on offer |
| `GET`, `PUT /me/preferences` | student | Preferred level and zone |
| `GET /seats/summary` | anyone | Free seats by level and zone, opening hours |
| `GET /seats?level=1` | anyone | Every seat of a level |
| `GET /waitlist/calls` | anyone | Seats on offer, with the end of the roll number |
| `GET /admin/attention` | staff | Overstayed sessions and the queue |
| `GET /admin/seats/:id` | staff | A seat and who has it |
| `POST /admin/seats/:id/block`, `/unblock` | staff | Take a seat out of use, or back |
| `POST /admin/sessions/:id/release` | staff | End a session |
| `GET /admin/settings` | staff | Durations and hours |
| `PUT /admin/settings` | admin | Change them |

Students and staff send `Authorization: Bearer <token>`. Gates send `X-Gate-Id` and `X-Gate-Key`.

### Gate taps

```json
{ "eventId": "a new UUID for each tap", "cardUid": "04A32B1C", "occurredAt": "2026-03-02T09:00:00Z" }
```

Every tap that was processed answers 200 with an `outcome`, `openGate`, and the seat or the place in
line. After any other status or no answer, send the same event again. Each event is processed once,
and a repeat returns the first answer with `replayed: true`.

| `outcome` | Meaning | Gate opens |
| --- | --- | --- |
| `allocated`, `already_seated` | Has a seat | yes |
| `claimed` | Took the seat that was on offer | yes |
| `resumed` | Back from a break in time | yes |
| `waitlisted`, `already_waiting` | In line. Waits on a sofa. | yes |
| `break_started`, `already_on_break` | Seat is held | yes |
| `exited`, `left_waitlist`, `nothing_to_end` | Leaves. Nobody is ever kept inside. | yes |
| `ignored` | Same card at the same gate within 5 seconds | no, it just did |
| `outdated` | A stored tap from before the student's last tap | no |
| `rejected` | `reason`: `unknown_card`, `blocked_card` or `library_closed` | no |

## Gates

Add a gate, or give one a new key. The key is shown once.

```sh
npm run gate:add -- NORTH-1 "North door"
docker compose run --rm setup npm run gate:add -- NORTH-1 "North door"      # with Docker
```

Then open `/kiosk` on the kiosk computer and enter the gate id and key.

### The gate agent

The agent sits between a gate and the library. It writes each tap to disk first, then sends the taps
one by one in order. If the library does not answer in 1.5 seconds, the gate opens anyway and the
tap is sent later. From then on the gate opens at once, until the library answers again. The kiosk
page is opened through the agent, so it needs no other settings and even starts while the network is
down.

Try it, with the demo gate `ENTRY-1`:

```sh
npm run dev:agent                            # Docker: docker compose --profile agent up -d
```

1. Open the `ENTRY-1` kiosk link with `http://localhost:4100` in place of the first part.
2. Stop `npm run dev` (Docker: `docker compose stop api`) and tap a card. The kiosk says "Walk through".
3. Start it again. Within seconds the student has a seat, as you can see in the student app.

At a real gate, copy `apps/gate-agent/.env.example` to `.env`, fill it in, and run
`npm run build && npm start -w @library/gate-agent` as a service. `GET /agent/status` tells how many
taps are waiting. Taps the library refuses are kept in `data/set-aside`.

### ESP32 reader

See [firmware/gate-reader](firmware/gate-reader/README.md) for wiring and set-up.

## Going live

1. **Logins.** The library keeps no staff accounts, because the university already has `staff_users`.
   Write a class that extends `UniversityDirectory` with one method, `verify(username, password)`,
   and return it from `chooseDirectory` in `auth/auth.module.ts`. The sign-in page then stops saying
   that it is a demo.
2. **Settings.** Copy `.env.example` to `.env`, set `DEMO_MODE=false`, your own `JWT_SECRET` and
   `DB_PASSWORD`. Start with an empty database: demo students and gates are not removed.
3. **Students and cards.** Load them from the university's system, for example every night.
   `student_no` is the roll number:

   ```sql
   INSERT INTO students (student_no, name) VALUES ('S09001', 'A Student')
     ON CONFLICT (student_no) DO UPDATE SET name = excluded.name;
   INSERT INTO cards (student_id, uid) SELECT id, '04A32B1C' FROM students WHERE student_no = 'S09001'
     ON CONFLICT (uid) DO NOTHING;   -- uid: capital letters and digits only
   ```

   Store the number the way your readers send it, because they differ. The ESP32 sends the card's
   bytes in hex. Some USB readers send a decimal number, or the bytes in reverse.

4. **Logo.** It belongs to the university. Ask for permission to use it, and for the original file to
   put in place of `apps/web/src/brand/logo.webp`.
5. **HTTPS.** Put the web server behind the university's HTTPS proxy. Without HTTPS, passwords cross
   the network unprotected and phones cannot install the student app.
6. **Gate network.** Keep gates on a network of their own. The number of a simple RFID card can be
   copied, so it says who a student claims to be, but does not prove it.
7. **Backups.** Every night, and keep them on another computer:

   ```sh
   docker compose exec db pg_dump -U library -Fc -f library.dump library
   docker compose cp db:library.dump .
   ```

   To go back to one:

   ```sh
   docker compose stop api
   docker compose cp library.dump db:library.dump
   docker compose exec db pg_restore -U library -d library --clean --if-exists library.dump
   docker compose start api
   ```

More API processes can run side by side: `docker compose up -d --scale api=3`. They share all state
through PostgreSQL, live updates included.

## Tests

```sh
npm test             # needs the database: npm run db:up
npm run typecheck
```

The API tests start real API processes against real PostgreSQL databases of their own and never
touch your data. They cover 500 simultaneous entries for 100 seats across four processes, replays,
expiry of breaks and offers, overstays, expected times, roles, live updates and offline taps. The
agent tests cover outages, restarts, lost answers and order.

## Assumptions

1. Waiting students come in and use the sofas, which are on every level. They take the seat they are
   offered in the app or by tapping a reader beside the sofas.
2. Open from 8 AM to 8 PM, and to 10 PM on exam days, in the time zone `Asia/Kolkata`.
3. An extension is 60 minutes, as often as the student likes, but never past closing time.
4. While anyone is waiting, new students join the queue even if a seat is free at that moment.
5. A saved preference is a level, a zone, or both. If no such seat is free, the student gets the
   emptiest zone anywhere.
6. Sessions start when the library processes the tap, also for taps stored offline.
7. A student who comes back late from a break is treated like one who just arrived.
8. Two tables were added to the seven in the brief: `gate_devices` for the keys, and `settings`.
9. Four levels with 750 seats each, as in the brief. The library's website shows five floors, Ground
   to Fourth, and over 1,000 seats. `LIBRARY_LAYOUT` takes other numbers, with 0 for a ground floor.
