# Lane Logic

A driving-license portal for a regional transport office (RTO), from the learner's license application
to a digital license with a QR code, with two computer-vision tools: one counts vehicles in Indian
traffic video, the other names road signs.

**Built with** React, Node.js/Express, MariaDB, Django, Flask, PyTorch, TensorFlow and OpenCV.

![Counting vehicles in a video of a busy junction in Cuttack](docs/images/vehicle-counter.jpg)

## Highlights

- **Vehicle counting trained on Indian roads.** Trained further on 3,000 Indian traffic pictures, YOLOX-S
  finds **88%** of the vehicles in 500 pictures it had never seen, up from 48%.
- **The whole license process.** Apply, get approved, book a driving test, pass, and the license is issued
  automatically.
- **Licenses anyone can check.** The QR code on a digital license is signed, so made-up or altered ones are refused.
- **Three roles, enforced by the API**, with an audit log of who changed what.
- **Tested.** API, web app and vehicle counter each have automated tests, run by GitHub Actions on every push.

## A closer look

| | |
|---|---|
| ![Admin dashboard](docs/images/admin-dashboard.png) **Admin dashboard**: live figures, bookings and CSV exports | ![Digital license with a QR code](docs/images/digital-license.png) **Digital license** with a signed QR code |
| ![License check page saying the license is valid](docs/images/verify-license.png) **License check**: what anyone sees after scanning it | ![List of road signs](docs/images/road-signs.png) **Road signs**: a list to learn from, a quiz, and photo recognition |

The people and licenses shown are made up.

### Training the vehicle model

The ready-made model hardly noticed two-wheelers and had no idea what an auto-rickshaw is:

![The same junction before and after training](docs/images/before-after.jpg)

Share of real vehicles found in 500 test pictures kept out of training:

| Vehicle | Before | After |
|---|---|---|
| Car | 89% | **93%** |
| Motorbike, scooter | 28% | **86%** |
| Auto-rickshaw | – | **86%** |
| Lorry | 45% | **77%** |
| Bus | 50% | **77%** |
| Bicycle | – | **56%** |
| **All vehicles** | **48%** | **88%** |

After training, 86% of what it reports is right (83% before). It still mixes up some buses and lorries, and in the
picture above it takes a roadside fence for a lorry. The
[training scripts](vehiclecount%28backend%29/training/README.md) and full results are included.

## What each role can do

- **Users** apply for a learner's license (LLR), book a driving test from the free hourly slots once it is approved,
  and follow their progress (LLR → test → driving license) on a *My Applications* timeline.
  Once licensed, they can show or print their digital license. *Road Signs* has a list to learn from, a quiz,
  and names the sign in a photo.
- **Staff** evaluate driving tests and manage vehicle records. Marking a test *Passed* issues the
  applicant's driving license automatically (valid 20 years).
- **Admins** manage users, learner's licenses, driving licenses and vehicles. Their dashboard shows
  live figures and anything needing attention, and exports the records as CSV. An audit log shows
  who changed which record, when, and what changed.
- **Traffic sign recognition**: upload a photo of an Indian road sign and a TensorFlow model names it (85 classes).
- **Vehicle counter**: counts vehicles crossing a line in a traffic video, by type, in the sample video or your own.

## How it fits together

| Service | Folder | Stack | Port |
|---|---|---|---|
| Web app | `frontend/` | React 19 (Vite), MUI, Bootstrap | 3000 |
| API | `backend/` | Node + Express, JWT auth, MySQL/MariaDB | 5000 |
| Traffic sign recognition | `Traffic_Sign(Backend)/` | Flask + TensorFlow | 5001 |
| Vehicle counter | `vehiclecount(backend)/` | Django + OpenCV | 8000 |
| Database | `traffic_sign.sql` | MariaDB 10.4+ (e.g. XAMPP) | 3306 |

The web app talks to the API, which passes photos from *Road Signs* on to the traffic sign app.
The Staff sidebar links out to the two Python apps, which also run on their own.

## Prerequisites

- **Node.js** 20 or newer
- **MariaDB** 10.4+ (XAMPP's MySQL is MariaDB). Plain MySQL won't import the dump as-is.
- **Python** 3.11 or 3.12 (the traffic-sign app's Pillow and Keras need 3.11+; TensorFlow 2.18 doesn't support 3.13 yet)

## Setup

```bash
npm run setup
```

This installs the Node packages for the API and web app, creates `backend/.env` from
`backend/.env.example` with a fresh `JWT_SECRET` (an existing `.env` is never touched), and
creates a `.venv` for each Python app with its requirements. TensorFlow is a large download
(~600 MB); to skip the traffic-sign app for now, run `npm run setup:node` and
`npm run setup:python -- count` instead. If `python` on your PATH isn't the version you want,
set `PYTHON`, e.g. `PYTHON="py -3.11" npm run setup:python`.

> Examples like `NAME=value npm run …` are bash syntax. In PowerShell, set the variable first:
> `$env:PYTHON = "py -3.11"; npm run setup:python`.

Then:

1. **Fill in `backend/.env`**: your database password, and a Gmail address plus
   [app password](https://support.google.com/accounts/answer/185833) for password-reset emails.
2. **Create the database**:
   - *New database*: create a database called `traffic_sign`, then import `traffic_sign.sql`
     into it (phpMyAdmin → Import, or `mysql -u root -p traffic_sign < traffic_sign.sql`).
   - *Existing database*: run `npm --prefix backend run migrate` to apply any schema changes in
     `migrations/` (safe to run any time). If it was created before October 2026, also run
     `npm --prefix backend run hash-passwords` once to convert plain-text passwords to bcrypt hashes.
3. **Log in.** The dump includes demo accounts, for example `admin@gmail.com` (Admin),
   `staff@gmail.com` (Staff) and `lena@gmail.com` (User). To give one a password you know:
   ```bash
   npm --prefix backend run set-password -- admin@gmail.com your-new-password
   ```

## Running

```bash
npm run dev       # all four services
npm run dev:web   # just the API and web app (no Python needed)
```

Each service's output is prefixed with its name (`api`, `web`, `signs`, `count`). Ctrl+C stops them all.

- To run the web app on another port: `PORT=3001 npm run dev`.
- To move the API: set `API_PORT` in `backend/.env`, and point the web app at it with
  `REACT_APP_API_URL` in `frontend/.env` (see `frontend/.env.example`).
- **Vehicle counter:** "Get started" plays the sample video full screen *on the machine running
  the server*, counting live (Esc stops early), then shows the total. `/video/` counts without a
  window, which takes about as long as the video.
- **Your own footage:** "Use my own footage" takes a video of up to 500 MB, lets you place the counting line, and
  shows the count live in the browser. Uploads are deleted once counted. They work best from a still
  camera looking along the road.
- **Its model file** is `vehiclecount(backend)/models/indian_vehicles_yolox_s.onnx` (36 MB). It is
  [YOLOX-S](https://github.com/Megvii-BaseDetection/YOLOX) (Apache 2.0) trained further on 3,000 pictures from
  [UVH-26](https://huggingface.co/datasets/iisc-aim/UVH-26) by IISc Bangalore (CC BY 4.0,
  [arXiv 2511.02563](https://arxiv.org/abs/2511.02563)), with its 14 vehicle types merged into six. Without it the counter still works, but
  falls back to following anything that moves, which is less accurate and can't tell types apart.

## Configuration

**API** (`backend/.env`, see `.env.example`):

| Variable | Purpose |
|---|---|
| `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Database connection |
| `JWT_SECRET` | Signs login tokens and the QR codes on digital licenses; the API refuses to start without it. Changing it makes printed QR codes stop working |
| `EMAIL`, `EMAIL_PASSWORD` | Gmail account that sends password-reset codes and notifications |
| `NOTIFY_BY_EMAIL=1` | Email applicants when a test is booked, a result is recorded, a license is issued, and 30 and 7 days before a license expires. Off by default so testing with the demo accounts never emails real people; when off, messages are logged instead and expiry reminders wait. |
| `API_PORT` | API port (default 5000) |
| `TRAFFIC_SIGN_URL` | Where the traffic sign app runs (default `http://127.0.0.1:5001`). *Name a photo* needs it running. |

**Web app** (`frontend/.env`, see `.env.example`; read when the app starts or is built):

| Variable | Default |
|---|---|
| `REACT_APP_API_URL` | `http://localhost:5000/api` |
| `REACT_APP_TRAFFIC_SIGN_URL` | `http://127.0.0.1:5001` |
| `REACT_APP_VEHICLE_COUNTER_URL` | `http://127.0.0.1:8000` |
| `REACT_APP_PUBLIC_URL` | the address in the browser; put in license QR codes, so set it to one phones can open |

**Python apps** (environment variables, all optional):

| Variable | App | Default | Purpose |
|---|---|---|---|
| `FLASK_DEBUG=1` | Traffic signs | off | Flask debugger. It lets anyone who can open the page run code, so keep it off unless you need it. |
| `DJANGO_DEBUG=1` | Vehicle counter | off | Django debug pages |
| `DJANGO_SECRET_KEY` | Vehicle counter | random per start | Fixed secret key (nothing in the app currently needs one) |
| `DJANGO_ALLOWED_HOSTS` | Vehicle counter | `localhost,127.0.0.1` | Comma-separated hosts the app answers to |
| `VEHICLECOUNT_UPLOAD_DIR` | Vehicle counter | system temp folder | Where uploaded footage waits while it is counted, e.g. a drive with more space. The vehicle counter's settings can also go in `vehiclecount(backend)/.env` |
| `VEHICLECOUNT_SHOW_WINDOW=0` | Vehicle counter | on | Count without the full-screen video window |

## Tests and linting

```bash
npm test          # everything below
npm run lint
```

| Command | What it runs |
|---|---|
| `npm run test:backend` | ~290 API tests (Jest + supertest) against a real database |
| `npm run test:frontend` | Web app unit tests (Vitest) |
| `npm run test:count` | Vehicle counter tests (Django), using generated test videos |

The API tests **drop and recreate a separate `<DB_NAME>_test` database** from `traffic_sign.sql`
on every run, and refuse to run if that name would be your real database. Email is mocked, so
no real emails are sent. The vehicle counter's tests on the full 3-minute sample video are skipped
unless `VEHICLECOUNT_SLOW_TESTS=1` is set.

GitHub Actions (`.github/workflows/ci.yml`) runs the linters and all three test suites on every
push and pull request, with a MariaDB service for the API tests. The traffic-sign app is only
syntax-checked there, because of TensorFlow's size.

## Project layout

```
backend/                 Express API
  routes/                one file per resource (auth, OTP, LLR, DL, vehicles, driving tests, sign photos, admin reports)
  middleware/            auth (JWT + roles), validation, rate limits
  validators.js          request rules for every write route
  booking.js             driving-test booking rules (hours, capacity, booking window)
  licensing.js           issuing a driving license when a test is passed
  audit.js               the audit log; every route that changes a record writes through it
  reminders.js           license expiry reminders (checked at startup and every 6 hours)
  notifications.js       applicant emails (booking, result, license, expiry); mailer.js sends them
  tests/                 API tests
  scripts/               migrate, password migration, set-password and send-reminders tools
frontend/src/
  pages/admin|staff|user role-specific pages; pages/shared for pages used by several roles
  Component/             navbars, footer, route guard
  api.js                 the one HTTP client for the API (adds the login token)
  auth.js                login session (token and role in localStorage)
  config.js              addresses of the API and the two Python apps
  usePagedRows.js        loads tables a page at a time (server-side search and sorting)
  signs/                 the road signs (drawn as SVG) and quiz questions
  timeline.js            turns an applicant's records into the My Applications steps
Traffic_Sign(Backend)/   Flask app + trained model (traffic_sign_classifier.h5)
vehiclecount(backend)/   Django app; counting logic in vehiclecount/counter.py
  training/              scripts that trained the vehicle model
migrations/              SQL changes for databases created from an older dump
scripts/                 setup and dev helpers used by the root package.json
docs/images/             pictures in this README
```

## Known limitations

- The audit log covers changes made through the API. Changes made directly in the database, or with
  `set-password`, aren't recorded, and entries are kept forever.
- Expiry reminders go out while the API is running. If it isn't always on, run
  `npm --prefix backend run send-reminders` daily from a scheduler instead.
- The vehicle counter finds 194 vehicles in the sample video, against 189 by eye (176 without the model
  file). On 500 Indian traffic pictures it wasn't trained on, it finds 88% of vehicles, and 86% of what it
  reports is right; bicycles (56%), buses and lorries (77%) are weakest. Vans count as cars, and in
  crowded scenes it can mistake buses, or even a long fence, for lorries.
  Its counting line is placed for the sample video.
- The demo data has two accounts sharing `staff@gmail.com`, so email isn't yet unique in the database.
- Learner's licenses applied for before contact numbers were collected can't be licensed automatically
  (the license needs a contact number). Staff are told when this happens; issue those from *Manage DL*.

## Team

Built by **Team Agnes**: Nikhil P, Kailash and Navya.

## Credits

- **Traffic pictures for training:** [UVH-26](https://huggingface.co/datasets/iisc-aim/UVH-26) by IISc Bangalore, CC BY 4.0.
- **Vehicle model:** [YOLOX](https://github.com/Megvii-BaseDetection/YOLOX) by Megvii, Apache 2.0.
- **Junction in the pictures above:** from
  [Moving vehicles in Link road, Cuttack, Odisha](https://commons.wikimedia.org/wiki/File:Moving_vehicles_in_Link_road,_Cuttack,_Odisha.webm)
  by Subhashish Panigrahi, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0). `vehicle-counter.jpg` and
  `before-after.jpg` add the detected vehicles and are shared under the same license.
