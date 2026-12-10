import type { VehicleTechnicalSpecs } from '../src/types.ts';

const FUEL_ECONOMY_BASE = 'https://www.fueleconomy.gov/ws/rest/vehicle';
const NHTSA_VPIC_BASE = 'https://vpic.nhtsa.dot.gov/api/vehicles';

const REQUEST_TIMEOUT_MS = 7500;
const CATALOG_CACHE_TTL_MS = 30 * 60 * 1000;
const SPECS_CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const catalogCache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = catalogCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    catalogCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number): T {
  if (catalogCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = catalogCache.keys().next().value;
    if (firstKey) catalogCache.delete(firstKey);
  }
  catalogCache.set(key, { expiresAt: Date.now() + ttlMs, data });
  return data;
}

interface MenuItem {
  text?: string;
  value?: string;
}

function toMenuArray(menuItem: unknown): Array<{ text: string; value: string }> {
  if (!menuItem) return [];
  const list = Array.isArray(menuItem) ? menuItem : [menuItem];
  const normalized: Array<{ text: string; value: string }> = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const m = item as MenuItem;
    const text = typeof m.text === 'string' ? m.text.trim() : '';
    const value = typeof m.value === 'string' ? m.value.trim() : text;
    if (text || value) {
      normalized.push({ text: text || value, value: value || text });
    }
  }
  return normalized;
}

export function isValidYear(year: string): boolean {
  return /^(198[4-9]|199\d|200\d|201\d|202\d)$/.test(year);
}

export function isValidVehicleId(id: string): boolean {
  return /^\d{1,8}$/.test(id);
}

export function cleanCatalogParam(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 80) return null;
  if (/[\u0000-\u001F<>\\]|(\.\.)/.test(trimmed)) return null;
  return trimmed;
}

export function cleanVinParam(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toUpperCase().replace(/[\s-]+/g, '');
  if (!/^[A-HJ-NPR-Z0-9]{11,17}$/.test(normalized)) return null;
  return normalized;
}

async function fetchJsonSafe<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'AutoImportTracker/1.0',
      ...headers,
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Upstream automotive API error (${response.status})`);
  }
  return (await response.json()) as T;
}

function titleCaseMake(name: string): string {
  const upper = name.trim().toUpperCase();
  const special: Record<string, string> = {
    BMW: 'BMW',
    GMC: 'GMC',
    RAM: 'Ram',
    'MERCEDES-BENZ': 'Mercedes-Benz',
    'MERCEDES BENZ': 'Mercedes-Benz',
    'LAND ROVER': 'Land Rover',
    'ALFA ROMEO': 'Alfa Romeo',
    'ASTON MARTIN': 'Aston Martin',
    'ROLLS-ROYCE': 'Rolls-Royce',
    VW: 'Volkswagen',
  };
  if (special[upper]) return special[upper];
  return name
    .trim()
    .toLowerCase()
    .replace(/\b([a-z])/g, (_, ch: string) => ch.toUpperCase());
}

export async function fetchVehicleYears(): Promise<string[]> {
  const cacheKey = 'years';
  const cached = getCached<string[]>(cacheKey);
  if (cached) return cached;

  try {
    const data = await fetchJsonSafe<{ menuItem?: unknown }>(`${FUEL_ECONOMY_BASE}/menu/year`);
    const years = toMenuArray(data.menuItem)
      .map((item) => item.value)
      .filter((y) => /^\d{4}$/.test(y))
      .sort((a, b) => Number(b) - Number(a));
    if (years.length > 0) {
      return setCached(cacheKey, years, CATALOG_CACHE_TTL_MS);
    }
  } catch {
    // Fallback to generated range below
  }

  const maxYear = new Date().getFullYear() + 1;
  const fallback: string[] = [];
  for (let y = maxYear; y >= 1990; y -= 1) {
    fallback.push(String(y));
  }
  return fallback;
}

export async function fetchVehicleMakes(
  year: string
): Promise<Array<{ name: string; source: 'fueleconomy' | 'nhtsa' }>> {
  const cacheKey = `makes:${year}`;
  const cached = getCached<Array<{ name: string; source: 'fueleconomy' | 'nhtsa' }>>(cacheKey);
  if (cached) return cached;

  const map = new Map<string, { name: string; source: 'fueleconomy' | 'nhtsa' }>();

  try {
    const feData = await fetchJsonSafe<{ menuItem?: unknown }>(
      `${FUEL_ECONOMY_BASE}/menu/make?year=${encodeURIComponent(year)}`
    );
    for (const item of toMenuArray(feData.menuItem)) {
      const name = item.value || item.text;
      if (name) {
        map.set(name.toLowerCase(), { name, source: 'fueleconomy' });
      }
    }
  } catch {
    // Continue to NHTSA fallback if needed
  }

  // Fallback to NHTSA passenger car & MPV makes if FuelEconomy returned empty (e.g. brand-new upcoming year)
  if (map.size === 0) {
    try {
      const [carsRes, mpvRes] = await Promise.allSettled([
        fetchJsonSafe<{ Results?: Array<{ MakeName?: string }> }>(
          `${NHTSA_VPIC_BASE}/GetMakesForVehicleType/car?format=json`
        ),
        fetchJsonSafe<{ Results?: Array<{ MakeName?: string }> }>(
          `${NHTSA_VPIC_BASE}/GetMakesForVehicleType/mpv?format=json`
        ),
      ]);
      for (const settled of [carsRes, mpvRes]) {
        if (settled.status !== 'fulfilled') continue;
        for (const row of settled.value.Results ?? []) {
          const raw = typeof row.MakeName === 'string' ? row.MakeName.trim() : '';
          if (!raw) continue;
          const formatted = titleCaseMake(raw);
          if (!map.has(formatted.toLowerCase())) {
            map.set(formatted.toLowerCase(), { name: formatted, source: 'nhtsa' });
          }
        }
      }
    } catch {
      // Handled by caller
    }
  }

  const list = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  if (list.length > 0) {
    return setCached(cacheKey, list, CATALOG_CACHE_TTL_MS);
  }
  return list;
}

export async function fetchVehicleModels(
  year: string,
  make: string
): Promise<Array<{ name: string; hasEpaSpecs: boolean }>> {
  const cacheKey = `models:${year}:${make.toLowerCase()}`;
  const cached = getCached<Array<{ name: string; hasEpaSpecs: boolean }>>(cacheKey);
  if (cached) return cached;

  const modelMap = new Map<string, { name: string; hasEpaSpecs: boolean }>();

  const [feRes, nhtsaRes] = await Promise.allSettled([
    fetchJsonSafe<{ menuItem?: unknown }>(
      `${FUEL_ECONOMY_BASE}/menu/model?year=${encodeURIComponent(year)}&make=${encodeURIComponent(make)}`
    ),
    fetchJsonSafe<{ Results?: Array<{ Model_Name?: string }> }>(
      `${NHTSA_VPIC_BASE}/GetModelsForMakeYear/make/${encodeURIComponent(make)}/modelyear/${encodeURIComponent(year)}?format=json`
    ),
  ]);

  if (feRes.status === 'fulfilled') {
    for (const item of toMenuArray(feRes.value.menuItem)) {
      const name = item.value || item.text;
      if (name) {
        modelMap.set(name.toLowerCase(), { name, hasEpaSpecs: true });
      }
    }
  }

  if (nhtsaRes.status === 'fulfilled') {
    for (const row of nhtsaRes.value.Results ?? []) {
      const name = typeof row.Model_Name === 'string' ? row.Model_Name.trim() : '';
      if (name && !modelMap.has(name.toLowerCase())) {
        modelMap.set(name.toLowerCase(), { name, hasEpaSpecs: false });
      }
    }
  }

  const list = Array.from(modelMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  if (list.length > 0) {
    return setCached(cacheKey, list, CATALOG_CACHE_TTL_MS);
  }
  return list;
}

export async function fetchVehicleTrims(
  year: string,
  make: string,
  model: string
): Promise<Array<{ id: string; label: string }>> {
  const cacheKey = `trims:${year}:${make.toLowerCase()}:${model.toLowerCase()}`;
  const cached = getCached<Array<{ id: string; label: string }>>(cacheKey);
  if (cached) return cached;

  try {
    const data = await fetchJsonSafe<{ menuItem?: unknown }>(
      `${FUEL_ECONOMY_BASE}/menu/options?year=${encodeURIComponent(year)}&make=${encodeURIComponent(make)}&model=${encodeURIComponent(model)}`
    );
    const trims = toMenuArray(data.menuItem)
      .filter((item) => /^\d{1,8}$/.test(item.value))
      .map((item) => ({ id: item.value, label: item.text }));
    return setCached(cacheKey, trims, CATALOG_CACHE_TTL_MS);
  } catch {
    return [];
  }
}

function cleanStr(val: unknown): string | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed === 'Not Applicable' || trimmed === '-1' || trimmed === '0.0') {
    return undefined;
  }
  return trimmed;
}

function mapFuelEconomyToSpecs(raw: Record<string, unknown>, id: string): VehicleTechnicalSpecs {
  const cylinders = cleanStr(raw.cylinders);
  const displ = cleanStr(raw.displ);
  const engDscr = cleanStr(raw.eng_dscr);
  const atvType = cleanStr(raw.atvType);
  const tCharger = cleanStr(raw.tCharger);
  const sCharger = cleanStr(raw.sCharger);

  const forcedParts: string[] = [];
  if (tCharger === 'T') forcedParts.push('Turbocharged');
  if (sCharger === 'S') forcedParts.push('Supercharged');
  const forcedInduction = forcedParts.length > 0 ? forcedParts.join(' + ') : undefined;

  const engineParts: string[] = [];
  if (displ) engineParts.push(`${displ}L`);
  if (cylinders) engineParts.push(`${cylinders}-Cyl`);
  if (forcedInduction) engineParts.push(forcedInduction);
  if (engDscr) engineParts.push(`(${engDscr})`);
  else if (atvType) engineParts.push(atvType);

  const trimParts: string[] = [];
  if (engDscr) trimParts.push(engDscr);
  else if (atvType) trimParts.push(atvType);
  const drive = cleanStr(raw.drive);
  if (drive) trimParts.push(drive);

  return {
    source: 'fueleconomy',
    vehicleId: id,
    make: cleanStr(raw.make) || 'Unknown',
    model: cleanStr(raw.model) || 'Unknown',
    year: cleanStr(raw.year) || '',
    trim: trimParts.join(' · ') || undefined,
    bodyClass: cleanStr(raw.VClass),
    engine: engineParts.join(' ') || undefined,
    cylinders,
    displacementL: displ,
    transmission: cleanStr(raw.trany),
    driveType: drive,
    fuelType: cleanStr(raw.fuelType1) || cleanStr(raw.fuelType),
    cityMpg: cleanStr(raw.city08),
    highwayMpg: cleanStr(raw.highway08),
    combinedMpg: cleanStr(raw.comb08),
    co2Gpm: cleanStr(raw.co2),
    forcedInduction,
  };
}

export async function fetchVehicleSpecsById(id: string): Promise<VehicleTechnicalSpecs> {
  const cacheKey = `specs:${id}`;
  const cached = getCached<VehicleTechnicalSpecs>(cacheKey);
  if (cached) return cached;

  const raw = await fetchJsonSafe<Record<string, unknown>>(`${FUEL_ECONOMY_BASE}/${encodeURIComponent(id)}`);
  const specs = mapFuelEconomyToSpecs(raw, id);
  return setCached(cacheKey, specs, SPECS_CACHE_TTL_MS);
}

export async function decodeVinOnline(vin: string): Promise<{
  specs: VehicleTechnicalSpecs;
  warnings?: string;
}> {
  const cacheKey = `vin:${vin}`;
  const cached = getCached<{ specs: VehicleTechnicalSpecs; warnings?: string }>(cacheKey);
  if (cached) return cached;

  const nhtsaData = await fetchJsonSafe<{ Results?: Array<Record<string, unknown>> }>(
    `${NHTSA_VPIC_BASE}/DecodeVinValues/${encodeURIComponent(vin)}?format=json`
  );
  const row = nhtsaData.Results?.[0];
  if (!row) {
    throw new Error('پاسخی از سرویس رمزگشایی VIN دریافت نشد.');
  }

  const rawMake = cleanStr(row.Make);
  const rawModel = cleanStr(row.Model);
  const year = cleanStr(row.ModelYear) || '';

  if (!rawMake && !rawModel) {
    throw new Error('مشخصاتی برای این شماره شاسی (VIN) در پایگاه داده یافت نشد.');
  }

  const make = rawMake ? titleCaseMake(rawMake) : 'Unknown';
  const model = rawModel || 'Unknown';
  const cylinders = cleanStr(row.EngineCylinders);
  const displ = cleanStr(row.DisplacementL);
  const hp = cleanStr(row.EngineHP);
  const transStyle = cleanStr(row.TransmissionStyle);
  const transSpeeds = cleanStr(row.TransmissionSpeeds);
  const transmission =
    transStyle && transSpeeds
      ? `${transStyle} (${transSpeeds}-Speed)`
      : transStyle || (transSpeeds ? `${transSpeeds}-Speed` : undefined);
  const turbo = cleanStr(row.Turbo);

  const engineParts: string[] = [];
  if (displ) engineParts.push(`${Number(displ).toFixed(1)}L`);
  if (cylinders) engineParts.push(`${cylinders}-Cyl`);
  if (cleanStr(row.EngineConfiguration)) engineParts.push(cleanStr(row.EngineConfiguration)!);
  if (turbo && turbo.toLowerCase() === 'yes') engineParts.push('Turbocharged');

  let specs: VehicleTechnicalSpecs = {
    source: 'nhtsa',
    make,
    model,
    year,
    trim: cleanStr(row.Trim) || cleanStr(row.Series),
    bodyClass: cleanStr(row.BodyClass),
    engine: engineParts.join(' ') || cleanStr(row.EngineModel),
    cylinders,
    displacementL: displ ? Number(displ).toFixed(1) : undefined,
    horsepower: hp,
    transmission,
    driveType: cleanStr(row.DriveType),
    fuelType: cleanStr(row.FuelTypePrimary),
    doors: cleanStr(row.Doors),
    plantCountry: cleanStr(row.PlantCountry),
    manufacturer: cleanStr(row.Manufacturer),
    forcedInduction: turbo && turbo.toLowerCase() === 'yes' ? 'Turbocharged' : undefined,
  };

  // Best-effort EPA FuelEconomy enrichment for MPG, CO2 & transmission details
  if (year && isValidYear(year) && rawMake && rawModel) {
    try {
      const trims = await fetchVehicleTrims(year, make, model);
      if (trims.length > 0) {
        const epaSpecs = await fetchVehicleSpecsById(trims[0].id);
        specs = {
          ...epaSpecs,
          ...Object.fromEntries(Object.entries(specs).filter(([, v]) => v !== undefined)),
          source: 'nhtsa',
          vehicleId: epaSpecs.vehicleId,
          transmission: specs.transmission || epaSpecs.transmission,
          cityMpg: epaSpecs.cityMpg,
          highwayMpg: epaSpecs.highwayMpg,
          combinedMpg: epaSpecs.combinedMpg,
          co2Gpm: epaSpecs.co2Gpm,
        };
      }
    } catch {
      // NHTSA VIN data is already complete enough
    }
  }

  const errorCode = cleanStr(row.ErrorCode);
  const warnings =
    errorCode && !errorCode.startsWith('0') ? cleanStr(row.AdditionalErrorText) || cleanStr(row.ErrorText) : undefined;

  return setCached(cacheKey, { specs, warnings }, SPECS_CACHE_TTL_MS);
}

const ALLOWED_SPEC_SOURCES = new Set(['fueleconomy', 'nhtsa', 'manual']);

function pickSafeSpecStr(val: unknown, maxLen = 120): string | undefined {
  if (typeof val !== 'string') return undefined;
  const cleaned = val.replace(/[\u0000-\u001F<>]/g, '').trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, maxLen);
}

export function sanitizeVehicleSpecs(raw: unknown): VehicleTechnicalSpecs | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const make = pickSafeSpecStr(obj.make, 80);
  const model = pickSafeSpecStr(obj.model, 100);
  const year = pickSafeSpecStr(obj.year, 10) || '';
  if (!make || !model) return null;

  const rawSource = typeof obj.source === 'string' ? obj.source : 'manual';
  const source: VehicleTechnicalSpecs['source'] = ALLOWED_SPEC_SOURCES.has(rawSource)
    ? (rawSource as VehicleTechnicalSpecs['source'])
    : 'manual';

  const result: VehicleTechnicalSpecs = {
    source,
    make,
    model,
    year,
  };

  const optionalKeys: Array<keyof Omit<VehicleTechnicalSpecs, 'source' | 'make' | 'model' | 'year'>> = [
    'vehicleId',
    'trim',
    'bodyClass',
    'engine',
    'cylinders',
    'displacementL',
    'horsepower',
    'transmission',
    'driveType',
    'fuelType',
    'cityMpg',
    'highwayMpg',
    'combinedMpg',
    'co2Gpm',
    'doors',
    'plantCountry',
    'manufacturer',
    'forcedInduction',
  ];

  for (const key of optionalKeys) {
    const val = pickSafeSpecStr(obj[key], 120);
    if (val) {
      result[key] = val;
    }
  }

  return result;
}

export interface VehiclePhotoResult {
  url: string;
  fullUrl: string;
  title: string;
  width: number;
  height: number;
}

const EXCLUDED_PHOTO_KEYWORDS =
  /(logo|emblem|badge|wordmark|flag|map|diagram|chart|signature|icon|interior|dashboard|cockpit|wheel_center|brochure|spec_sheet|\.svg)/i;

async function queryWikimediaVehiclePhotos(query: string): Promise<VehiclePhotoResult[]> {
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(query)}` +
    `&gsrnamespace=6&gsrlimit=14&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=960&format=json&origin=*`;

  const data = await fetchJsonSafe<{
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          imageinfo?: Array<{
            thumburl?: string;
            url?: string;
            mime?: string;
            width?: number;
            height?: number;
          }>;
        }
      >;
    };
  }>(url);

  const pages = Object.values(data?.query?.pages ?? {});
  const results: VehiclePhotoResult[] = [];
  const seen = new Set<string>();

  for (const page of pages) {
    const rawTitle = typeof page.title === 'string' ? page.title.replace(/^File:/i, '').replace(/\.[^.]+$/, '') : '';
    const info = page.imageinfo?.[0];
    if (!info) continue;
    if (!info.mime || !/^image\/(jpeg|png|webp)$/.test(info.mime)) continue;
    const width = Number(info.width ?? 0);
    const height = Number(info.height ?? 0);
    if (width < 500 || height < 300) continue;
    const ratio = width / height;
    if (ratio < 1.1 || ratio > 2.6) continue;

    const imgUrl = info.thumburl || info.url || '';
    const fullUrl = info.url || imgUrl;
    if (!imgUrl || !imgUrl.startsWith('https://')) continue;
    if (EXCLUDED_PHOTO_KEYWORDS.test(rawTitle) || EXCLUDED_PHOTO_KEYWORDS.test(imgUrl)) continue;
    if (seen.has(imgUrl)) continue;
    seen.add(imgUrl);

    results.push({
      url: imgUrl,
      fullUrl,
      title: rawTitle.replace(/_/g, ' ').slice(0, 90),
      width,
      height,
    });
    if (results.length >= 8) break;
  }

  return results;
}

export async function fetchVehiclePhotos(params: {
  make?: string;
  model?: string;
  year?: string;
  query?: string;
}): Promise<VehiclePhotoResult[]> {
  const cleanQ = params.query ? cleanCatalogParam(params.query) : null;
  const cleanMake = params.make ? cleanCatalogParam(params.make) : null;
  const cleanModel = params.model ? cleanCatalogParam(params.model) : null;
  const cleanYear = params.year && isValidYear(params.year) ? params.year : '';

  const candidates: string[] = [];
  if (cleanQ) {
    candidates.push(cleanQ);
  } else if (cleanMake && cleanModel) {
    if (cleanYear) candidates.push(`${cleanMake} ${cleanModel} ${cleanYear}`);
    candidates.push(`${cleanMake} ${cleanModel}`);
    candidates.push(cleanMake);
  } else if (cleanMake) {
    candidates.push(`${cleanMake} automobile`);
  }

  if (candidates.length === 0) return [];

  const cacheKey = `photos:${candidates[0].toLowerCase()}`;
  const cached = getCached<VehiclePhotoResult[]>(cacheKey);
  if (cached) return cached;

  const collected: VehiclePhotoResult[] = [];
  const seenUrls = new Set<string>();

  for (const candidate of candidates) {
    try {
      const batch = await queryWikimediaVehiclePhotos(candidate);
      for (const item of batch) {
        if (!seenUrls.has(item.url)) {
          seenUrls.add(item.url);
          collected.push(item);
        }
        if (collected.length >= 8) break;
      }
      if (collected.length >= 4) break;
    } catch {
      // Try next fallback query
    }
  }

  if (collected.length > 0) {
    return setCached(cacheKey, collected, CATALOG_CACHE_TTL_MS);
  }
  return [];
}

