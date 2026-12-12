# Security

Report a vulnerability in these Actors or in the Huisly Data API to security@huisly.nl
([security.txt](https://www.huisly.nl/.well-known/security.txt)), or privately through
[GitHub's advisory form](https://github.com/Huisly/huisly-apify-actors/security/advisories/new).
Please do not open a public issue for it.

The Actors use Huisly's API key as an Apify secret environment variable. It is never logged, never written to a
dataset and only sent to `https://api.huisly.nl`. If you run an Actor yourself with your own key, keep it in an
environment variable or an Apify secret, never in the input or the code. Revoke an exposed key immediately in the
[Huisly console](https://www.huisly.nl/business).
