# Live itinerary release gate

Railway runs `node scripts/release-itinerary-gate.mjs` as the production SproutRoute service's pre-deploy command. A nonzero exit blocks the new image before it receives traffic. The command boots the built candidate on loopback in the pre-deploy container and opens it in Chromium. It uses the configured live AI, geocoding, weather and itinerary services. The browser talks only to that candidate origin.

The three cases use the original Seattle–Vancouver, Paris–Brussels–Amsterdam and Kyoto prompts. Each first run must parse once, stream once, show the required review if applicable, and produce the intended day-by-day calendar and geography with timed activities. Cross-border trips must preserve both rail mode and segment endpoints, with sightseeing after the estimated transfer. Repeating the exact text in the same tab must restore the same trip ID, route and schedule without another planning request.

The gate checks the opening intervals supplied with any scheduled visit, plus independent regular-hours checks for Atomium, Rijksmuseum, the Belgian Comic Strip Center, the National Maritime Museum, Marché des Enfants Rouges and Kinkaku-ji. It also rejects the reproduced excursions outside Kyoto. Venues without hours remain outside the hours assertion unless covered by the independent list. Future holiday schedules and actual rail departures require date-specific source data.

The gate uses a fresh in-memory usage store, with quotas still enforced, and reads attraction data without persisting generated attractions or filling cities. This avoids using the public guest capacity or requiring a production Turnstile browser action in CI. A provider failure, exhausted test quota or missing Chromium fails the deployment.

To reproduce the payable gate locally, build the frontend and use a Railway environment with real planner credentials. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to your local browser if needed. The production container installs Chromium through `railpack.json`. Railway logs one JSON result per completed case and exits at the first failed assertion.

Dates are intentional release fixtures. Refresh the original dated prompts and expected calendar assertions together before the first trip date passes. Retain the city sequence, dates per city and eligibility for repeat reuse.
