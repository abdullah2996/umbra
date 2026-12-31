# Weather model record (logit-2)

Population: 120 synthetic nights for the twelve reference stations. Target: probability of a usable optical reading, not of the shadow crossing a station.

Split: fit 1-75, development 76-90, final test 91-120. The chosen model is refitted on 1-90. Command: `npm run train` (no random seed; tolerance 1e-9).

Inputs: cloud/100, humidity/100, wind/25. Station identity is not used, so unfamiliar sites are treated like known ones. Missing or out-of-range readings are rejected with the station name.

| Model | Development Brier (76-90) |
| --- | --- |
| Constant | 0.2493 |
| Logistic (chosen) | 0.1749 |
| Cloud-band table | 0.1854 |

Final test (n=360): logistic 0.1763, constant 0.2526. The logistic model predicts more usable skies than observed in every populated band on the test nights.

Limits: filtering to one station leaves 30 test records, too few to judge five probability bands. Use on real sites or instruments would be unjustified because the archive is synthetic.

## Effect on decisions (budget 14)

| Policy | Sites | Cost | Score (logistic forecasts) |
| --- | --- | --- | --- |
| Recommended | Bannu, Chitral, Dadu, Jhelum, Kaghan | 14 | 0.3688 |
| Optimised with constant forecast | Bannu, Dadu, Gul, Indus, Jhelum | 13 | 0.3487 |
| All sites above 70% | Astore, Chitral, Eagle, Kaghan | 14 | 0.2806 |

The 70% proposal distinguishes H1 from H3 (Chitral) but cannot distinguish H1 from H2.

Reproduce: `npm run train`, `npm run build`, `npm run evaluate`. Filter with `node scripts/evaluate.cjs N` (zone) or a station name.
