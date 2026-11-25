# SWARNA

Transparent old-gold exchange prototype. Status and the honest list of what is simulated: [docs/STATUS.md](docs/STATUS.md).

## Run the demo (Windows PowerShell)

```powershell
powershell -ExecutionPolicy Bypass -File scripts/demo.ps1
```

Starts the API (port 8000), the Customer Passport (5173) and the Partner Console (5174), then seeds one DEMO transaction. Stop with `-Stop`. Start Docker Desktop first to use PostgreSQL.

## Tests

```powershell
cd backend; python -m pytest -q; cd ..
npm run test:ui
npx playwright test
```

## Layout

- `backend/` FastAPI, SQLAlchemy, event log, valuation engine
- `frontend/customer/` Passport (mobile-first), 3D layer behind `?3d=1`
- `frontend/partner/` Partner Console
- `frontend/shared/` API client and live-state helpers
- `i18n/kn.json` Kannada templates
- `e2e/` Playwright P0 flow
