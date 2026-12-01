# Personal Wealth Manager

Personal Wealth Manager runs on your computer. Its web interface and API share a local server, and your records stay in SQLite.

## Start with an empty database

Use Node.js 22.13 or later. From the project directory, run:

```sh
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). The first launch creates an empty database at `data/personal-wealth-manager.db`. Later launches reopen that file. The server binds to the local loopback address. Set `PWM_PORT` or `PWM_DATABASE` before launch to choose a different port or database file.

Open **Positions** to add an institution, an account, and a position. Enter valuations in **Monthly Review**. Use negative values for liabilities. **Save All Snapshots** saves edited valuations, and **Close Month** records a portfolio total once all active positions have valuations and any required exchange rates exist.

Add monthly CAD rates in **Exchange Rates**. CSV imports use the column order `fromCurrency,rate,effectiveMonth`, with one rate per line. The app uses the most recent rate on or before the selected month. It continues to show original-currency amounts if an exchange rate is missing.

Use **Backup & Audit** to export your data as JSON or restore a backup. A successful restore replaces the records in the active database. Keep exported backups outside the repository.

## Test data and development

- Fixture: `tests/fixtures/demo-portfolio.json` contains fictional institutions and generated valuations.
- Demo: after building, run `npm run demo` and open [http://127.0.0.1:4174/](http://127.0.0.1:4174/). It initializes a separate database at `data/demo/personal-wealth-manager.db`.
- Development: `npm run dev` starts Vite with the SQLite API on [http://127.0.0.1:5173/](http://127.0.0.1:5173/).
- Tests: `npm test` verifies the API, persistence, and backup and restore with disposable databases.
