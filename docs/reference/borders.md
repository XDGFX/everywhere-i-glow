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
| Jerusalem | Divided along the 1949 armistice line: the west is Israel, and East Jerusalem is Palestine. GeoNames has the towns this way already | `SHIFTED` in `scripts/cede.ts` |
| Gaza | Palestine. Always kept, though it is small enough to be dropped | `ENTIRE` in `scripts/outlines.ts` |
| Northern Cyprus, Somaliland | Cyprus, Somalia | `WITHIN` and `BY_NAME` in `scripts/outlines.ts` |

## Exceptions

- Taiwan and Kosovo count as countries, though they aren't UN members. The list is `ALSO` in `build.ts`.
- Kashmir is divided along the lines of control, as Natural Earth has it. The Siachen Glacier belongs to nobody.
