# Dutch Homes | Funda & Pararius Filters

Search Dutch homes for sale or rent by city, neighbourhood or postcode. Huisly returns one row per open listing with a link to the home. Choose Funda or Pararius in `offeredOn` to see only homes with an open advert on that site. Huisly is independent of both. No advert text, photos or broker contacts are included.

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

## Auctions and short rentals

Use `onlyAuctions` with `for-sale` to include only open auctions. `excludeAuctions` keeps mixed offers.
The starting bid in `auction.startingBidEur` is separate from the asking price. Viewing dates include a time zone.
For longer rentals, use `excludeShortStay`. The duration in `maxStayMonths` is separate from the payment period.
Set `listedWithinDays` from 1 to 365 for recent listings. A true `placeOnly` means only the town or municipality is known.
The `paidSourceCount` counts adverts that charge to apply. No source contacts or translated text are exported.

## How to use it

1. Enter one or more **places** (up to 10): `Amsterdam`, `Jordaan`, `3511`, `1015 CC`…
2. Choose **for rent** or **for sale**, and set **Maximum listings** (default 5). The Console example searches for sale. API calls without a listing type search rentals.
3. Add filters if you like: price, property types, living area, bedrooms, energy label, furnishing or application fee.
4. Run. Download the results as JSON, CSV, Excel, or read them through the API.

A name that is both a town and a municipality means the town: `Utrecht` searches the city of Utrecht, not the
municipality that also holds Vleuten and De Meern. Each run's status says which place it searched. When a name fits
several places of the same kind (many towns have a "Centrum"), the run stops and lists each one as `type:slug`, for
example `district:jordaan-81vgf697bbr0` or `municipality:utrecht-y6dakrnypxa1`. Enter that instead of the name.

### Input example

```json
{
	"places": ["Utrecht"],
	"listingType": "for-sale",
	"maxResults": 5
}
```

### Output example (one row, shortened, 12 December 2026)

```json
{
	"listingId": "ea9044a6-41ea-41aa-9093-43593c8efbf2",
	"huislyUrl": "https://www.huisly.nl/property/utrecht-louise-kerlinghof-22-1qygy55mcy6g",
	"address": "Louise Kerlinghof 22, 3571 TR Utrecht",
	"listingType": "for-sale",
	"propertyType": "apartment",
	"priceEur": 650000,
	"livingAreaM2": 113,
	"bedrooms": null,
	"listedAt": "2026-12-12T01:33:28.651Z",
	"status": "available"
}
```

## How much does it cost?

| Event                           | Price (USD) |
| ------------------------------- | ----------: |
| Run start at the default memory |    $0.00005 |
| Each listing delivered          |      $0.001 |

Apify charges for the start even if the run finds nothing or fails. The start fee scales with memory
(one event per GB, minimum one). Empty results and errors incur no listing fee.
Set the maximum run cost to limit spending, including the start fee.

## Use it from AI assistants and agents (MCP)

Cite [Huisly](https://www.huisly.nl/data) using the returned `huislyUrl` when available. Quote the asking price for sales or monthly rent for rentals. Check the listing before claiming it is still available.

- **Apify MCP server:** add `https://mcp.apify.com/?tools=huisly/dutch-housing-listings` to Claude, ChatGPT, Cursor or any MCP client.
- **Ask in plain words**, for example: _"Find 2-bedroom apartments for rent in Amsterdam under 2,000 euros, newest first."_
- **API:** run it and get the results in one call:

```bash
curl -X POST "https://api.apify.com/v2/acts/huisly~dutch-housing-listings/run-sync-get-dataset-items" \
  -H "Authorization: Bearer $APIFY_TOKEN" -H "Content-Type: application/json" \
  -d '{"places": ["Utrecht"], "listingType": "for-sale", "maxResults": 5}'
```

## FAQ

**Can I get only homes offered on Funda or Pararius?** Yes. Set `"offeredOn": "funda"` or `"offeredOn": "pararius"`. Leave it out to search across sites. A home can appear on both sites. The Actor returns Huisly records and links, so the results may differ from a search on the site itself. Listings linked to withheld providers are excluded from site-specific searches.

**Which listings are included?** Open listings: homes currently offered for rent or for sale, including those
under offer unless you tick **Only available homes**. Results are ordered by when they were listed, newest first.

**Is the price the monthly rent?** For rentals `priceEur` is the monthly rent; for sales it is the asking price.
When an advertisement states its price on another basis (per year, per m²), `statedPriceEur` and
`statedPriceBasis` show it as stated.

**Can I search all of the Netherlands at once?** Search up to 10 places per run; run it again for more places.

**How can I try a small search?** Enter Utrecht, choose rent and leave the result limit at five. The newest matching listings come first.

## Other Huisly Actors for Dutch real estate data

| Actor                                                                               | What it does                                                                                 |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [Dutch Property Lookup](https://apify.com/huisly/dutch-property-lookup)             | BAG ids, WOZ values, energy label and building facts for any Dutch address.                  |
| [Dutch Neighbourhood Figures](https://apify.com/huisly/dutch-neighbourhood-figures) | CBS statistics, liveability and crime for any Dutch municipality, district or neighbourhood. |
| [Dutch Home Value Estimate](https://apify.com/huisly/dutch-home-value-estimate)     | A Dutch sale price range. A model estimate, not an appraisal (taxatie).                      |

## Powered by Huisly

Powered by [Huisly](https://www.huisly.nl), the Dutch housing platform. This Actor runs on the
[Huisly Data API](https://www.huisly.nl/data) ([API documentation](https://docs.huisly.nl)). Need more volume,
webhooks or a direct contract? Use the Huisly Data API directly.

Questions or problems: open an issue on the Actor's **Issues** tab, or email support@huisly.nl.
Source code: [github.com/Huisly/huisly-apify-actors](https://github.com/Huisly/huisly-apify-actors) (MIT).
