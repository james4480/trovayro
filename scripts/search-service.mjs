import {createDiscovery} from './discovery.mjs';
export function makeSearchService(env=process.env){
 return createDiscovery({openAIKey:env.OPENAI_API_KEY,openAIModel:env.OPENAI_SEARCH_MODEL,shoppingKey:env.SERPAPI_KEY,quota:Math.max(1,Math.min(100,Number(env.SEARCH_CALL_LIMIT)||10))});
}
