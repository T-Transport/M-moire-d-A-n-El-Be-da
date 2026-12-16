import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Loader2,
  Radio,
  ShieldAlert,
  Square,
} from 'lucide-react';
import { useI18n } from '../lib/i18n';

export interface GpsCalibrationSnapshot {
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  isCalibrating: boolean;
  elapsedSeconds: number;
  forcedOverride: boolean;
  positionValidated: boolean;
  canSubmit: boolean;
}

interface GpsCalibrationPanelProps {
  autoStart?: boolean;
  active?: boolean;
  onPositionUpdate: (coords: {
    latitude: number;
    longitude: number;
    accuracy: number;
  }) => void;
  onConfirmPosition?: (coords: {
    latitude: number;
    longitude: number;
    accuracy: number;
    forcedOverride: boolean;
  }) => void;
  onSnapshotChange?: (snapshot: GpsCalibrationSnapshot) => void;
  confirmLabel?: string;
  compact?: boolean;
}

export const GpsCalibrationPanel: React.FC<GpsCalibrationPanelProps> = ({
  autoStart = false,
  active = true,
  onPositionUpdate,
  onConfirmPosition,
  onSnapshotChange,
  confirmLabel,
  compact = false,
}) => {
  const { t } = useI18n();
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [forcedOverride, setForcedOverride] = useState(false);
  const [positionValidated, setPositionValidated] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const onSnapshotChangeRef = useRef(onSnapshotChange);
  onSnapshotChangeRef.current = onSnapshotChange;

  const stopCalibration = () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsCalibrating(false);
  };

  const handleCancelCalibration = () => {
    stopCalibration();
    setLatitude(null);
    setLongitude(null);
    setAccuracy(null);
    setElapsedSeconds(0);
    setForcedOverride(false);
    setPositionValidated(false);
    setGpsError(null);
  };

  const startCalibration = () => {
    if (!('geolocation' in navigator)) {
      setGpsError(t('gpsUnavailable'));
      return;
    }

    stopCalibration();
    setGpsError(null);
    setPositionValidated(false);
    setForcedOverride(false);
    setElapsedSeconds(0);
    startedAtRef.current = Date.now();
    setIsCalibrating(true);

    timerRef.current = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 1000);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.round(pos.coords.accuracy * 10) / 10;
        setLatitude(lat);
        setLongitude(lng);
        setAccuracy(acc);
        setGpsError(null);
        onPositionUpdate({ latitude: lat, longitude: lng, accuracy: acc });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(t('gpsPermissionDenied'));
          stopCalibration();
        } else {
          setGpsError(t('gpsErrorRetry'));
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 15000,
      },
    );
  };

  useEffect(() => {
    if (autoStart && active) {
      startCalibration();
    }
    const handlePageHide = () => {
      stopCalibration();
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!active || positionValidated) {
      stopCalibration();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, positionValidated]);

  const isOptimal = accuracy !== null && accuracy <= 5;
  const isStabilizing = accuracy !== null && accuracy > 5 && accuracy <= 10;
  const isWeak = accuracy !== null && accuracy > 10;
  const canForceOverride =
    accuracy !== null && accuracy > 5 && accuracy <= 12 && elapsedSeconds >= 15;
  const canConfirm =
    accuracy !== null &&
    latitude !== null &&
    longitude !== null &&
    (isOptimal || (canForceOverride && forcedOverride));

  // Keep parent form informed of whether GPS calibration currently blocks submission
  const canSubmit =
    !isCalibrating && accuracy === null
      ? true // manual map placement mode without active GPS calibration
      : canConfirm || positionValidated;

  useEffect(() => {
    onSnapshotChangeRef.current?.({
      latitude,
      longitude,
      accuracy,
      isCalibrating,
      elapsedSeconds,
      forcedOverride,
      positionValidated,
      canSubmit,
    });
  }, [
    latitude,
    longitude,
    accuracy,
    isCalibrating,
    elapsedSeconds,
    forcedOverride,
    positionValidated,
    canSubmit,
  ]);

  const gaugePercent =
    accuracy === null
      ? 12
      : Math.max(12, Math.min(100, Math.round((5 / Math.max(5, accuracy)) * 100)));

  return (
    <div
      className={`rounded border border-[#D5D1C8] bg-[#FAF8F4] ${
        compact ? 'p-3 space-y-2.5' : 'p-3.5 space-y-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!isCalibrating ? (
          <button
            type="button"
            onClick={startCalibration}
            className="min-h-[42px] px-3.5 py-2 rounded bg-[#1B4332] hover:bg-[#143326] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Crosshair className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('gpsCalibrateBtn')}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleCancelCalibration}
            className="min-h-[40px] px-3 py-1.5 rounded border border-[#D5D1C8] bg-white hover:bg-[#F3EFE6] text-[#1C1B19] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 text-[#8B2626]" aria-hidden="true" />
            <span>{t('gpsCalibratingStopBtn')}</span>
          </button>
        )}

        {accuracy !== null && (
          <div className="text-xs font-mono tabular-nums font-semibold px-2.5 py-1 rounded border border-[#D5D1C8] bg-white text-[#1C1B19]">
            ± {accuracy.toFixed(1)} m · {elapsedSeconds}s
          </div>
        )}
      </div>

      {/* Live 3-state accuracy gauge */}
      {(isCalibrating || accuracy !== null) && (
        <div
          className={`rounded border p-2.5 space-y-2 transition-colors ${
            isOptimal
              ? 'border-[#86EFAC] bg-[#F0FDF4] text-[#166534]'
              : isStabilizing
                ? 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]'
                : isWeak
                  ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]'
                  : 'border-[#D5D1C8] bg-white text-[#3F3D39]'
          }`}
        >
          <div className="flex items-start gap-2 text-xs font-medium leading-relaxed">
            {accuracy === null ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0 mt-0.5" aria-hidden="true" />
            ) : isOptimal ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#15803D]" aria-hidden="true" />
            ) : isStabilizing ? (
              <Radio className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" aria-hidden="true" />
            )}

            <span>
              {accuracy === null
                ? t('gpsWaitingFix')
                : isOptimal
                  ? t('gpsOptimalReached').replace('{accuracy}', accuracy.toFixed(1))
                  : isStabilizing
                    ? `${t('gpsStabilizing')} (±${accuracy.toFixed(1)} m)`
                    : `${t('gpsWeakSignal')} (±${accuracy.toFixed(1)} m)`}
            </span>
          </div>

          <div className="w-full h-2 rounded bg-black/10 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                isOptimal
                  ? 'bg-[#16A34A]'
                  : isStabilizing
                    ? 'bg-[#D97706]'
                    : isWeak
                      ? 'bg-[#DC2626]'
                      : 'bg-[#6B7280]'
              }`}
              style={{ width: `${gaugePercent}%` }}
            />
          </div>

          {/* Discreet override checkbox ONLY when 5m < accuracy <= 12m after 15s wait */}
          {canForceOverride && (
            <label className="flex items-start gap-2 pt-1 text-[11px] text-[#78350F] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={forcedOverride}
                onChange={(e) => setForcedOverride(e.target.checked)}
                className="mt-0.5 rounded border-[#D97706] text-[#D97706] focus:ring-[#D97706]"
              />
              <span className="inline-flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-[#D97706]" aria-hidden="true" />
                {t('gpsForceOverrideLabel')}
              </span>
            </label>
          )}

          {/* Validation button blocked until accuracy <= 5m or authorized 15s override */}
          <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => {
                if (!canConfirm || latitude === null || longitude === null || accuracy === null) {
                  return;
                }
                setPositionValidated(true);
                stopCalibration();
                onConfirmPosition?.({
                  latitude,
                  longitude,
                  accuracy,
                  forcedOverride,
                });
              }}
              className={`min-h-[42px] px-3.5 py-2 rounded text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                canConfirm
                  ? 'bg-[#15803D] hover:bg-[#166534] text-white cursor-pointer'
                  : 'bg-[#E5E0D5] text-[#78756E] cursor-not-allowed'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{confirmLabel ?? t('gpsValidatePosBtn')}</span>
            </button>

            {!canConfirm && (
              <span className="text-[11px] opacity-90">{t('gpsBlockedHint')}</span>
            )}
          </div>
        </div>
      )}

      {gpsError && (
        <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded px-2.5 py-1.5">
          {gpsError}
        </p>
      )}
    </div>
  );
};
