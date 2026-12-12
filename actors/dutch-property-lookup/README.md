# Dutch Property Lookup: BAG, WOZ value and energy label by postcode

**Look up any address in the Netherlands by postcode and house number and get the official property data: BAG
ids, the WOZ value and its history, the registered energy label, building year, floor area and more.** One clean
row per address, with a link to the home on Huisly.

Use it to enrich address lists and CRM records, check addresses in intake and KYC flows, screen homes for
mortgage, insurance or energy advice, or let your AI assistant answer "what is the WOZ value of 1012 JS 1?".

## What data you get

| Field                                                                                                 | What it is                                                                     |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `bagVerblijfsobjectId`, `bagNummeraanduidingId`, `bagPandIds`                                         | The home's ids in the BAG (Basisregistratie Adressen en Gebouwen)              |
| `wozValueEur`, `wozReferenceDate`, `wozHistory`                                                       | The newest WOZ value (the municipality's official value) and every earlier one |
| `energyLabel`, `energyLabelRegisteredOn`, `energyLabelValidUntil`                                     | The registered energy label (EP-Online), A+++++++ to G                         |
| `constructionYear`, `livingAreaM2`, `unitsInBuilding`, `buildingFootprintM2`                          | Building facts from the BAG                                                    |
| `groundLease`, `nationalMonument`                                                                     | Ground lease (erfpacht) in public registers, and monument status               |
| `forSaleNow`, `forRentNow`                                                                            | Whether the home has an open listing on Huisly                                 |
| `address`, `postalCode`, `city`, `municipality`, `district`, `neighbourhood`, `latitude`, `longitude` | Where it is                                                                    |
| `huislyUrl`                                                                                           | The home's page on Huisly                                                      |

## How to use it

1. Enter addresses, one per line (up to 100 per run). Best: **postcode + house number**, with the letter or
   addition when the home has one: `1012 JS 1`, `1015 CC 999-2`, `3012 GR 382F`. A typed address such as
   `Dam 1, Amsterdam` works too.
2. Run, then download the results or read them through the API.

When several homes share a number (flats 1, 2 and 3), the item has `status: "ambiguous"` and lists the
`candidates`, free of charge. Enter the one you mean, or its `propertySlug`.

### Input example

```json
{
	"addresses": ["1012 JS 1", "Dam 1, Amsterdam"]
}
```

### Output example (shortened)

```json
{
	"query": "1012 JS 1",
	"status": "found",
	"huislyUrl": "https://www.huisly.nl/property/amsterdam-dam-1-p1rvek65rb1z",
	"address": "Dam 1, 1012 JS Amsterdam",
	"city": "Amsterdam",
	"municipality": "Amsterdam",
	"district": "Burgwallen-Oude Zijde",
	"neighbourhood": "Oude Kerk e.o.",
	"latitude": 52.373292593,
	"longitude": 4.893717502,
	"bagVerblijfsobjectId": "0363010003761571",
	"bagNummeraanduidingId": "0363200003761447",
	"bagPandIds": ["0363100012168052"],
	"livingAreaM2": 23820,
	"constructionYear": 1914,
	"unitsInBuilding": 1,
	"wozValueEur": null,
	"wozHistory": [],
	"energyLabel": "A",
	"energyLabelRegisteredOn": "2018-03-15",
	"energyLabelValidUntil": "2028-01-30",
	"energyLabelSource": "Rijksdienst voor Ondernemend Nederland (RVO), EP-Online",
	"groundLease": "none_in_register",
	"nationalMonument": true,
	"forSaleNow": false,
	"forRentNow": false
}
```

## How much does it cost?

**$0.10 per property found.** Addresses that are unknown, ambiguous or without data cost nothing. Set the run's
maximum cost to cap what you spend: the Actor stops before a lookup it could not charge for.

## Use it from AI assistants and agents (MCP)

This Actor is a ready-made tool for AI agents. Its input and output are fully described, so an assistant can call it
on its own and cite the result with its Huisly link.

- **Apify MCP server:** add `https://mcp.apify.com/?tools=huisly/dutch-property-lookup` to Claude, ChatGPT, Cursor or any MCP client.
- **Ask in plain words**, for example: _"What is the WOZ value and energy label of Dam 1 in Amsterdam?"_
- **API:** run it and get the results in one call:

```bash
curl -X POST "https://api.apify.com/v2/acts/huisly~dutch-property-lookup/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" -H "Content-Type: application/json" \
  -d '{"addresses": ["1012 JS 1"]}'
```

## FAQ

**Where does the data come from?** Huisly gathers listings from across the Dutch housing market with search and AI, and matches homes to the official Dutch registers: the BAG (addresses and buildings), WOZ values and registered energy labels, where they hold the home. Neighbourhood figures come from public statistics such as CBS, each with its source and licence in the data. The registered energy label comes from EP-Online (RVO); credit it
as `energyLabelSource` says when you show it.

**What is a WOZ value?** The value a Dutch municipality sets each year for property tax (Wet waardering onroerende
zaken), on a reference date (peildatum). `wozHistory` holds every value Huisly has for the home.

**What if a home has no energy label or WOZ value?** The fields are `null`. You are still charged for the
property found, because the BAG data is delivered.

**Can I look up a business address?** Yes, when the address is in the BAG. Some fields only exist for homes.

## Other Huisly Actors for Dutch real estate data

| Actor                                                                               | What it does                                                                                 |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [Dutch Housing Listings Search](https://apify.com/huisly/dutch-housing-listings)    | Search homes for rent and for sale in any Dutch city, neighbourhood or postal code.          |
| [Dutch Neighbourhood Figures](https://apify.com/huisly/dutch-neighbourhood-figures) | CBS statistics, liveability and crime for any Dutch municipality, district or neighbourhood. |
| [Dutch Home Value Estimate](https://apify.com/huisly/dutch-home-value-estimate)     | A model estimate of a Dutch home's sale price, as a range (not an appraisal).                |

## Powered by Huisly

Powered by [Huisly](https://www.huisly.nl), the Dutch housing platform. This Actor runs on the
[Huisly Data API](https://www.huisly.nl/data) ([API documentation](https://docs.huisly.nl)). Need more volume,
webhooks or a direct contract? Use the Huisly Data API directly.

Questions or problems: open an issue on the Actor's **Issues** tab, or email support@huisly.nl.
Source code: [github.com/Huisly/huisly-apify-actors](https://github.com/Huisly/huisly-apify-actors) (MIT).
