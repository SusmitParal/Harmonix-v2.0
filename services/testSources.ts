import { 
    fetchFromSaavn, 
    getTrendingHits,
    getClassicalFeatured,
    getElectronicFeatured,
    getRemixFeatured
} from '../services/musicApi';

async function testAllSources() {
    const sources = [
        { name: 'Saavn', func: () => fetchFromSaavn('a', 1) },
        { name: 'Trending Hits', func: getTrendingHits },
        { name: 'Classical featured', func: getClassicalFeatured },
        { name: 'Electronic featured', func: getElectronicFeatured },
        { name: 'Remix featured', func: getRemixFeatured }
    ];

    console.log("Testing started (JioSaavn-only architecture)...");
    for (const s of sources) {
        try {
            console.log(`Testing ${s.name}...`);
            const res = await s.func();
            if (res && res.length > 0) {
                console.log(`✅ ${s.name}: SUCCESS - Example: ${res[0].title} by ${res[0].artist}`);
            } else {
                console.log(`❌ ${s.name}: FAILED - No results`);
            }
        } catch (e) {
            console.log(`❌ ${s.name}: FAILED - Error: ${e}`);
        }
    }
}
testAllSources();
