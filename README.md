# The Barber Mirror

This photo-only edition uses four still photographs for a haircut consultation. The default editor is OpenAI. Camera capture, style browsing and the synthetic demo work without an API key. Personalised AI edits require a funded API project with image model access. See [progress and validation](BUILD_STATUS.md).

## Vercel deployment

The Vercel project tracks the main branch of Damon330/barber-mirror. The repository-level vercel.json installs the locked client dependencies, runs the build with NEXT_PUBLIC_PAGES=vercel and publishes apps/kiosk/vercel-site at the domain root. Only the static demonstration is served. The four sample views, style browser and barber reference work without a server. Camera capture and personalised editing are available in the separate FastAPI installation below. Keep the OpenAI key on that server.

To test a deployment, set PAGES_URL to its HTTPS homepage URL and run `npm test -- pages.spec.ts` from apps/kiosk. This checks mobile controls, motion preferences, favourites, style selection, four angles, before/after, the barber reference and exit. It also detects unexpected API traffic.

## Touch and keyboard controls

Drag the round handle or the divider line to compare the photos. You can also tap either side or use the arrow keys. To scroll the page, swipe vertically on the photo away from the divider. On phones, **Hairstyles** shows one large angle at a time. Pick Front, Left, Right or Back to switch. In the demo, swipe horizontally over a single portrait to change styles. Use **All four** to check the angles together, then tap one to enlarge it. On short screens the grid and heart buttons sit beside **Choose this cut**. The heart saves a favourite until you exit. Reduced motion disables the animated particles and sliding transitions.

## GitHub Pages demo

The public site under `/barber-mirror/` uses pre-generated samples. Visitors can compare eleven styles from four angles, save favourites in memory and open a barber reference. This build omits uploads, staff access, the customer camera and paid generation. The full application runs separately with FastAPI.

Pages serves the committed `docs` directory from `main`. To rebuild, run `npm ci` in `apps/kiosk`, then set `NEXT_PUBLIC_PAGES=1` for `npm run build`. Serve `apps/kiosk/pages-site` as the web root and set `PAGES_URL` to the full local URL ending in `/barber-mirror/` to run `npm test -- pages.spec.ts`. Replace the generated contents of `docs` with the tested `pages-site/barber-mirror` output, including `.nojekyll`. Unset both variables for the normal API build.

## Run on this Windows machine

Open PowerShell in the repository and run the following if the server is stopped.

```powershell
.\start.ps1
```

Visit [the homepage](http://127.0.0.1:8000/). Drag the divider across a portrait to compare examples, use the arrows to change styles or pick a cut in **Hairstyles** to compare all four angles. Choose **Try this style** to carry the selection into a consultation. **Try demo** opens a camera-free sample session after confirmation. The homepage and demo use pre-generated examples. Browsing sends no personal images and starts no generation.

**Try a hairstyle** takes the selected example to [the consultation screen](http://127.0.0.1:8000/mirror/). Staff can bookmark this address. Kiosk mode skips the public homepage. On non-kiosk devices, tap the brand on the welcome screen to return home. The homepage uses the active shop catalogue, so an enabled style can be preselected through a link such as `/mirror/?style=full-afro`. A link can open the demo confirmation or staff login. Camera and paid actions always require further interaction.

## Enable personalised photo editing

To try the editor while the demo server is already running on port 8000, open PowerShell in the project directory and run the following command. It prompts privately for an [OpenAI API key](https://platform.openai.com/api-keys).

~~~powershell
.\start.ps1 -OpenAI -Port 8001
~~~

Visit [the personalised mirror](http://127.0.0.1:8001). The key is held only for this server process. Stop it with Ctrl+C. Never paste a key into chat or enter it in the customer browser. Use the local launcher on a trusted computer. The two ports share the local database and request budget. [ChatGPT and API billing are separate](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform).

For persistent configuration, set IMAGE_PROVIDER=openai and OPENAI_API_KEY in a server secret manager or a private .env in the project root. See [.env.example](.env.example). Restart both API and worker. The staff panel shows key presence. Successful model access must be checked with a first authorised test.

## Take photos and compare

Enter a first name, read the notice, consent and choose **Take photos**. Allow camera access on localhost or trusted HTTPS. Use diffuse light, one subject and a helper or swivel chair. Face the camera, turn to your left, turn to your right and then face away. Leave space around the crown and sides. Check the saved, unmirrored images. If the guide misses a profile, use the manual shutter, upload a still or retake that angle.

Tap **Browse haircuts**, select a style and tap **Generate four views**. Browsing never submits a paid request. The mirror sends the four photos and style references to the selected provider only when you request generation. Tap a thumbnail as it becomes available, use **Show before** to compare or choose **All four** for a grid. Tap a tile to enlarge it. **Choose this cut** opens the barber sheet once all four views are ready. End the session to request deletion.

In the gallery, **Browse all** opens the full catalogue. Choose Braids for Cornrows and Box Braids, Locs for High Top Locs and Loc Bun, Afros for Full Afro and Frohawk, or Twists & knots for Two-Strand Twists and Bantu Knots. The three original styles are under Cuts. Tap the heart to save styles to Favourites during a session. The selected angle carries over between styles. Leave space above the crown and at the sides for a full Afro or bun. Lengths are rough guides for a consultation. Ask the stylist about shrinkage, added hair and the maturity of locs.

Open the sliders icon for staff settings. The local-only passphrase is `mirror-local`. Set a unique `STAFF_SECRET` before exposing any installation. Register a device in its own browser. Device enrollment stays in that browser's local storage. Revocation ends the corresponding sessions. Kiosk mode uses an on-screen keyboard, larger targets, optional fullscreen and a two-minute inactivity reset. Staff sign-in controls the in-app kiosk switch. Browser fullscreen alone cannot prevent the Android Home button or OS shortcuts.

## Fresh development setup

Tested with Python 3.11 and Node 26 on Windows. Install Chrome for the Playwright configuration. Use a private writable directory on an encrypted disk. The demo and local tests need no paid API.

```powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python -m services.api.data
Set-Location apps/kiosk
npm ci
npm run build
Set-Location ../..
.venv/Scripts/python -m uvicorn services.api.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

For hot reload run the API with `--reload --reload-dir services`, then `npm run dev` inside apps/kiosk. Visit port 3000. Rebuild the static export after client changes. Local data and the auto-generated Fernet key live under the ignored .private directory. Preserve the key for the lifetime of the data.

## Code and provider boundaries

- **apps/kiosk** contains Next.js, TypeScript, Tailwind, Motion, a camera and MediaPipe guide, a four-view photo gallery and a static catalogue-only service worker. The build prepares local WASM and sample thumbnails. The default install is a browser PWA.
- **services/api** contains FastAPI, SQLAlchemy, consent, devices, staff, private file or S3 storage, short signed media access, session deletion and cleanup. The default local database is SQLite. [OpenAPI](packages/contracts/openapi.json) and [PostgreSQL DDL](infra/001_initial.sql) are generated with `python -m scripts.export`. Apply the SQL once to an empty database, then run `python -m services.api.data` to seed. The API can also create missing tables automatically.
- **services/worker** runs a thread pool during local development and Redis Queue when REDIS_URL is set. Jobs transmit only an opaque job ID. The cache key includes session, capture revision, style, asset version, provider, model settings version and demo state. Increment MODEL_VERSION when tuning settings. One paid attempt per missing angle is made per explicit submission. Successful angles survive retries. Retakes invalidate all derived content.
- **OpenAI** uses [Images edits](https://developers.openai.com/api/reference/resources/images/methods/edit) with [GPT Image 2.6 Sunburst](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst) at high quality by default. Each request includes the original target photo first, the three remaining customer photos, a transparent edit mask and four hairstyle references. The finished front photo guides the other views. The worker rejects missing hair, unusable framing, detected extra faces, obvious landmark movement and unchanged output. It restores original pixels outside the editable area. Segmentation, hair volume and cross-view consistency can still be wrong. Compare with the originals.
- **Cost and privacy**. Each complete style normally takes four paid edits. The default DAILY_OPENAI_REQUESTS limit is 40 reserved attempts per shop per UTC day. It counts failed submissions and is independent of dollar spend. In-flight edits may still be billed on cancellation. Retries can cost extra. The worker requests store=false and omits the name. Verify processor retention terms separately. No local GPU or downloaded generative weights are needed. The app never substitutes demo photos for a customer result.
- **Other providers**. IMAGE_PROVIDER=local opts into the older experimental CPU overlay for development. IMAGE_PROVIDER=flux requires a BFL_API_KEY and uses [BFL multi-image editing](https://docs.bfl.ai/flux_2/flux2_image_editing). These options require explicit configuration.
- **3D is paused**. The viewer, mesh assets and solver remain in source for later development. The current interface, camera, job routes and static export are photo-only.
- The [asset register](assets/MANIFEST.md) covers reference origins and review requirements. Rebuild metadata with `python scripts/catalogue.py`. Each new photo style needs four reviewed reference views, a thumbnail, barber instructions and an incremented asset version.

## Tests

Use the virtual environment and run from the repository root. Run Playwright against a local throwaway installation with default settings. It uses synthetic fixtures, records aggregate activity and writes ignored screenshots. Never target a paid installation with the automated browser suite.

```powershell
.venv/Scripts/python -m pytest -q
.venv/Scripts/python -m scripts.benchmark
docker compose config --quiet
Set-Location apps/kiosk
npm run check
npm test
```

After building the web export, run `.venv/Scripts/python -m scripts.package_photos` to create release/Barber-Mirror.zip. Packaging verifies the archive and runs a four-view Full Afro demo in a temporary extraction.

## Deployment

Copy .env.example to .env for overrides. For a local Linux container stack use `docker compose up --build`. It includes Postgres, Redis, API with static web and a separate RQ worker. The Compose credentials are local development defaults. Local standalone operation does not use Docker.

For a hosted installation use one shop per isolated deployment with separate database, Redis, keys, private storage and staff secret. Use a managed PostgreSQL URL with the `postgresql+psycopg` driver. Launch API and worker from the image with matching configuration. The worker command is `python -m services.worker.worker`. Both must share DATA_KEY and a private volume or S3_BUCKET with restricted AWS roles. Generate a key once using `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` and put it in a secret manager. Never commit .env or put secret keys in NEXT_PUBLIC variables.

Set ENVIRONMENT=production only after validation. Production requires PostgreSQL, Redis, a staff secret of at least 16 characters, DATA_KEY, a configured OpenAI or FLUX provider, and ASSETS_APPROVED=yes. The additional eight styles stay hidden in production until COLLECTION_APPROVED=yes is set after asset, model-rights and barber review. It rejects demo sessions and requires device registration. These checks do not replace testing or legal review. Protect the API with TLS, restrictive ingress, upload limits, a managed identity layer for staff and trusted device provisioning. Disable access logs and redact URLs, request bodies and headers at gateways and monitoring providers.

For a separate static host such as Vercel, build the repository with `npm ci --prefix apps/kiosk && npm run build --prefix apps/kiosk` and publish apps/kiosk/out. Set NEXT_PUBLIC_API_URL during the web build and WEB_ORIGIN on the API to the exact web origin, both without trailing slashes. The same-origin installation is simplest. Configure HTTPS and allow camera use on that origin. Install from the browser. For managed Android hardware use the device owner's kiosk browser, boot launch, watchdog and lock-task controls. Verify recovery and USB camera support on the chosen model.

Probe /v1/health and /v1/ready. Configure external alerts for downtime, Redis backlog, job failures, declining daily request balance, cleanup failures and actual provider spend. Reconcile vendor invoice totals with successful styles to obtain cost per style. Plan selection in staff settings stores a label. BILLING_PORTAL_URL can point to a separately authenticated hosted portal. The app itself does not charge cards, issue subscriptions or reconcile invoices.

## Privacy and release review

Customer names and media are encrypted by the app. Browser session credentials stay in memory. Signed media links are bearer capabilities valid for five minutes, subject to earlier revocation. Expiry defaults to 24 hours and can be shortened to one hour. The API checks for expired or interrupted deletions every minute. Ending a session clears the screen and requests immediate deletion. An offline device cannot guarantee immediate server cleanup. The app does not retain a saved barber reference. Anonymous counters remain after deletion. The dashboard queries a rolling 30-day period.

Before a pilot, document the controller, lawful basis, notice, processor and subprocessor obligations, deletion and rights handling, breach process, backup expiry and any transfers. Assess the need for a DPIA with a qualified local reviewer. Review the [Nigeria Data Protection Act 2023](https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf), including Part VIII for cross-border processing. Establish provider retention and no-training terms before sending imagery. Configure storage lifecycle rules for orphaned objects, noncurrent versions and backups. A database delete cannot revoke copies already downloaded or control vendor retention. Keep an alternative in-person consultation available without photos.

