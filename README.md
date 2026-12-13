# Event Ticket Booking System

## Project Overview

Event Ticket Booking System is a web application for discovering events, booking tickets, managing bookings, and administering event listings.

The project has two parts:

- **Backend:** Django and Django REST Framework provide the REST API, JWT authentication, event and booking rules, and PostgreSQL persistence.
- **Frontend:** A Next.js/React application styled with Tailwind CSS provides event discovery, authentication, booking and cancellation flows, and an admin event-management view. Its API client is configured with `NEXT_PUBLIC_API_BASE_URL`.

The database schema is managed with Django migrations. The backend supports PostgreSQL, including Neon PostgreSQL through `DATABASE_URL`.

## Deployment

- **Backend API:** [https://event-ticket-booking-system-mbge.onrender.com/api/events/](https://event-ticket-booking-system-mbge.onrender.com/api/events/)
- **Frontend:** [https://event-booking-aryan-4320.vercel.app/](https://event-booking-aryan-4320.vercel.app/)

The frontend source contains API calls for the backend and is intended to work when both applications are configured and run locally. **The deployed Render/Vercel frontend-to-backend integration is not working correctly and remains unfinished.** The hosted integration was left unresolved because there was not enough time to complete and verify it. Deployment environment variables and CORS settings still need to be checked together.

## Features and API

### Authentication

JWT authentication is provided by Simple JWT:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register/` | Register a user |
| `POST` | `/api/auth/login/` | Obtain access and refresh tokens |
| `POST` | `/api/auth/token/refresh/` | Refresh an access token |
| `GET` | `/api/auth/me/` | Get the authenticated user's username and staff status |

### Events

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/events/` | List upcoming events |
| `POST` | `/api/events/` | Create an event (admin only) |
| `GET` | `/api/events/search/` | Search by name, venue, category, date range, and price range |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/events/{event_id}/` | Retrieve or administer an event |
| `POST` | `/api/events/{event_id}/add-seats/` | Add seats (admin only) |
| `POST` | `/api/events/{event_id}/book/` | Book tickets (authenticated users) |

### Bookings

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/bookings/me/` | List the authenticated user's bookings |
| `POST` | `/api/bookings/{booking_id}/cancel/` | Cancel the user's booking |

### Business rules checked

- Event codes are unique.
- Booking ticket counts must be positive integers, and bookings cannot exceed available seats.
- Events that have started cannot be booked.
- Booking and seat updates use database transactions; the event's seat count is reduced on booking and restored on cancellation.
- A booking records its total price at booking time, so later changes to the event's ticket price do not change that total.
- Users can cancel only their own bookings, only before the event starts, and a booking cannot be cancelled more than once.
- Event create, update, delete, and seat-add operations require an admin/staff account.

**Snapshot limitation to review:** the booking stores a total-price snapshot, but does not store a separate unit-price or event-name snapshot. Booking responses expose the event's ID rather than a historical copy of event details. Confirm whether the assessment expects those additional fields.

**Search/list behavior to review:** the regular event list filters out past events, but the search endpoint currently searches all events. As a result, past events may appear in filtered search results even though booking them is rejected.

## Local Setup and Running

### Prerequisites

- Python compatible with the installed project dependencies
- Node.js and npm
- PostgreSQL locally, or a PostgreSQL connection URL (for example, a Neon database)

### Backend

Run these commands from the repository root in PowerShell:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env.local
```

Edit `.env.local` and replace the example values. Set `DJANGO_SECRET_KEY` to a private random value. For a local PostgreSQL database, set `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, and `POSTGRES_PORT` to match a database you have created. Alternatively, set `DATABASE_URL` to a PostgreSQL connection URL; when set, it takes precedence over the individual local PostgreSQL settings.

Then apply the migrations and start Django:

```powershell
python backend\manage.py migrate
python backend\manage.py runserver
```

The API is available at `http://127.0.0.1:8000/api/`. The backend's default CORS configuration permits the local frontend origins `http://localhost:3000` and `http://127.0.0.1:3000`.

### Frontend

In another terminal, from the repository root:

```powershell
Set-Location frontend
Copy-Item .env.example .env.local
npm ci
npm run dev
```

The provided `frontend/.env.example` sets `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000/api`. Keep the backend running at that address, or change the value to the API base URL you are using. The frontend is then available at `http://localhost:3000`.

To create an admin account for event management, use Django's `createsuperuser` command:

```powershell
python backend\manage.py createsuperuser
```

Run that command from the repository root with the virtual environment active and a configured database.

## Test Report

Verified during this repository audit:

- **Backend:** `python backend\manage.py test` — **33 tests passed**; Django system check reported no issues. The test settings require a separate non-production PostgreSQL branch configured in the root `.env.test.local`, with `DATABASE_URL_UNPOOLED` and `NEON_BRANCH`. Do not point test settings at a production branch.
- **Frontend typecheck:** `npm run typecheck` from `frontend/` — passed.
- **Frontend production build:** `npm run build` from `frontend/` — passed.

To configure the backend test environment, create `.env.test.local` in the repository root with `DATABASE_URL_UNPOOLED` set to the unpooled connection URL for an isolated test branch and `NEON_BRANCH` set to that branch's name. Keep the actual connection URL private. The test runner creates and destroys its test database on that configured branch.

The frontend package does not define a separate unit-test script. A successful local typecheck/build does not verify the deployed frontend-to-backend connection; that hosted integration remains to be fixed and tested.

## Screenshots

Captured from a local production build with temporary sample events in the isolated test database. No bookings were submitted; these images show the local UI, not the hosted deployment.

### Event discovery

![TicketFlow event discovery page with sample events](screenshots/event-discovery.png)

### Booking flow

![TicketFlow booking modal showing ticket quantity and total](screenshots/booking-modal.png)

## My AI Usage

### Tools used and how

- **Gemini:** used for refactoring.
- **v0 by Vercel:** used to design the frontend UI. The generated design was brought into **VS Code** to integrate and work on it alongside **GitHub Copilot**.

The exact prompt given to v0:

```text
Design a modern, clean Event Ticket Booking web application in React and Tailwind CSS with Lucide icons.

Brand & Aesthetic:
- Editorial, high-contrast light mode (crisp white cards, subtle slate borders, deep indigo/emerald accents, clean typography) — avoid generic purple gradients or cluttered sidebars.
- Top navbar with brand logo ("TicketFlow"), "Explore Events" link, "My Bookings" link (when logged in), "Admin Dashboard" badge/link (for admin users), and Login / Register / Logout actions.

Screens & Views to include:
1. **Events Discovery & Search Page (Default Landing)**:
        - Hero search & filter bar supporting: keyword search (`name`), `venue`, `category` pills/dropdown (`all`, `concert`, `conference`, `sports`, `theatre`), `start_date` / `end_date`, and `min_price` / `max_price`.
        - Responsive 3-column grid of Event Cards showing: `category` badge, `event_code`, `name`, `venue`, formatted `date_time`, `ticket_price`, `seats_available` badge (highlight low stock in amber and sold out in red), and a "Book Tickets" CTA button.
        - Booking Modal / Drawer: triggered on clicking "Book Tickets", shows event summary, ticket quantity stepper (`1` to `seats_available`), live total price calculation (`tickets * ticket_price`), and "Confirm Booking" button.

2. **My Bookings Page (`/bookings/me`)**:
      - Clean list/cards of the user's bookings showing booking ID, event name, venue, date/time, `tickets` count, unit/total price snapshot, booking `status` badge (`CONFIRMED` in green, `CANCELLED` in muted slate), and a "Cancel Booking" button (only visible for confirmed bookings, with a confirmation state).

3. **Admin Event Management View (Admin Only)**:
      - Clean management table of events with "+ Create Event" modal, "Edit" modal (`event_code`, `name`, `venue`, `category`, `date_time`, `ticket_price`, `seats_available`), "+ Add Seats" quick inline popover/modal (`seats` input), and "Delete" confirmation.

4. **Auth Modal or Clean `/login` & `/register` Pages**:
      - Minimalist username + password forms with clear validation error banners and quick toggle between Login and Register.

Use clean modular React components with mock state/handlers clearly separated so they can be wired to a REST API.
```

**Reflection:** AI tools accelerated design exploration and helped with refactoring and implementation boilerplate. v0 provided a starting point for the UI, while Gemini and Copilot supported code work in the editor. Generated output still needed manual review against the existing API, business rules, and application behavior. The backend tests, frontend typecheck, and production build were run to verify the local code; the hosted deployment integration still needs hands-on configuration and verification.

**Prompt-export deliverable still missing:** the repository currently has no root `prompts/` folder or raw AI chat export files. The v0 prompt reproduced above documents the design request, but it is not a substitute for complete, unmodified chat exports. Add the original exports (redacting only credentials, personal information, or local paths if necessary) before treating that assessment deliverable as complete.

## Repository Audit and Remaining Tasks

- At the time of the audit, `main` was clean and synchronized with `origin/main` (no local commits ahead or behind). The README created for this audit is a new local change and still needs review, commit, and push.
- Environment files and generated local files checked during the audit were not tracked. The root and frontend ignore files cover the checked `.env` files, virtual environment, `node_modules`, Next.js output, and TypeScript build info. Only the example environment templates are tracked.
- Fix and verify the hosted Render/Vercel API connection, including the deployed API base URL and backend CORS allowlist.
- Add the raw AI chat exports under a root `prompts/` folder.
- Add further screenshots of the bookings and admin views if those assessment sections require visual evidence.
- Confirm whether the booking snapshot requirement needs historical unit price and event details in addition to the stored total price.
- Decide whether filtered search should also exclude past events.
