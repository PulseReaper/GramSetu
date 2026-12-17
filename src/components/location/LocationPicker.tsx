import { useEffect, useState } from "react";
import { RotateCw } from "lucide-react";
import type { LocationOption } from "@contracts/api";
import { useUiStore } from "../../store/ui";
import { getVisibleLocationLevels, useLocationChildren, type LocationLevel, type LocationQueryStatus, type LocationSelection } from "../../modules/auth/locations";
import { Field } from "../ui";

export type { LocationQueryStatus, LocationSelection } from "../../modules/auth/locations";

interface LocationPickerProps {
  value: LocationSelection;
  onChange: (value: LocationSelection) => void;
  deepestLevel?: LocationLevel;
  disabled?: boolean;
  onStatusChange?: (status: LocationQueryStatus) => void;
}

const levels = ["district", "block", "gp", "village"] as const;
const labels = { district: "District", block: "Block", gp: "Gram Panchayat", village: "Village" } as const;

export function LocationPicker({ value, onChange, deepestLevel = "village", disabled = false, onStatusChange }: LocationPickerProps) {
  const language = useUiStore((state) => state.language);
  const [searches, setSearches] = useState<Record<string, string>>({});
  const visibleLevels = getVisibleLocationLevels(value, deepestLevel);
  const activeLevel = visibleLevels.at(-1);

  const selectLocation = (level: LocationLevel, code: string) => {
    const next = { ...value, [`${level}Code`]: code } as LocationSelection;
    if (level === "district") return onChange({ districtCode: code });
    if (level === "block") return onChange({ districtCode: value.districtCode, blockCode: code });
    if (level === "gp") return onChange({ districtCode: value.districtCode, blockCode: value.blockCode, gpCode: code });
    return onChange({ ...next, villageCode: code });
  };

  return (
    <div className="location-picker">
      {visibleLevels.map((level, index) => {
        const parentCode = level === "district" ? undefined : value[`${levels[index - 1]}Code` as keyof LocationSelection];
        const code = value[`${level}Code` as keyof LocationSelection];
        return (
          <LocationSelect
            key={`${level}-${parentCode ?? "root"}`}
            level={level}
            label={labels[level]}
            parentCode={parentCode}
            value={code}
            search={searches[level] ?? ""}
            onSearch={(search) => setSearches((current) => ({ ...current, [level]: search }))}
            onSelect={(selected) => selectLocation(level, selected)}
            onStatusChange={level === activeLevel ? onStatusChange : undefined}
            language={language}
            disabled={disabled || (level !== "district" && !parentCode)}
          />
        );
      })}
    </div>
  );
}

function LocationSelect(props: {
  level: LocationLevel;
  label: string;
  parentCode?: string;
  value?: string;
  search: string;
  onSearch: (value: string) => void;
  onSelect: (value: string) => void;
  onStatusChange?: (status: LocationQueryStatus) => void;
  language: string;
  disabled: boolean;
}) {
  const query = useLocationChildren(props.level, props.parentCode, props.search);
  const { onStatusChange } = props;
  const options = query.data?.items ?? [];
  const optionName = (option: LocationOption) => props.language === "or" && option.nameOr ? option.nameOr : option.nameEn;

  useEffect(() => {
    onStatusChange?.({ loading: query.isFetching, unavailable: query.isError });
  }, [onStatusChange, query.isError, query.isFetching]);

  const placeholder = query.isError
    ? "Locations unavailable"
    : query.isFetching
      ? "Loading locations…"
      : options.length === 0 && props.search
        ? "No matching locations"
        : `Select ${props.label.toLowerCase()}`;

  return (
    <Field label={props.label} hint={query.data?.nextCursor && !query.isError ? "More results are available; type to narrow the search." : undefined}>
      <div className="location-select-stack">
        <input
          value={props.search}
          onChange={(event) => props.onSearch(event.target.value)}
          placeholder={`Search ${props.label.toLowerCase()} names`}
          aria-label={`Search ${props.label}`}
          disabled={props.disabled}
        />
        <select
          value={props.value ?? ""}
          onChange={(event) => props.onSelect(event.target.value)}
          disabled={props.disabled || query.isFetching || query.isError}
          required
          aria-label={props.label}
        >
          <option value="" disabled>{placeholder}</option>
          {props.value && !options.some((option) => option.code === props.value) ? <option value={props.value}>Current selection · LGD {props.value}</option> : null}
          {options.map((option) => <option key={option.code} value={option.code}>{optionName(option)} · LGD {option.code}</option>)}
        </select>
        {query.isError ? (
          <div className="location-load-error" role="alert">
            <span>The location service is unavailable. Check the connection and retry.</span>
            <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching} aria-label={`Retry ${props.label.toLowerCase()} locations`}>
              <RotateCw size={13} aria-hidden="true" className={query.isFetching ? "animate-spin" : undefined} />
              {query.isFetching ? "Retrying…" : "Retry"}
            </button>
          </div>
        ) : null}
      </div>
    </Field>
  );
}
