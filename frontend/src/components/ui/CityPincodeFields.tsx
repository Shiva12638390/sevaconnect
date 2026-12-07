import React, { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { FieldLabelWithCounter } from "@/components/ui/FieldMeta";
import { Label } from "@/components/ui/label";
import {
  geocodePincode,
  resolvePincodeCitySync,
  verifyAndSuggestCity
} from "@/lib/locationSearch";
import { INDIAN_PINCODE_REGEX, VALIDATION_LIMITS } from "@/lib/validation";

export function CityPincodeFields({
  cityId,
  pincodeId,
  city,
  pincode,
  cityError,
  pincodeError,
  requiredCity = false,
  onCityChange,
  onPincodeChange,
  onCityBlur,
  onPincodeBlur,
  onCoordsResolved
}: {
  cityId: string;
  pincodeId: string;
  city: string;
  pincode: string;
  cityError?: string;
  pincodeError?: string;
  requiredCity?: boolean;
  onCityChange: (val: string) => void;
  onPincodeChange: (val: string) => void;
  onCityBlur?: () => void;
  onPincodeBlur?: () => void;
  onCoordsResolved?: (lat: number, lng: number) => void;
}) {
  const [lookingUpPin, setLookingUpPin] = useState(false);

  const suggestion = useMemo(() => verifyAndSuggestCity(city, pincode), [city, pincode]);

  const handlePincodeInput = async (nextPin: string) => {
    const cleanedPin = nextPin.replace(/\s+/g, "").slice(0, 6);
    onPincodeChange(cleanedPin);

    if (!INDIAN_PINCODE_REGEX.test(cleanedPin)) return;

    const syncMatch = resolvePincodeCitySync(cleanedPin);
    if (syncMatch) {
      if (!city.trim() || syncMatch.exact) {
        onCityChange(syncMatch.city);
      }
      onCoordsResolved?.(syncMatch.lat, syncMatch.lng);
      return;
    }

    setLookingUpPin(true);
    try {
      const geo = await geocodePincode(cleanedPin);
      if (geo.city && !city.trim()) {
        onCityChange(geo.city);
      }
      onCoordsResolved?.(geo.lat, geo.lng);
    } catch {
      // Allow manual city entry if offline lookup is unavailable for uncommon rural pincodes
    } finally {
      setLookingUpPin(false);
    }
  };

  return (
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <div className="min-w-0">
        <FieldLabelWithCounter
          htmlFor={cityId}
          label="City"
          requiredMark={requiredCity}
          current={city.trim().length}
          max={VALIDATION_LIMITS.cityMax}
        />
        <Input
          id={cityId}
          autoComplete="address-level2"
          maxLength={VALIDATION_LIMITS.cityMax}
          error={Boolean(cityError)}
          value={city}
          onChange={(e) => onCityChange(e.target.value)}
          onBlur={onCityBlur}
          placeholder="Bengaluru"
        />
        {cityError && (
          <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">{cityError}</p>
        )}
        {suggestion && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-teal-800 dark:text-teal-200">
            <Sparkles className="h-3 w-3 shrink-0 text-ember-600 dark:text-ember-400" aria-hidden="true" />
            <span>{suggestion.message}</span>
            <button
              type="button"
              onClick={() => {
                onCityChange(suggestion.suggestedCity);
                const resolved = resolvePincodeCitySync(pincode);
                if (resolved) onCoordsResolved?.(resolved.lat, resolved.lng);
              }}
              className="rounded-full border border-teal-700 bg-teal-50 px-2.5 py-0.5 font-semibold text-teal-900 transition hover:bg-teal-100 dark:border-teal-500 dark:bg-teal-950 dark:text-teal-100"
            >
              Use {suggestion.suggestedCity}
            </button>
          </div>
        )}
      </div>

      <div className="min-w-0">
        <Label htmlFor={pincodeId}>
          Pincode (6 digits) {lookingUpPin ? "· Looking up…" : ""}
        </Label>
        <Input
          id={pincodeId}
          inputMode="numeric"
          autoComplete="postal-code"
          spellCheck={false}
          maxLength={6}
          error={Boolean(pincodeError)}
          value={pincode}
          onChange={(e) => void handlePincodeInput(e.target.value)}
          onBlur={onPincodeBlur}
          placeholder="560001"
        />
        {pincodeError && (
          <p className="mt-1 text-[11px] font-medium text-destructive [overflow-wrap:anywhere]">{pincodeError}</p>
        )}
      </div>
    </div>
  );
}
