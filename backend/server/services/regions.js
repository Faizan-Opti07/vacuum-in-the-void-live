// Countries and regions for the leaderboard. regions.json is the same file as packages/shared/regions.json in the website.
const list = require('./regions.json');

const isCountry = (code) => list.countries.includes(code);
const isRegionOf = (country, region) =>
  country !== null && Object.hasOwn(list.regions, country) && Object.hasOwn(list.regions[country], region);

module.exports = { isCountry, isRegionOf };
