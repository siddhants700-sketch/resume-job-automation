const COUNTRY_CODES = `
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW
`.trim().split(/\s+/);

const remoteLocationSuggestions = ["Remote", "Remote, US", "Remote, Europe", "Remote, Worldwide"];

export const CITY_LOCATION_SUGGESTIONS = [
  "Singapore",
  "New York, NY",
  "Chicago, IL",
  "San Francisco, CA",
  "Los Angeles, CA",
  "Dallas, TX",
  "Austin, TX",
  "Seattle, WA",
  "Boston, MA",
  "Atlanta, GA",
  "Washington, DC",
  "Miami, FL",
  "Houston, TX",
  "Denver, CO",
  "Phoenix, AZ",
  "Philadelphia, PA",
  "San Diego, CA",
  "Charlotte, NC",
  "Nashville, TN",
  "Minneapolis, MN",
  "Detroit, MI",
  "Portland, OR",
  "Salt Lake City, UT",
  "Toronto, Canada",
  "Vancouver, Canada",
  "Montreal, Canada",
  "Calgary, Canada",
  "Ottawa, Canada",
  "London, United Kingdom",
  "Manchester, United Kingdom",
  "Birmingham, United Kingdom",
  "Edinburgh, United Kingdom",
  "Dublin, Ireland",
  "Cork, Ireland",
  "Paris, France",
  "Lyon, France",
  "Berlin, Germany",
  "Munich, Germany",
  "Frankfurt, Germany",
  "Hamburg, Germany",
  "Amsterdam, Netherlands",
  "Rotterdam, Netherlands",
  "Brussels, Belgium",
  "Zurich, Switzerland",
  "Geneva, Switzerland",
  "Madrid, Spain",
  "Barcelona, Spain",
  "Lisbon, Portugal",
  "Porto, Portugal",
  "Rome, Italy",
  "Milan, Italy",
  "Vienna, Austria",
  "Prague, Czechia",
  "Warsaw, Poland",
  "Krakow, Poland",
  "Budapest, Hungary",
  "Stockholm, Sweden",
  "Gothenburg, Sweden",
  "Copenhagen, Denmark",
  "Oslo, Norway",
  "Helsinki, Finland",
  "Tallinn, Estonia",
  "Riga, Latvia",
  "Vilnius, Lithuania",
  "Athens, Greece",
  "Istanbul, Turkey",
  "Dubai, United Arab Emirates",
  "Abu Dhabi, United Arab Emirates",
  "Doha, Qatar",
  "Riyadh, Saudi Arabia",
  "Jeddah, Saudi Arabia",
  "Tel Aviv, Israel",
  "Mumbai, India",
  "Delhi, India",
  "New Delhi, India",
  "Bengaluru, India",
  "Hyderabad, India",
  "Pune, India",
  "Chennai, India",
  "Kolkata, India",
  "Gurugram, India",
  "Noida, India",
  "Ahmedabad, India",
  "Jaipur, India",
  "Dhaka, Bangladesh",
  "Karachi, Pakistan",
  "Lahore, Pakistan",
  "Colombo, Sri Lanka",
  "Kathmandu, Nepal",
  "Hong Kong",
  "Tokyo, Japan",
  "Osaka, Japan",
  "Seoul, South Korea",
  "Busan, South Korea",
  "Taipei, Taiwan",
  "Shanghai, China",
  "Beijing, China",
  "Shenzhen, China",
  "Guangzhou, China",
  "Hangzhou, China",
  "Bangkok, Thailand",
  "Kuala Lumpur, Malaysia",
  "Penang, Malaysia",
  "Jakarta, Indonesia",
  "Manila, Philippines",
  "Cebu, Philippines",
  "Ho Chi Minh City, Vietnam",
  "Hanoi, Vietnam",
  "Phnom Penh, Cambodia",
  "Sydney, Australia",
  "Melbourne, Australia",
  "Brisbane, Australia",
  "Perth, Australia",
  "Adelaide, Australia",
  "Canberra, Australia",
  "Auckland, New Zealand",
  "Wellington, New Zealand",
  "Johannesburg, South Africa",
  "Cape Town, South Africa",
  "Durban, South Africa",
  "Nairobi, Kenya",
  "Lagos, Nigeria",
  "Accra, Ghana",
  "Cairo, Egypt",
  "Casablanca, Morocco",
  "Buenos Aires, Argentina",
  "Sao Paulo, Brazil",
  "Rio de Janeiro, Brazil",
  "Santiago, Chile",
  "Bogota, Colombia",
  "Lima, Peru",
  "Mexico City, Mexico",
  "Guadalajara, Mexico",
  "Monterrey, Mexico"
];

const manualAliases: Record<string, string> = {
  sg: "Singapore",
  singaporecity: "Singapore",
  nyc: "New York, NY",
  newyork: "New York, NY",
  newyorkcity: "New York, NY",
  sf: "San Francisco, CA",
  sanfran: "San Francisco, CA",
  bayarea: "San Francisco, CA",
  dc: "Washington, DC",
  washingtondc: "Washington, DC",
  bangalore: "Bengaluru, India",
  bengaluru: "Bengaluru, India",
  gurgaon: "Gurugram, India",
  uae: "United Arab Emirates",
  uk: "United Kingdom",
  usa: "United States",
  us: "United States",
  america: "United States",
  remoteus: "Remote, US",
  wfh: "Remote"
};

const unitedStatesRegions = new Set([
  "al", "ak", "az", "ar", "ca", "co", "ct", "dc", "de", "fl", "ga", "hi", "ia", "id", "il", "in", "ks", "ky", "la",
  "ma", "md", "me", "mi", "mn", "mo", "ms", "mt", "nc", "nd", "ne", "nh", "nj", "nm", "nv", "ny", "oh", "ok", "or",
  "pa", "ri", "sc", "sd", "tn", "tx", "ut", "va", "vt", "wa", "wi", "wv", "wy"
]);

const canadaRegions = new Set(["ab", "bc", "mb", "nb", "nl", "ns", "nt", "nu", "on", "pe", "qc", "sk", "yt"]);

let countryCache: string[] | null = null;

export function locationKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function displayCountry(code: string) {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

export function countryLocationSuggestions() {
  if (!countryCache) {
    countryCache = COUNTRY_CODES
      .map(displayCountry)
      .filter((country, index, all) => Boolean(country) && all.indexOf(country) === index)
      .sort((left, right) => left.localeCompare(right));
  }
  return countryCache;
}

const cityAliasByKey = Object.fromEntries(
  CITY_LOCATION_SUGGESTIONS.flatMap((location) => {
    const city = location.split(",")[0]?.trim() || location;
    return [
      [locationKey(location), location],
      [locationKey(city), location]
    ];
  })
);

function countryAliasByKey() {
  return Object.fromEntries(countryLocationSuggestions().map((country) => [locationKey(country), country]));
}

export function allLocationSuggestions() {
  return [...remoteLocationSuggestions, ...CITY_LOCATION_SUGGESTIONS, ...countryLocationSuggestions()];
}

export function normalizeLocation(value: string) {
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  const key = locationKey(trimmed);
  return manualAliases[key] ?? cityAliasByKey[key] ?? countryAliasByKey()[key] ?? trimmed;
}

function scoreSuggestion(option: string, query: string) {
  const lower = option.toLowerCase();
  const key = locationKey(option);
  const queryLower = query.toLowerCase();
  const queryKey = locationKey(query);
  const startsWord = lower.split(/[\s,]+/).some((word) => word.startsWith(queryLower));

  if (lower === queryLower || key === queryKey) return 0;
  if (lower.startsWith(queryLower) || key.startsWith(queryKey)) return 1;
  if (startsWord) return 2;
  if (lower.includes(queryLower)) return 3;
  if (key.includes(queryKey)) return 4;
  return 99;
}

export function locationSuggestionsForQuery(query: string, limit = 8) {
  const trimmed = query.trim();
  const options = allLocationSuggestions();
  const candidates = trimmed
    ? options
        .map((option) => ({ option, score: scoreSuggestion(option, trimmed) }))
        .filter((item) => item.score < 99)
        .sort((left, right) => left.score - right.score || left.option.localeCompare(right.option))
        .map((item) => item.option)
    : ["Remote", "Singapore", "Australia", "India", "United States", "United Kingdom", "Canada", "Sydney, Australia", "Mumbai, India"];

  return Array.from(new Set(candidates)).slice(0, limit);
}

export function countryFromLocation(value?: string | null) {
  const normalized = normalizeLocation(String(value || ""));
  if (!normalized) return "";

  const countryAliases = countryAliasByKey();
  const normalizedKey = locationKey(normalized);
  if (countryAliases[normalizedKey]) return countryAliases[normalizedKey];

  const cityCountry = CITY_LOCATION_SUGGESTIONS.find((city) => locationKey(city) === normalizedKey || locationKey(city.split(",")[0] || "") === normalizedKey);
  const cityCountryPart = cityCountry?.split(",").slice(1).join(",").trim();
  if (cityCountryPart && countryAliases[locationKey(cityCountryPart)]) return countryAliases[locationKey(cityCountryPart)];

  const parts = normalized.split(",").map((part) => part.trim()).filter(Boolean);
  const lastPart = parts.at(-1) || normalized;
  const lastKey = locationKey(lastPart);
  if (manualAliases[lastKey] && countryAliases[locationKey(manualAliases[lastKey])]) return countryAliases[locationKey(manualAliases[lastKey])];
  if (countryAliases[lastKey]) return countryAliases[lastKey];
  if (unitedStatesRegions.has(lastKey)) return "United States";
  if (canadaRegions.has(lastKey)) return "Canada";

  const embeddedCountry = countryLocationSuggestions().find((country) => new RegExp(`\\b${country.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(normalized));
  return embeddedCountry || "";
}
