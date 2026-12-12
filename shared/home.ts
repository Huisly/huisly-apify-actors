/** The address part of an item, shared by the property lookup and the home value estimate. */
import {
	coordinates,
	formatAddress,
	houseNumberText,
	huislyUrl,
	locationNames,
	spacedPostalCode,
} from "./format.ts";
import type { Property } from "./types.ts";

/** Address, location and coordinates: the part of an item every address Actor shares. */
export function homeFields(property: Property) {
	const names = locationNames(property.location);
	const street = property.location.publicSpace?.displayName ?? null;
	const postalCode = spacedPostalCode(property.postalCode);
	return {
		huislyUrl: huislyUrl(property.slug),
		propertySlug: property.slug,
		address: formatAddress({
			street,
			houseNumber: property.houseNumber,
			houseLetter: property.houseLetter,
			houseNumberAddition: property.houseNumberAddition,
			postalCode,
			city: names.city,
		}),
		street,
		houseNumber: houseNumberText(property) || null,
		postalCode,
		...names,
		...coordinates(property.geometry),
	};
}
