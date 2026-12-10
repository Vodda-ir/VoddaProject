// Base path support: روی مسیر (مثل /import) همهٔ تماس‌های API باید پیشوند مسیر داشته باشند.
// روی دامنهٔ اختصاصی BASE_URL «/» است و پیشوند خالی می‌ماند.
const RAW_BASE: string = import.meta.env.BASE_URL ?? '/';
const API_BASE = RAW_BASE === '/' ? '' : RAW_BASE.replace(/\/+$/, '');
const withBase = (path: string): string => (path.startsWith('/') ? `${API_BASE}${path}` : path);

let memoryAuthToken: string | null = null;

export function setMemoryAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getMemoryAuthToken(): string | null {
  return memoryAuthToken;
}

export class ApiError extends Error {
  status: number;
  needsAdminClaim?: boolean;

  constructor(message: string, status: number, needsAdminClaim?: boolean) {
    super(message);
    this.status = status;
    this.needsAdminClaim = needsAdminClaim;
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers ?? {});
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }

  const res = await fetch(withBase(path), {
    ...options,
    credentials: 'include',
    headers,
  });

  const contentType = res.headers.get('content-type') ?? '';
  if (!res.ok) {
    let message = 'خطا در ارتباط با سرور';
    let needsAdminClaim = false;
    if (contentType.includes('application/json')) {
      const errBody = (await res.json()) as { error?: string; needsAdminClaim?: boolean };
      if (errBody.error) message = errBody.error;
      if (errBody.needsAdminClaim) needsAdminClaim = true;
    }
    throw new ApiError(message, res.status, needsAdminClaim);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export async function downloadAuthenticatedBlob(path: string, fallbackFilename: string): Promise<void> {
  const headers = new Headers({
    'X-Requested-With': 'XMLHttpRequest',
  });
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }

  const res = await fetch(withBase(path), {
    credentials: 'include',
    headers,
  });

  if (!res.ok) {
    throw new Error('خطا در دریافت فایل از سرور');
  }

  const disposition = res.headers.get('Content-Disposition') ?? '';
  let filename = fallbackFilename;
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      filename = decodeURIComponent(utf8Match[1]);
    } catch {
      // Keep fallback
    }
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface VehicleMakeOption {
  name: string;
  source: 'fueleconomy' | 'nhtsa';
}

export interface VehicleModelOption {
  name: string;
  hasEpaSpecs: boolean;
}

export interface VehicleTrimOption {
  id: string;
  label: string;
}

export function fetchVehicleYears(): Promise<{ years: string[] }> {
  return apiFetch('/api/vehicles/years');
}

export function fetchVehicleMakes(year: string): Promise<{ makes: VehicleMakeOption[] }> {
  return apiFetch(`/api/vehicles/makes?year=${encodeURIComponent(year)}`);
}

export function fetchVehicleModels(
  year: string,
  make: string
): Promise<{ models: VehicleModelOption[] }> {
  return apiFetch(
    `/api/vehicles/models?year=${encodeURIComponent(year)}&make=${encodeURIComponent(make)}`
  );
}

export function fetchVehicleTrims(
  year: string,
  make: string,
  model: string
): Promise<{ trims: VehicleTrimOption[] }> {
  return apiFetch(
    `/api/vehicles/trims?year=${encodeURIComponent(year)}&make=${encodeURIComponent(make)}&model=${encodeURIComponent(model)}`
  );
}

export function fetchVehicleSpecs(
  vehicleId: string
): Promise<{ specs: import('../types').VehicleTechnicalSpecs }> {
  return apiFetch(`/api/vehicles/specs/${encodeURIComponent(vehicleId)}`);
}

export function decodeVehicleVin(vin: string): Promise<{
  specs: import('../types').VehicleTechnicalSpecs;
  warnings?: string;
}> {
  return apiFetch(`/api/vehicles/decode-vin/${encodeURIComponent(vin)}`);
}

export interface VehiclePhotoItem {
  url: string;
  fullUrl: string;
  title: string;
  width: number;
  height: number;
}

export function fetchVehiclePhotos(params: {
  make?: string;
  model?: string;
  year?: string;
  q?: string;
}): Promise<{ photos: VehiclePhotoItem[] }> {
  const qs = new URLSearchParams();
  if (params.make) qs.set('make', params.make);
  if (params.model) qs.set('model', params.model);
  if (params.year) qs.set('year', params.year);
  if (params.q) qs.set('q', params.q);
  return apiFetch(`/api/vehicles/photos?${qs.toString()}`);
}


