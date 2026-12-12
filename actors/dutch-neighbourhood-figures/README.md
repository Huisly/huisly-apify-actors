# Dutch Neighbourhood Figures: CBS statistics for any gemeente, wijk or buurt

**Get the official statistics for any Dutch municipality (gemeente), district (wijk) or neighbourhood (buurt):
population, households, homes, average WOZ value, owner-occupied and rental shares, income, energy labels,
liveability and registered crime.** Each figure comes with the same figure for the municipality and for the
Netherlands, so you can compare at a glance.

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
	"places": ["Jordaan", "municipality:utrecht-y6dakrnypxa1"],
	"includeAllFigures": true
}
```

### Output example (shortened)

```json
{
	"query": "Jordaan",
	"status": "found",
	"placeType": "district",
	"placeSlug": "jordaan-81vgf697bbr0",
	"name": "Jordaan",
	"cbsCode": "WK0363AB",
	"municipality": "Amsterdam",
	"huislyUrl": "https://www.huisly.nl/districts/jordaan-81vgf697bbr0",
	"population": 19355,
	"households": 13260,
	"homes": 13425,
	"averageWozValueEur": 556000,
	"ownerOccupiedSharePct": 28,
	"rentalSharePct": 72,
	"socialRentalSharePct": 36,
	"averageIncomePerResidentEur": 45800,
	"liveabilityScore": 4.43,
	"liveabilityYear": 2024,
	"crimeYear": 2025,
	"metrics": [
		{
			"key": "area.address_density",
			"unit": "per-square-kilometer",
			"value": 11574,
			"periodStart": "2026-01-01",
			"periodEnd": "2026-01-01",
			"districtValue": null,
			"municipalityValue": 6138,
			"netherlandsValue": 2093
		}
	],
	"sources": "Centraal Bureau voor de Statistiek (CBS), CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/); …"
}
```

## How much does it cost?

**$0.10 per place.** Names that match no single place cost nothing. Set the run's maximum cost to cap what you
spend.

## Use it from AI assistants and agents (MCP)

This Actor is a ready-made tool for AI agents. Its input and output are fully described, so an assistant can call it
on its own and cite the result with its Huisly link.

- **Apify MCP server:** add `https://mcp.apify.com/?tools=huisly/dutch-neighbourhood-figures` to Claude, ChatGPT, Cursor or any MCP client.
- **Ask in plain words**, for example: _"Compare average income and WOZ value in the Jordaan with Amsterdam and the Netherlands."_
- **API:** run it and get the results in one call:

```bash
curl -X POST "https://api.apify.com/v2/acts/huisly~dutch-neighbourhood-figures/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" -H "Content-Type: application/json" \
  -d '{"places": ["Jordaan"]}'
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
| [Dutch Home Value Estimate](https://apify.com/huisly/dutch-home-value-estimate)  | A model estimate of a Dutch home's sale price, as a range (not an appraisal).       |

## Powered by Huisly

Powered by [Huisly](https://www.huisly.nl), the Dutch housing platform. This Actor runs on the
[Huisly Data API](https://www.huisly.nl/data) ([API documentation](https://docs.huisly.nl)). Need more volume,
webhooks or a direct contract? Use the Huisly Data API directly.

Questions or problems: open an issue on the Actor's **Issues** tab, or email support@huisly.nl.
Source code: [github.com/Huisly/huisly-apify-actors](https://github.com/Huisly/huisly-apify-actors) (MIT).
