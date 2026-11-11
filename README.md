# Sweep

One-click disk cleanup for Windows, by [Reverb Solution](https://www.reverbsolution.com).

| Folder | What it is |
| --- | --- |
| [`app/`](app) | The desktop app: Electron + React front end and the `cleanup.ps1` engine. See [app/README.md](app/README.md). |
| [`frontend/`](frontend) | The marketing site (Next.js), served at https://www.sweep.reverbsolution.com. See [frontend/README.md](frontend/README.md). |

## Download

Get the installer from the website: https://www.sweep.reverbsolution.com/download

## Working on it

```bash
cd app && npm install && npm start        # desktop app
```

```bash
cd frontend && npm install && npm run dev  # website on http://localhost:3000
```

Pushing a tag like `v1.0.6` builds the installer and the portable build on a
GitHub Windows runner and attaches both to a release
(`.github/workflows/release.yml`). The website deploys on Vercel with
`frontend/` as its root directory.

## License

Copyright © Reverb Solution. All rights reserved. Sweep is proprietary
software; this source is not licensed for redistribution.
