/**
 * count.js: tells the server that something happened on the page, in one word from a fixed list (EVENTS in src/stats.js). Nothing about who
 * did it, and nothing about the song. The admin panel shows the sums.
 */
export const count = name => { try { navigator.sendBeacon('/api/count', name); } catch { /* not important enough to disturb anyone */ } };
