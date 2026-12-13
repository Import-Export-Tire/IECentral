import { buildProfitHistory, writeHistoryCache, HISTORY_CACHE } from "../lib/tire-profit/Services/archives";

const history = buildProfitHistory();
writeHistoryCache(history);
console.log(
  JSON.stringify(
    {
      cache: HISTORY_CACHE,
      days: history.days.length,
      totals: history.totals,
      coverage: history.coverage,
    },
    null,
    2
  )
);
