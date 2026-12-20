# The Barber Mirror delivery log

**Photo-only local pilot, 20 December 2026. Commercial review pending.** The repository started empty. The staff screen on the development instance includes synthetic test counters.

| Milestone | Implemented | Evidence and outstanding work |
| --- | --- | --- |
| 1. Shell and sessions | Responsive PWA, brand, keyboard, name, privacy, consent, 23 catalogue entries and eleven enabled pilot examples. Scoped session and device credentials. | TypeScript and production build passed. Tested widths 320, 390, 844, 1080, 1280, 1440 and 1920 CSS pixels in Chrome. Other catalogue records have no approved references. |
| 2. Camera | Live MediaDevices camera choice, speech and text guidance, stable countdown, MediaPipe face and rear silhouette handling, manual shutter, upload and retry, per-angle retakes and track release. | Synthetic camera, denied permission, manual shutter, four uploads and retake exercised. Light, focus, format, dimensions and byte limits checked server-side. Profiles, rear orientation, single-subject framing and image mirroring still need physical verification. The camera stops after four stills. No optional rotation step remains. |
| 3. Photos | OpenAI multi-image edits, four original photos, four cut references, edited front used for continuity, masks, protected pixel restoration, angle checks, partial results, explicit paid action and resume. | Simulated HTTP transport exercised with synthetic originals and locally modified outputs. No API key, live provider response, customer photo, performance benchmark or human quality score for this path. |
| 4. 3D | Paused at user request. Archived viewer, solver and assets remain in source. | Removed head job endpoint, camera rotation, viewer and exported GLBs. Four large photos with before/after and grid controls replace the viewer. |
| 5. Operations | Barber instructions, suitability override, favourites, flagging, confirmation, encrypted media, signed links, expiry, deletion, staff passphrase, device registration and revocation, session limits, retention, branding, catalogue and aggregate statistics. | Local lifecycle, ownership, revocation, confirmation and cleanup exercised. Plan labels and optional billing portal link only. Payment settlement, managed staff accounts, optional shared QR link and managed-device deployment are outside this build. |
| 6. Pilot | Playwright, API tests, CPU benchmark, OpenAPI, SQL, Dockerfile, Compose and deployment notes. | Configuration parses. Docker Desktop engine was stopped. No live Postgres, Redis/RQ, S3, hosted deployment, target hardware or human pilot validation. |

## Public homepage

Adapted the [VIZUHAIR presentation](https://vizuhair.fr/presentation-en.html) structure with original portraits, copy, woven motifs and interactive comparisons. The entry point at / features an interactive portrait, the catalogue with before-and-after sliders, a three-step walkthrough, consultation guidance, FAQ and privacy information. Browser actions replace native app links and subscription offers. No plan prices, store listings or payment integrations were added. The existing four-photo consultation lives at /mirror/. Direct kiosk entry is retained. Added an explicit WebP media type for Windows after the package check caught a missing system mapping. Three additional Playwright scenarios exercise responsive homepage layouts, comparison controls, menu navigation, device catalogue settings and style selection carried into the consultation and demo.

## Mobile layout and touch controls

Reworked the React homepage around the portrait comparison. A swipeable catalogue and a four-button angle selector replace the small phone grids. Shorter copy and fewer repeated actions put the portrait and main controls in the first viewport. A tiled grain texture and woven trim frame the photos. Motion's viewport observer pauses the particle field offscreen. Reduced motion keeps it still.

The public mirror groups the view controls and keeps the selection action clear of thumbnails and barber notes. The gallery checks swipe direction to avoid changing a style during vertical scrolling. Playwright covers touch input, menu keyboard dismissal, reduced motion, favourites, angle selection and control placement at eight viewport sizes from 320 × 568 through 1280 × 800, including 844 × 390 landscape. These are emulated Chrome checks. Physical devices still need verification. The API contract and data-handling boundaries are unchanged.

## Mobile comparison slider

An upward movement at the beginning of a drag could cancel the native slider gesture. The homepage and four-angle gallery now track the pointer across the photo, with a 44px hit area around the divider. The divider owns the gesture through release or cancellation. Vertical scrolling from the photo leaves the split unchanged. A single touch on the divider also suppresses the browser gesture that could consume the next tap after a fast drag. The native range remains available for keyboard and assistive controls. A Playwright regression checks visible handle movement in both directions before release, a diagonal start, and scrolling alongside the handle. No API changes.

## Typography

Reduced headline, body, navigation and button sizes across the homepage, consultation, camera, gallery, staff and review screens. The shared scale uses 14px body text, 13px labels and 12px captions at default browser settings. Editable fields retain a 16px minimum. Touch targets retain their existing dimensions. Added Playwright checks for heading sizes, field text and action height. No API changes.

## Vercel

Connected the public GitHub repository to the barber-mirror project with main as its production branch. The root-path demo build shares the gallery and sample catalogue with GitHub Pages. The separate public export excludes server data, staff controls, camera models and uploads.

## GitHub Pages

A separate static build supports the project path /barber-mirror/. The local Chrome test ran through Full Afro selection, four-angle comparison and the barber reference. It checked that the flow made no API calls, uploaded nothing and loaded the comparison images. The demo is labelled and requires no API key. A live customer installation still requires a separately deployed backend and the review steps below.

## African hairstyle collection

Added Cornrows, High Top Locs, Full Afro, Box Braids, Two-Strand Twists, Bantu Knots, Frohawk and Loc Bun. Each has four labelled synthetic reference views, two Blender GLBs, texture and length guidance and instructions for the stylist. The gallery includes a filterable thumbnail grid and session favourites. Tests cover all 32 local edits, the protected segmentation regions, 16 GLB headers and the gallery through confirmation. The CPU benchmark below covers only the original three styles.

Review found disconnected knots and braids could trigger person-count errors on synthetic sheets. The new fixed references use annotated boundaries. The customer scan checks are unchanged. Local results can compress volume when there is little headroom and show seams near the ears, temples and nape. Hair overlapping the face or clothing is intentionally limited. The eight new styles are available in the local pilot only until the separate COLLECTION_APPROVED gate is met.

## Photo release validation

- Production Next.js static export and TypeScript check passed. The staff screen reports configuration status. The optional Windows launcher prompts privately for a temporary API key. Mocked the prompt and server launch to check key handling. The standard launcher ran against the local database.
- **14 Python tests passed** with one HTTPX TestClient deprecation warning. The OpenAI test checks the queue through to signed results, masks, eight inputs on the front edit, nine on subsequent edits, mismatched provider, missing key, invalid key, quota error, explicit resume, cache reuse and wrong rear or reversed side shots before upload to OpenAI. A deliberately incorrect hair mask checks the protection around the eyes, nose and mouth. A simulated global colour shift leaves every pixel outside the edit mask identical to the decoded stored original. The test does not measure photorealism or prove identity preservation under mask errors.
- **9 consultation scenarios passed in Playwright**. They cover desktop and mobile layouts, simulated camera input, denied permission, uploads, explicit submission, simulated failure followed by successful four-view retry, staff and keyboard, swipe and grid inspection, before/after, the inactivity prompt, deletion, all eight new styles, favourites, confirmation and the no-key state. The mock provider isolates the suite from paid API access.
- Fixed reversed guidance by defining left and right as the customer’s turn direction. Fixed the missed tablet tap after a swipe, stale signed preview refresh and mobile generation button placement. A 90-second warning lets kiosk users stay during slow edits. The two-minute inactivity reset still applies.
- Historical [CPU measurements](tests/local-metrics.json) describe the optional local overlay only. No live OpenAI costs or timings have been measured.

## Release gates

1. Review the [asset register](assets/MANIFEST.md). Clear model, generated reference, export and commercial rights. Obtain barber approval for the three initial styles and add validated reference sets for the remaining cuts before activation.
2. Contract with the photo provider, confirm retention, transfers, training and deletion terms and obtain authorisation for a paid pilot. Configure OPENAI_API_KEY, model access, deployment secrets and private storage. OpenAI hosts image editing. The local camera and segmentation checks run on CPU. A separately selected FLUX service requires BFL_API_KEY. No local diffusion weights were installed.
3. Benchmark at least ten representative cuts on separately consenting participants with varied skin tones, hair textures, head shapes, lighting and capture quality. Evaluate all four views for identity, line-up, fade, scalp, ear preservation, mask leakage, projected seams and clipping. Record independent customer and barber ratings. Reject or disable failures.
4. Check Android phone, Android tablet, iPhone and a chosen large Android display in both orientations. Verify camera choice, consent, permission interruption, background recovery, unmirrored side labels, rear framing, photo grid, angle selection, comparison, no stale scan after reset, network loss and recovery, heat, memory, USB camera, kiosk startup, lockdown and watchdog. Measure sustained camera frame rates. Record p50/p95 time to first view, cache latency, failure rate and provider invoice per successful style.
5. Exercise the container stack, service outages, backups, expiry, deletion under concurrent jobs, cross-shop isolation and incident handling. Complete a security review, processor and privacy assessment, health monitoring and spend alerts before enabling production.



