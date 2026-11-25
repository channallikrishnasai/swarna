# `make demo` starts the database, API and both frontends, then seeds one DEMO transaction.
# On Windows without make, run: powershell -File scripts/demo.ps1   (stop with -Stop)

.PHONY: demo stop test

demo:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo.ps1

stop:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo.ps1 -Stop

test:
	cd backend && python -m pytest -q
	npm run test:ui
	npx playwright test
