# Dutch Housing Listings Search: Netherlands homes for rent and for sale

**Search open housing listings anywhere in the Netherlands: rentals and homes for sale, in any city, municipality,
district, neighbourhood, postal code or street.** Filter on price, rent, property type, size, bedrooms, building
year and energy label. Every listing comes back as one clean row, newest first, with the full address, the place it
lies in, coordinates and a link to the home on Huisly.

Use it for rental and house-hunting alerts, market research, lead lists for estate agents and investors, price
monitoring, or as a tool your AI assistant calls to answer "what is for rent in Utrecht under €1,800?".

## What data you get

| Field                                                             | Example                                  |
| ----------------------------------------------------------------- | ---------------------------------------- |
| Price (sale price or monthly rent, EUR)                           | `425000`                                 |
| Property type, rent or sale, status                               | `apartment`, `for-sale`, `available`     |
| Living area, bedrooms, rooms, building year                       | `92`, `2`, `3`, `1932`                   |
| Energy label (as advertised)                                      | `C`                                      |
| Address, postal code, city, municipality, district, neighbourhood | `Keizersgracht 999-2, 1015 CC Amsterdam` |
| Latitude and longitude                                            | `52.376893`, `4.886431`                  |
| Listed at, status since                                           | `2026-11-08T16:04:46Z`                   |
| Huisly page                                                       | `https://www.huisly.nl/property/…`       |

Answers are facts and links: no listing descriptions or photos, and no names or contact details of agents or
landlords. Open the Huisly page for the full picture of the home.

## How to use it

1. Enter one or more **places** (up to 10): `Amsterdam`, `Jordaan`, `3511`, `1015 CC`…
2. Choose **for rent** or **for sale**, and set **Maximum listings**.
3. Add filters if you like: price, property types, living area, bedrooms, energy label, furnishing.
4. Run. Download the results as JSON, CSV, Excel, or read them through the API.

A name that is both a town and a municipality means the town: `Utrecht` searches the city of Utrecht, not the
municipality that also holds Vleuten and De Meern. Each run's status says which place it searched. When a name fits
several places of the same kind (many towns have a "Centrum"), the run stops and lists each one as `type:slug`, for
example `district:jordaan-81vgf697bbr0` or `municipality:utrecht-y6dakrnypxa1`. Enter that instead of the name.

### Input example

```json
{
	"places": ["Utrecht"],
	"listingType": "for-rent",
	"maxResults": 50,
	"maxPrice": 1800,
	"propertyTypes": ["apartment"],
	"minBedrooms": 1
}
```

### Output example (one item, illustrative)

```json
{
	"listingId": "0b7c7a8e-4f3e-4a51-9a39-2f1d3f5c6a10",
	"huislyUrl": "https://www.huisly.nl/property/amsterdam-keizersgracht-999-2-k8d3m2p9x4qz",
	"listingType": "for-sale",
	"propertyType": "apartment",
	"status": "available",
	"priceEur": 425000,
	"livingAreaM2": 92,
	"bedrooms": 2,
	"rooms": 3,
	"constructionYear": 1932,
	"energyLabel": "C",
	"address": "Keizersgracht 999-2, 1015 CC Amsterdam",
	"postalCode": "1015 CC",
	"city": "Amsterdam",
	"municipality": "Amsterdam",
	"district": "Grachtengordel-West",
	"neighbourhood": "Langestraat e.o.",
	"latitude": 52.376893,
	"longitude": 4.886431,
	"listedAt": "2026-11-08T16:04:46.864Z"
}
```

## How much does it cost?

You pay per listing returned: **$0.001 per listing** ($1 per 1,000 listings), plus Apify's small platform usage.
A search with no matches costs nothing. Set **Maximum listings** and the run's maximum cost to cap what you spend;
the Actor never asks for more listings than it may charge for.

## Use it from AI assistants and agents (MCP)

This Actor is a ready-made tool for AI agents. Its input and output are fully described, so an assistant can call it
on its own and cite the result with its Huisly link.

- **Apify MCP server:** add `https://mcp.apify.com/?tools=huisly/dutch-housing-listings` to Claude, ChatGPT, Cursor or any MCP client.
- **Ask in plain words**, for example: _"Find 2-bedroom apartments for rent in Amsterdam under 2,000 euros, newest first."_
- **API:** run it and get the results in one call:

```bash
curl -X POST "https://api.apify.com/v2/acts/huisly~dutch-housing-listings/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" -H "Content-Type: application/json" \
  -d '{"places": ["Rotterdam"], "listingType": "for-sale", "maxResults": 20}'
```

## FAQ

**Where do the listings come from?** Huisly gathers listings from across the Dutch housing market with search and AI, and matches homes to the official Dutch registers: the BAG (addresses and buildings), WOZ values and registered energy labels, where they hold the home. Neighbourhood figures come from public statistics such as CBS, each with its source and licence in the data.

**Which listings are included?** Open listings: homes currently offered for rent or for sale, including those
under offer unless you tick **Only available homes**. Results are ordered by when they were listed, newest first.

**Is the price the monthly rent?** For rentals `priceEur` is the monthly rent; for sales it is the asking price.
When an advertisement states its price on another basis (per year, per m²), `statedPriceEur` and
`statedPriceBasis` show it as stated.

**Can I search all of the Netherlands at once?** Search up to 10 places per run; run it again for more places.

## Other Huisly Actors for Dutch real estate data

| Actor                                                                               | What it does                                                                                 |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [Dutch Property Lookup](https://apify.com/huisly/dutch-property-lookup)             | BAG ids, WOZ values, energy label and building facts for any Dutch address.                  |
| [Dutch Neighbourhood Figures](https://apify.com/huisly/dutch-neighbourhood-figures) | CBS statistics, liveability and crime for any Dutch municipality, district or neighbourhood. |
| [Dutch Home Value Estimate](https://apify.com/huisly/dutch-home-value-estimate)     | A model estimate of a Dutch home's sale price, as a range (not an appraisal).                |

## Powered by Huisly

Powered by [Huisly](https://www.huisly.nl), the Dutch housing platform. This Actor runs on the
[Huisly Data API](https://www.huisly.nl/data) ([API documentation](https://docs.huisly.nl)). Need more volume,
webhooks or a direct contract? Use the Huisly Data API directly.

Questions or problems: open an issue on the Actor's **Issues** tab, or email support@huisly.nl.
Source code: [github.com/Huisly/huisly-apify-actors](https://github.com/Huisly/huisly-apify-actors) (MIT).
