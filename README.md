# Huisly Apify Actors: Dutch real estate data

Four [Apify](https://apify.com) Actors for Dutch real estate data, powered by the
[Huisly Data API](https://www.huisly.nl/data). Run them in Apify Console, call them through the Apify API, or let an
AI assistant use them as tools through the [Apify MCP server](https://mcp.apify.com).

| Actor                                                                                                                              | Input                                                  | Output                                                  | Price              |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------- | ------------------ |
| [Dutch Housing Listings Search](https://apify.com/huisly/dutch-housing-listings) ([source](actors/dutch-housing-listings))         | Places in the Netherlands, rent or sale, filters       | One item per open listing, newest first                 | $0.001 per listing |
| [Dutch Property Lookup](https://apify.com/huisly/dutch-property-lookup) ([source](actors/dutch-property-lookup))                   | Postcode + house number                                | BAG ids, WOZ values, energy label, building facts       | $0.10 per property |
| [Dutch Neighbourhood Figures](https://apify.com/huisly/dutch-neighbourhood-figures) ([source](actors/dutch-neighbourhood-figures)) | Municipality, district (wijk) or neighbourhood (buurt) | CBS statistics, liveability and crime, with comparisons | $0.10 per place    |
| [Dutch Home Value Estimate](https://apify.com/huisly/dutch-home-value-estimate) ([source](actors/dutch-home-value-estimate))       | Postcode + house number                                | A model estimate, not an appraisal (taxatie)            | $0.15 per estimate |

Apify charges $0.00005 per start event (one per GB, minimum one), even on empty or failed runs.
Unresolved inputs, empty searches and errors incur no result fee. Every Actor
stops before work that the run's maximum cost would not cover.

Huisly gathers listings from across the Dutch housing market with search and AI, and matches homes to the
official Dutch registers (the BAG, WOZ values and registered energy labels) where they hold the home. Neighbourhood figures come from public
statistics such as CBS, each with its source and licence.

Dutch Housing Listings supports optional auction, short stay and listing age filters. See the [listing inputs and output](actors/dutch-housing-listings/README.md).

## How it works

Each Actor is a small TypeScript program that calls the Huisly Data API (`https://api.huisly.nl/data/v1`, see the
[API documentation](https://docs.huisly.nl)) with Huisly's own key, kept as an Apify secret. Users of the Actors
need no Huisly account.

```
actors/<name>/
  .actor/actor.json          Actor definition (Docker context: the repository root)
  .actor/input_schema.json   Input, with titles, descriptions, prefills and examples
  .actor/dataset_schema.json Output fields and Console views
  .actor/output_schema.json  Where the output is
  src/                       The Actor
  test/                      Tests with fixtures, no network
  README.md                  The Apify Store page
shared/                      API client, retries, address and place resolution, inputs, errors
test/                        Shared tests, schema checks and API fixtures
```

- Node 22.18+ runs the TypeScript sources directly (type stripping); the images use `apify/actor-node:24`.
- The client retries a 429 (as `Retry-After` asks), a 5xx, a timeout or a dropped connection, with backoff.
- The API key goes only to `https://api.huisly.nl` (redirects are never followed) and never into a log line, an
  error, a status message or a dataset item; any copy of it in an answer is redacted.
- Charges carry stable idempotency keys and progress is kept across a migration, so a resumed run never charges the
  same result twice. Duplicate inputs and repeated listings are not charged.
- Items are built field by field: facts and links, no listing descriptions or photos, no names or contact details
  of agents or landlords.

Listings default to five rentals. Set `listingType` explicitly to choose sales. Neighbourhood queries default
to headline data. Set `includeAllFigures: true` for comparisons. The Store examples show sales and full figures.

Each loop stages one page or input, advances its cursor, then calls `commit()`. A single checkpoint stores
the new cursor and pending rows. On resume the Actor compares dataset size and charged counts before replaying
missing writes with the same charge key. Keep the default dataset exclusive to the Actor during a run.
If storage fails the result fee is skipped. A failure after delivery can leave rows unpaid until resurrection.

## Develop

```bash
npm ci
npm run check            # lint (Biome), typecheck (tsc), tests (node --test)
```

Run an Actor locally against the live API with your own key from the [Huisly console](https://www.huisly.nl/business):

```bash
mkdir -p storage/key_value_stores/default
echo '{"addresses":["3012 GR 382F"]}' > storage/key_value_stores/default/INPUT.json
HUISLY_API_KEY=... node actors/dutch-property-lookup/src/main.ts
```

Deploy (maintainers): from a fresh clone of a reviewed commit on `main` (the monorepo push uploads every file Git
tracks or does not ignore), with apify-cli 1.14 or later and the `huislyApiKey` secret set
(`apify secrets add huislyApiKey ...`), run `apify push` in each Actor's folder. Each Actor is priced per event:
`listing` $0.001, `property` $0.10, `area` $0.10, `estimate` $0.15, plus Apify's $0.00005 `apify-actor-start` event and no
price on `apify-default-dataset-item`. On Apify, an Actor refuses to start paid work when its pricing differs from
that.

## Licence and support

MIT. Questions: support@huisly.nl. Security reports: see [SECURITY.md](SECURITY.md).

Powered by [Huisly](https://www.huisly.nl).
