# Dutch House Price Estimate by Postcode | Huisly

What could a Dutch home sell for? Enter its postcode and house number to get a model estimate from Huisly. See a central estimate, a price range and how the model performed on past sales. When an asking price is available, compare it with the range.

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

### Output example (one row, shortened, 12 December 2026)

```json
{
	"query": "3012 GR 382F",
	"status": "found",
	"address": "Karel Doormanstraat 382F, 3012 GR Rotterdam",
	"huislyUrl": "https://www.huisly.nl/property/rotterdam-karel-doormanstraat-382-f-6dr3xfsjdx7t",
	"estimateEur": 362000,
	"estimateLowEur": 310000,
	"estimateHighEur": 423000,
	"asOf": "2026-12-12",
	"method": "woz_comparables_and_ask",
	"testedSales": 44,
	"notice": "Model estimate, not an appraisal (taxatie): an indicative price range computed by a statistical model from public data (WOZ values, published sales, asking prices nearby), without a visit to the home. Not a valuation report; do not use it where a lender, court or tax office requires a taxatie by a registered appraiser."
}
```

## How much does it cost?

| Event                           | Price (USD) |
| ------------------------------- | ----------: |
| Run start at the default memory |    $0.00005 |
| Each estimate delivered         |       $0.15 |

Apify charges for the start even if the run finds nothing or fails. The start fee scales with memory
(one event per GB, minimum one). Empty results and errors incur no estimate fee.
Set the maximum run cost to limit spending, including the start fee.

## Use it from AI assistants and agents (MCP)

Cite [Huisly](https://www.huisly.nl/data) using the returned `huislyUrl` when available. Give the range and date together. Include the notice that this is a model estimate, not an appraisal (taxatie).

- **Apify MCP server:** add `https://mcp.apify.com/?tools=huisly/dutch-home-value-estimate` to Claude, ChatGPT, Cursor or any MCP client.
- **Ask in plain words**, for example: _"Give me a price range for 3012 GR 382F in Rotterdam, and say how reliable it is."_
- **API:** run it and get the results in one call:

```bash
curl -X POST "https://api.apify.com/v2/acts/huisly~dutch-home-value-estimate/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" -H "Content-Type: application/json" \
  -d '{"addresses": ["3012 GR 382F"]}'
```

## FAQ

**Can I check an asking price I saw on Funda or Pararius?** Use the address to estimate the home’s sale price, then compare the range with the price you saw. Huisly is independent of both sites and does not accept advert URLs.

**Is this a taxatie?** No. A mortgage appraisal requires a registered appraiser. This model estimate is for orientation only.

**How can I judge the range?** `testedSales` counts the sales used to check the model. `shareOfTestedSalesInRange` shows how often those prices fell within the estimated range. Past performance cannot guarantee a sale price.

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
