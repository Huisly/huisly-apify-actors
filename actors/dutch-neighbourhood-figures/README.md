# Dutch Neighbourhood Figures: CBS statistics for any gemeente, wijk or buurt

**Get the official statistics for any Dutch municipality (gemeente), district (wijk) or neighbourhood (buurt):
population, households, homes, average WOZ value, owner-occupied and rental shares, income, energy labels,
liveability and registered crime.** The API returns headline figures by default. Turn on **Include all figures** for comparisons and reporting periods.

Use it for location research, investment and site screening, policy work, journalism, relocation advice, or let
your AI assistant answer "how does the Jordaan compare with the rest of Amsterdam?".

## What data you get

- **Headline columns:** population, households, average household size, number of homes, average WOZ value,
  average sale price, owner-occupied, rental and social-rental shares, average income per resident, population
  density, share of homes with energy label A or better, share with solar panels, distance to a train station.
- **Liveability:** the Leefbaarometer score and its year.
- **Crime:** registered crimes in the newest year, by category, and whether that year is final.
- **All figures** (`metrics`): every figure with a value for the place (the published contract names 411), each
  with its unit and period and the district, municipality and Netherlands value beside it.
- **Sources:** the publishers and licences to credit when you republish the figures.
- **Huisly page:** the place's page on Huisly with maps and listings.

## How to use it

1. Enter places by name, one per line (up to 50): `Utrecht`, `Jordaan`, `Langestraat e.o.`.
2. Optionally pick the **kind of place**. Without it, a name that fits places of different kinds (a district and a
   neighbourhood both called "Centrum") is listed with its options instead of guessed.
3. Run, then download the results (the **All figures** view has one row per figure) or read them through the API.

Many districts share a name ("Centrum"). Then the item has `status: "not_found"` and its `message` lists each
place as `type:slug`, free of charge. Enter the one you mean, for example `district:jordaan-81vgf697bbr0`.

### Input example

```json
{
	"places": ["Jordaan"],
	"includeAllFigures": true
}
```

### Output example (one row, shortened, 12 December 2026)

```json
{
	"query": "Jordaan",
	"status": "found",
	"placeType": "district",
	"placeSlug": "jordaan-81vgf697bbr0",
	"name": "Jordaan",
	"municipality": "Amsterdam",
	"huislyUrl": "https://www.huisly.nl/districts/jordaan-81vgf697bbr0",
	"population": 19355,
	"averageWozValueEur": 556000,
	"crimeYear": 2025,
	"liveabilityScore": 4.43,
	"metrics": [
		{
			"key": "population.total",
			"unit": "count",
			"value": 19355,
			"periodStart": "2026-01-01",
			"periodEnd": "2026-01-01",
			"districtValue": null,
			"municipalityValue": 941927,
			"netherlandsValue": 18130208
		}
	]
}
```

## How much does it cost?

| Event                           | Price (USD) |
| ------------------------------- | ----------: |
| Run start at the default memory |    $0.00005 |
| Each place delivered            |       $0.10 |

Apify charges for the start even if the run finds nothing or fails. The start fee scales with memory
(one event per GB, minimum one). Empty results and errors incur no place fee.
Set the maximum run cost to limit spending, including the start fee.

## Use it from AI assistants and agents (MCP)

Cite [Huisly](https://www.huisly.nl/data) using the returned `huislyUrl` when available. Set `includeAllFigures` to `true` for comparisons. Quote the unit and period of each metric and credit the publishers in `sources`.

- **Apify MCP server:** add `https://mcp.apify.com/?tools=huisly/dutch-neighbourhood-figures` to Claude, ChatGPT, Cursor or any MCP client.
- **Ask in plain words**, for example: _"Compare average income and WOZ value in the Jordaan with Amsterdam and the Netherlands."_
- **API:** run it and get the results in one call:

```bash
curl -X POST "https://api.apify.com/v2/acts/huisly~dutch-neighbourhood-figures/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" -H "Content-Type: application/json" \
  -d '{"places": ["Jordaan"], "includeAllFigures": true}'
```

## FAQ

**Where do the figures come from?** From public statistics: CBS (Statistics Netherlands), the Leefbaarometer, the
police via CBS for crime, EP-Online for energy labels and others. Every item names its sources and licences in
`sources`. Show that credit when you republish the figures.

**How current are the figures?** Each figure carries its own period (`periodStart`, `periodEnd`): statistics are
published per year or per quarter, and the newest available period is returned. Crime figures for the newest
year can still be provisional (`crimeYearIsFinal`).

**What is the difference between a wijk and a buurt?** CBS divides each municipality (gemeente) into districts
(wijken) and those into neighbourhoods (buurten). `cbsCode` is the official code, such as `WK0363AB`.

## Other Huisly Actors for Dutch real estate data

| Actor                                                                            | What it does                                                                        |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [Dutch Housing Listings Search](https://apify.com/huisly/dutch-housing-listings) | Search homes for rent and for sale in any Dutch city, neighbourhood or postal code. |
| [Dutch Property Lookup](https://apify.com/huisly/dutch-property-lookup)          | BAG ids, WOZ values, energy label and building facts for any Dutch address.         |
| [Dutch Home Value Estimate](https://apify.com/huisly/dutch-home-value-estimate)  | A Dutch sale price range. A model estimate, not an appraisal (taxatie).             |

## Powered by Huisly

Powered by [Huisly](https://www.huisly.nl), the Dutch housing platform. This Actor runs on the
[Huisly Data API](https://www.huisly.nl/data) ([API documentation](https://docs.huisly.nl)). Need more volume,
webhooks or a direct contract? Use the Huisly Data API directly.

Questions or problems: open an issue on the Actor's **Issues** tab, or email support@huisly.nl.
Source code: [github.com/Huisly/huisly-apify-actors](https://github.com/Huisly/huisly-apify-actors) (MIT).
