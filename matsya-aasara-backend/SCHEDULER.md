# Elderly care check-in scheduler

The APScheduler 3.x process is separate from Flask. It scans every 60 seconds in `Asia/Kolkata`; Flask startup does not create or start a scheduler. Keep one scheduler process running for this SQLite deployment.

## Install and run on Windows

Open two PowerShell terminals from the backend directory:

```powershell
cd C:\Users\pavan\Downloads\matsya-aasara\matsya-aasara\matsya-aasara-backend
python -m pip install -r requirements.txt
```

Terminal 1, Flask API:

```powershell
python app.py
```

Terminal 2, scheduler:

```powershell
python scheduler.py
```

Use `Ctrl+C` in the scheduler terminal to stop it. Restart with `python scheduler.py`; the unique occurrence record prevents a completed or failed occurrence from dispatching twice.

## Schedule rules

- Daily preferences are due at the saved local time every day.
- Weekly preferences use the dependent registration weekday because the existing form and database do not store a weekday. The next run is at the saved time on that weekday. Existing records remain valid without a migration value for weekday.
- A check-in is considered due only for five minutes after its local scheduled time. After longer downtime, old missed occurrences are skipped; the scheduler does not create a backlog.
- Each occurrence has a unique database key. It is claimed as `processing` before provider dispatch. A provider error is recorded as `failed` and that occurrence is not retried, because a timeout may happen after a provider accepted a call. The next daily or weekly occurrence is the next attempt.
- A `pending` or `processing` claim older than five minutes is marked failed as an unknown outcome after a restart. It is never automatically dialed again.

## Local mock test

Keep `OMNIDIM_ENABLED=false` and `OMNIDIM_MOCK_MODE=true`. Register a dependent with consent and choose a schedule time a minute or two ahead. Start both processes. At the scheduled time, the scheduler saves one `mocked` CareCall row and sends no network request. Inspect **Healthcare → Check-ins & reports** for its status. Do not set `OMNIDIM_ENABLED=true` for this test.

## Live dispatch

Live dispatch stays disabled unless an operator explicitly changes `OMNIDIM_ENABLED` to `true` in the backend environment. That setting can place real calls. Configure the existing OmniDimension credentials, agent, public HTTPS post-call URL and webhook token in the backend environment before enabling it. The scheduler does not retry an ambiguous provider failure for the same occurrence.
