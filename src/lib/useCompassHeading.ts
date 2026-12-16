import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeAngle360 } from './geo.ts';

export type CompassHeadingSource = 'magnetic' | 'gps' | 'none';

export interface CompassHeadingState {
  headingDeg: number | null;
  source: CompassHeadingSource;
  needsIosPermission: boolean;
  permissionDenied: boolean;
  requestPermission: () => Promise<boolean>;
}

interface DeviceOrientationEventExtended extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
}

interface DeviceOrientationConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

function getScreenOrientationAngle(): number {
  if (typeof window === 'undefined') return 0;
  if (typeof window.screen?.orientation?.angle === 'number') {
    return window.screen.orientation.angle;
  }
  const legacyOrientation = (window as Window & { orientation?: number }).orientation;
  return typeof legacyOrientation === 'number' ? legacyOrientation : 0;
}

function extractCompassHeading(event: DeviceOrientationEventExtended): {
  heading: number | null;
  isAbsolute: boolean;
} {
  const screenAngle = getScreenOrientationAngle();

  if (
    typeof event.webkitCompassHeading === 'number' &&
    Number.isFinite(event.webkitCompassHeading) &&
    event.webkitCompassHeading >= 0
  ) {
    return {
      heading: normalizeAngle360(event.webkitCompassHeading + screenAngle),
      isAbsolute: true,
    };
  }

  if (typeof event.alpha === 'number' && Number.isFinite(event.alpha)) {
    const rawClockwise = 360 - event.alpha + screenAngle;
    return {
      heading: normalizeAngle360(rawClockwise),
      isAbsolute: event.absolute === true || event.type === 'deviceorientationabsolute',
    };
  }

  return { heading: null, isAbsolute: false };
}

function supportsIosPermissionApi(): boolean {
  if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
    return false;
  }
  const ctor = DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPermission;
  return typeof ctor.requestPermission === 'function';
}

export function useCompassHeading(
  active: boolean,
  gpsHeading?: number | null,
  gpsSpeed?: number | null,
): CompassHeadingState {
  const [magneticHeading, setMagneticHeading] = useState<number | null>(null);
  const [iosGranted, setIosGranted] = useState<boolean>(() => !supportsIosPermissionApi());
  const [permissionDenied, setPermissionDenied] = useState(false);

  const smoothedHeadingRef = useRef<number | null>(null);
  const receivedAbsoluteRef = useRef<boolean>(false);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      return false;
    }
    const ctor = DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPermission;
    if (typeof ctor.requestPermission !== 'function') {
      setIosGranted(true);
      setPermissionDenied(false);
      return true;
    }
    try {
      const result = await ctor.requestPermission();
      if (result === 'granted') {
        setIosGranted(true);
        setPermissionDenied(false);
        return true;
      }
      setPermissionDenied(true);
      return false;
    } catch {
      setPermissionDenied(true);
      return false;
    }
  }, []);

  useEffect(() => {
    if (!active || !iosGranted || typeof window === 'undefined') {
      smoothedHeadingRef.current = null;
      receivedAbsoluteRef.current = false;
      setMagneticHeading(null);
      return;
    }

    if (typeof DeviceOrientationEvent === 'undefined') {
      return;
    }

    const handleOrientation = (evt: Event) => {
      const event = evt as DeviceOrientationEventExtended;
      const { heading, isAbsolute } = extractCompassHeading(event);
      if (heading === null) return;

      if (event.type === 'deviceorientationabsolute' || isAbsolute) {
        receivedAbsoluteRef.current = true;
      } else if (receivedAbsoluteRef.current) {
        // Ignore relative updates once true absolute magnetic north updates arrive
        return;
      }

      const prev = smoothedHeadingRef.current;
      let nextSmoothed = heading;
      if (prev !== null) {
        const shortestDelta = ((heading - prev + 540) % 360) - 180;
        nextSmoothed = normalizeAngle360(prev + 0.28 * shortestDelta);
      }
      smoothedHeadingRef.current = nextSmoothed;
      setMagneticHeading(Math.round(nextSmoothed));
    };

    window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    window.addEventListener('deviceorientation', handleOrientation, true);

    return () => {
      window.removeEventListener('deviceorientationabsolute', handleOrientation, true);
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, [active, iosGranted]);

  const hasValidGpsHeading =
    typeof gpsHeading === 'number' && Number.isFinite(gpsHeading) && gpsHeading >= 0;
  const isMovingWithGps =
    hasValidGpsHeading && typeof gpsSpeed === 'number' && Number.isFinite(gpsSpeed) && gpsSpeed >= 0.8;

  let headingDeg: number | null = null;
  let source: CompassHeadingSource = 'none';

  if (active) {
    if (isMovingWithGps) {
      headingDeg = normalizeAngle360(gpsHeading!);
      source = 'gps';
    } else if (magneticHeading !== null) {
      headingDeg = magneticHeading;
      source = 'magnetic';
    } else if (hasValidGpsHeading && (gpsSpeed === null || gpsSpeed === undefined || gpsSpeed >= 0.3)) {
      headingDeg = normalizeAngle360(gpsHeading!);
      source = 'gps';
    }
  }

  const needsIosPermission =
    active && supportsIosPermissionApi() && !iosGranted && !permissionDenied && magneticHeading === null;

  return {
    headingDeg,
    source,
    needsIosPermission,
    permissionDenied,
    requestPermission,
  };
}
