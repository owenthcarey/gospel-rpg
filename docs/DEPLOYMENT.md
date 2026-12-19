# Build and release

```sh
npm ci
npm run check
npm run format:check
npx playwright install chromium
npm run test:e2e
npm run preview
```

Serve `dist/` over HTTP(S). A relative Vite base supports GitHub project subpaths and domain roots, including GLB URLs. No routing rewrites are required. Opening the HTML as a local file is unsupported.

## GitHub Pages

1. Select **Settings → Pages → Source → GitHub Actions** once when setting up the repository.
2. In **Settings → Rules → Rulesets**, configure an active branch ruleset targeting `main`. Enable **Require a pull request before merging** and **Require status checks to pass**, add the `verify` check from GitHub Actions (the Quality workflow), and require branches to be up to date before merging. The workflow defines the check; this repository setting makes it a merge requirement. Merging workflow changes does not configure the ruleset automatically.
3. Push or merge a pull request to `main`. **Publish to GitHub Pages** starts automatically.
4. The reusable Quality workflow runs formatting, types, lint, unit tests and build in `build`, then Chromium integration checks in duration-balanced `browser` groups and a separate continuous four-chapter journey against that same build artifact. The build discovers every current desktop/phone test and produces explicit test lists plus the matching job matrix: at least 32 groups for the current suite, targeting five minutes of estimated runtime per group. New cases receive conservative estimates and extra groups are added as needed. Both browser groups and the continuous journey have a 20-minute suite deadline inside a 25-minute job. The `browser-plan` artifact records every assignment. The `verify` check gates all of those jobs and the Firefox/WebKit compatibility checks. CI retries browser failures once for diagnostics, but `failOnFlakyTests` rejects a run even when a retry passes. Any failed or flaky browser result prevents publishing.
5. The publish job deploys the tested build to the `github-pages` environment at <https://owenthcarey.github.io/gospel-rpg/> and reports its URL.

Pull requests run Quality without deploying. On `main`, the Pages workflow calls Quality once and publishes its build artifact only after all checks pass. Deployments are serialized so an active release can finish. You can also run **Publish to GitHub Pages** manually from Actions on `main`; runs on other branches are skipped. Local builds do not publish anything.

If a required check exhausts its suite deadline, inspect the browser logs and the `browser-plan` artifact before changing timeouts. A failed quality gate skips publishing even if the build succeeded. **Re-run failed jobs** can recover a transient runner slowdown while preserving successful checks and the tested build; recurring overruns need scheduling or test fixes, not a bypass of `verify`.

The workflow uses GitHub's built-in token; no deployment secret is required. Environment reviewers, if configured, must approve each deployment. See [GitHub's custom Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

## Release checks

Play on current Chrome/Edge, Safari, and Firefox on real hardware, including a touch device. Export a save, refresh and continue, import into a clean profile, and load an older fixture. Automated coverage currently targets desktop Chromium and a mobile Chromium viewport, not every device/GPU.

A link to the game shows a picture when it is shared (`public/share-card.jpg`, 1200×630). Previews fetch it from outside the page, so the build names it by a whole address taken from `SITE_URL`; the CI build sets that to the repository's GitHub Pages address, or to the `SITE_URL` repository variable when one is set (do so for a custom domain). A build without it names no picture. Retake the picture with `tools/site/capture-share-card.ts` when the village or the crest changes.

Check the deployed subpath for missing assets. The page links `manifest.webmanifest` so a phone can add the game to its home screen as its own window; its paths are relative like the build's, and a home-screen copy keeps its own saves on some phones, so export before switching. Saves are origin-specific: localhost, previews, and GitHub Pages do not share progress. Export before changing origins or clearing browser data. The build also writes `404.html` (`tools/site/lost-page.ts`), which GitHub Pages and most static hosts show for an address that is not there. It carries its own styles, pixel face and crest, since it is shown at any depth, and its link finds the game by walking up to the nearest `manifest.webmanifest`; a host that needs another file name for its not-found page can copy it.

The separately cached Babylon bundle transfers roughly 0.7 MB compressed; the complete 79-model GLB kit is roughly 5.23 MB (4.99 MiB). Source maps enlarge the disk artifact but are not normally downloaded during play. No CDN is required at runtime. The build writes `sw.js` beside the page (`tools/site/offline.ts`): a service worker that keeps the game on the device, so a visited game opens and plays without the host. It asks the network first for the page and for every file whose name does not change with its content, so a new deployment is seen on the next visit with a connection; serve `sw.js` from the same folder as `index.html` and without long caching (GitHub Pages' ten minutes is fine). To retire it, deploy an `sw.js` that deletes its cache and unregisters itself rather than removing the file. Low quality reduces shadows and resolution. Profile representative GPUs before expanding regions.

For this milestone, verify all v1–v7 fixtures. Restore a saved lake, roof or Nain checkpoint, leave and resume, finish with a summary, then load an earlier manual slot. Failed model downloads must keep the previous region usable. A completed old prelude should offer Simon's continuation without repeating the net-and-bread errands. See [the verification record](VERIFICATION.md) for automated results and remaining device checks.
