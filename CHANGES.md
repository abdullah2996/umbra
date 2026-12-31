# Changes to the inherited Umbra release (batch 1)

| Defect | Correction |
| --- | --- |
| Forecast scaled wind by 20, training used 25 | Inference uses 25 |
| Tangent path counted as a hit | d >= R is a miss |
| Stations in one zone treated as independent | Best q per zone, then product across zones |
| Incomplete tie-breaking | Score (1e-9), cost, station count, ASCII ids |
| Clock offset added; contact at 0 ms read as miss; underflow | Offset subtracted; geometry test fixed; log-space posterior |
| Skipped or repeated revisions, end = start, early seal, extra fields | Rejected |
| Cache served the live state for historical reads | Cache key includes campaign and version |
| Reused command key accepted with different content | Full command compared; original response replayed |
| Lost response produced a new key on retry | Pending command kept and retried with the same key |
| Sign-out / expired session kept working data | Selection and session cleared |

Verify: `npm ci && npm run build && npm test`, then `npm start` and `npm run field`.
