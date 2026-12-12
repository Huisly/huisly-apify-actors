# Dutch Home Value Estimate: what is a home in the Netherlands worth?

**Get a model estimate of the sale price of a Dutch home from its postcode and house number: a price range with
a central value, a narrower likely range, how the asking price compares, and how well the model did on recent
sales.** One row per address, with a link to the home on Huisly.

> **A model estimate, not an appraisal (taxatie).** The range is computed by a statistical model from public data
> (WOZ values, published sales, asking prices of similar homes nearby). Nobody visited the home. Do not use it
> where a lender, a court or the tax office requires a taxatie by a registered appraiser. Every result says so in
> its `notice` field. The estimate is in beta.

Use it to pre-qualify leads, sense-check asking prices, screen a portfolio, or let your AI assistant answer
"roughly what is 3012 GR 382F worth?" with a range and its caveats.

## What data you get

| Field                                                            | What it is                                                                              |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `estimateEur`                                                    | The model's central estimate of the sale price, in euros                                |
| `estimateLowEur`, `estimateHighEur`                              | The range the model aims to cover most sales with                                       |
| `likelyLowEur`, `likelyHighEur`                                  | A narrower range, aimed at half of the tested sales                                     |
| `areaBasis`, `areaM2`, `otherScenarios`                          | The floor area assumed (BAG or advertised), and estimates on other bases                |
| `askingPriceEur`, `askingPriceVsEstimate`                        | The asking price of an open listing, and whether it is below, within or above the range |
| `method`, `asOf`                                                 | How and when it was estimated                                                           |
| `testedSales`, `shareOfTestedSalesInRange`, `targetShareInRange` | How well the model did on recent sales held out for testing                             |
| `groundLease`, `groundLeaseNote`                                 | The ground lease (erfpacht) assumption                                                  |
| `sources`, `notice`                                              | The data behind the estimate, and the not-an-appraisal notice                           |

## How to use it

1. Enter addresses, one per line (up to 100 per run). Best: **postcode + house number** with letter or
   addition: `3012 GR 382F`, `1015 CC 999-2`. A typed address such as `Dam 1, Amsterdam` works too.
2. Run, then download the results or read them through the API.

Ambiguous addresses come back with their `candidates`, free of charge. Homes the model does not value (for
example new-build units or homes outside its coverage) come back as `not_found`, also free.

### Input example

```json
{
	"addresses": ["3012 GR 382F"]
}
```

### Output example (illustrative, shortened)

```json
{
	"query": "1015 CC 999-2",
	"status": "found",
	"huislyUrl": "https://www.huisly.nl/property/amsterdam-keizersgracht-999-2-k8d3m2p9x4qz",
	"address": "Keizersgracht 999-2, 1015 CC Amsterdam",
	"estimateEur": 430000,
	"estimateLowEur": 390000,
	"estimateHighEur": 475000,
	"likelyLowEur": 400000,
	"likelyHighEur": 460000,
	"areaBasis": "registered_area",
	"areaM2": 92,
	"asOf": "2026-11-19",
	"method": "woz_and_comparables",
	"askingPriceEur": 425000,
	"askingPriceVsEstimate": "within",
	"testedSales": 105,
	"shareOfTestedSalesInRange": 0.76,
	"targetShareInRange": 0.8,
	"shareOfTestedSalesInLikelyRange": 0.51,
	"homesForSaleNearby": 2,
	"notice": "Model estimate, not an appraisal (taxatie): an indicative price range computed by a statistical model from public data (WOZ values, published sales, asking prices nearby), without a visit to the home. …"
}
```

## How much does it cost?

**$0.15 per estimate delivered.** Unknown or ambiguous addresses and homes without an estimate cost nothing. Set
the run's maximum cost to cap what you spend.

## Use it from AI assistants and agents (MCP)

This Actor is a ready-made tool for AI agents. Its input and output are fully described, so an assistant can call it
on its own and cite the result with its Huisly link.

- **Apify MCP server:** add `https://mcp.apify.com/?tools=huisly/dutch-home-value-estimate` to Claude, ChatGPT, Cursor or any MCP client.
- **Ask in plain words**, for example: _"Give me a price range for 3012 GR 382F in Rotterdam, and say how reliable it is."_
- **API:** run it and get the results in one call:

```bash
curl -X POST "https://api.apify.com/v2/acts/huisly~dutch-home-value-estimate/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" -H "Content-Type: application/json" \
  -d '{"addresses": ["3012 GR 382F"]}'
```

## FAQ

**Is this a taxatie (valuation report)?** No. It is a model estimate for orientation. A taxatierapport for a
mortgage needs a registered appraiser (taxateur) who visits the home.

**How is it calculated?** For most homes (`method: woz_and_comparables`), the home's WOZ value brought to today
with the CBS price index, combined with the asking prices of similar homes for sale nearby, and checked against
published sales. `testedSales` and `shareOfTestedSalesInRange` show how often recent sales fell inside the range.

**Where does the data come from?** Huisly gathers listings from across the Dutch housing market with search and AI, and matches homes to the official Dutch registers: the BAG (addresses and buildings), WOZ values and registered energy labels, where they hold the home. Neighbourhood figures come from public statistics such as CBS, each with its source and licence in the data.

## Other Huisly Actors for Dutch real estate data

| Actor                                                                               | What it does                                                                                 |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [Dutch Housing Listings Search](https://apify.com/huisly/dutch-housing-listings)    | Search homes for rent and for sale in any Dutch city, neighbourhood or postal code.          |
| [Dutch Property Lookup](https://apify.com/huisly/dutch-property-lookup)             | BAG ids, WOZ values, energy label and building facts for any Dutch address.                  |
| [Dutch Neighbourhood Figures](https://apify.com/huisly/dutch-neighbourhood-figures) | CBS statistics, liveability and crime for any Dutch municipality, district or neighbourhood. |

## Powered by Huisly

Powered by [Huisly](https://www.huisly.nl), the Dutch housing platform. This Actor runs on the
[Huisly Data API](https://www.huisly.nl/data) ([API documentation](https://docs.huisly.nl)). Need more volume,
webhooks or a direct contract? Use the Huisly Data API directly.

Questions or problems: open an issue on the Actor's **Issues** tab, or email support@huisly.nl.
Source code: [github.com/Huisly/huisly-apify-actors](https://github.com/Huisly/huisly-apify-actors) (MIT).
