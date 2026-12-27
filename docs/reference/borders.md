# Disputed borders

Outlines and towns follow the UN's view of who a place belongs to, not who holds it. Natural Earth draws whoever
holds the land, and GeoNames is mixed, so both are corrected at build time. A place's outline and its towns have to
agree, or a stay there lights nothing.

| Place | Drawn as | Where it is corrected |
|---|---|---|
| Crimea | Ukraine | `APART` in `scripts/outlines.ts` |
| Western Sahara, on both sides of the berm | Western Sahara, which can be lit but isn't counted | `scripts/cede.ts`, `data/moved.tsv` |
| Golan Heights | Syria | `scripts/cede.ts`, `data/moved.tsv` |
| Israeli settlements in the West Bank | Palestine | `data/moved.tsv` |
| East Jerusalem | Palestine. GeoNames' Jerusalem is Israel, East Jerusalem is Palestine | Nothing to correct |
| Gaza | Palestine. Always kept, though it is small enough to be dropped | `ENTIRE` in `scripts/outlines.ts` |
| Northern Cyprus, Somaliland | Cyprus, Somalia | `WITHIN` and `BY_NAME` in `scripts/outlines.ts` |

## Exceptions

- Taiwan counts as a country, though it isn't a UN member. The list is `ALSO` in `build.ts`.
- Kosovo has an outline of its own, but isn't counted.
- Kashmir is divided along the lines of control, as Natural Earth has it. The Siachen Glacier belongs to nobody.
