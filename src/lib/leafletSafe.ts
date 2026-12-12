import L from 'leaflet';

export function isValidLatLng(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function hasVisibleMapSize(map: L.Map | null | undefined): boolean {
  if (!map) return false;
  try {
    const size = map.getSize();
    if (size && Number.isFinite(size.x) && Number.isFinite(size.y) && size.x > 0 && size.y > 0) {
      return true;
    }
    map.invalidateSize({ animate: false, pan: false });
    const updated = map.getSize();
    return Boolean(
      updated &&
        Number.isFinite(updated.x) &&
        Number.isFinite(updated.y) &&
        updated.x > 0 &&
        updated.y > 0,
    );
  } catch {
    return false;
  }
}

export function safeFlyTo(
  map: L.Map | null | undefined,
  center: [number, number],
  zoom: number,
  options?: L.ZoomPanOptions,
): boolean {
  const [lat, lng] = center;
  if (!map || !isValidLatLng(lat, lng) || !Number.isFinite(zoom)) {
    return false;
  }

  if (!hasVisibleMapSize(map)) {
    try {
      map.setView([lat, lng], zoom, { animate: false });
    } catch {
      // Ignore view update while map container is unmounted or zero-sized
    }
    return false;
  }

  try {
    const cur = map.getCenter();
    const curZoom = map.getZoom();
    if (!cur || !isValidLatLng(cur.lat, cur.lng) || !Number.isFinite(curZoom)) {
      map.setView([lat, lng], zoom, { animate: false });
      return true;
    }
    map.flyTo([lat, lng], zoom, options);
    return true;
  } catch {
    try {
      map.setView([lat, lng], zoom, { animate: false });
    } catch {
      // Ignore fallback error
    }
    return false;
  }
}

export function safeFitBounds(
  map: L.Map | null | undefined,
  bounds: L.LatLngBounds,
  options?: L.FitBoundsOptions,
): boolean {
  if (!map || !bounds || !bounds.isValid()) return false;
  const ne = bounds.getNorthEast();
  const sw = bounds.getSouthWest();
  if (!isValidLatLng(ne.lat, ne.lng) || !isValidLatLng(sw.lat, sw.lng)) {
    return false;
  }

  if (!hasVisibleMapSize(map)) {
    try {
      const center = bounds.getCenter();
      if (isValidLatLng(center.lat, center.lng)) {
        map.setView(center, options?.maxZoom ?? 17, { animate: false });
      }
    } catch {
      // Ignore view update while container is hidden
    }
    return false;
  }

  try {
    map.fitBounds(bounds, options);
    return true;
  } catch {
    try {
      const center = bounds.getCenter();
      if (isValidLatLng(center.lat, center.lng)) {
        map.setView(center, options?.maxZoom ?? 17, { animate: false });
      }
    } catch {
      // Ignore fallback error
    }
    return false;
  }
}

export function safePanTo(
  map: L.Map | null | undefined,
  center: [number, number],
  options?: L.PanOptions,
): boolean {
  const [lat, lng] = center;
  if (!map || !isValidLatLng(lat, lng)) return false;

  if (!hasVisibleMapSize(map)) {
    try {
      const z = map.getZoom();
      map.setView([lat, lng], Number.isFinite(z) ? z : 17, { animate: false });
    } catch {
      // Ignore view update while hidden
    }
    return false;
  }

  try {
    map.panTo([lat, lng], options);
    return true;
  } catch {
    try {
      const z = map.getZoom();
      map.setView([lat, lng], Number.isFinite(z) ? z : 17, { animate: false });
    } catch {
      // Ignore fallback error
    }
    return false;
  }
}
