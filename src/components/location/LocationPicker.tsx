import { useState } from "react";
import type { LocationOption } from "@contracts/api";
import { useUiStore } from "../../store/ui";
import { useLocationChildren } from "../../modules/auth/locations";
import { Field } from "../ui";

export interface LocationSelection {
  districtCode?: string;
  blockCode?: string;
  gpCode?: string;
  villageCode?: string;
}

interface LocationPickerProps {
  value: LocationSelection;
  onChange: (value: LocationSelection) => void;
  deepestLevel?: "district" | "block" | "gp" | "village";
  disabled?: boolean;
}

const levels = ["district", "block", "gp", "village"] as const;
const labels = { district: "District", block: "Block", gp: "Gram Panchayat", village: "Village" } as const;

export function LocationPicker({ value, onChange, deepestLevel = "village", disabled = false }: LocationPickerProps) {
  const language = useUiStore((state) => state.language);
  const [searches, setSearches] = useState<Record<string, string>>({});
  const deepestIndex = levels.indexOf(deepestLevel);

  const selectLocation = (level: typeof levels[number], code: string) => {
    const next = { ...value, [`${level}Code`]: code } as LocationSelection;
    if (level === "district") return onChange({ districtCode: code });
    if (level === "block") return onChange({ districtCode: value.districtCode, blockCode: code });
    if (level === "gp") return onChange({ districtCode: value.districtCode, blockCode: value.blockCode, gpCode: code });
    return onChange({ ...next, villageCode: code });
  };

  return (
    <div className="location-picker">
      {levels.slice(0, deepestIndex + 1).map((level, index) => {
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
            language={language}
            disabled={disabled || (level !== "district" && !parentCode)}
          />
        );
      })}
    </div>
  );
}

function LocationSelect(props: {
  level: "district" | "block" | "gp" | "village";
  label: string;
  parentCode?: string;
  value?: string;
  search: string;
  onSearch: (value: string) => void;
  onSelect: (value: string) => void;
  language: string;
  disabled: boolean;
}) {
  const query = useLocationChildren(props.level, props.parentCode, props.search);
  const options = query.data?.items ?? [];
  const optionName = (option: LocationOption) => props.language === "or" && option.nameOr ? option.nameOr : option.nameEn;
  return (
    <Field label={props.label} hint={query.data?.nextCursor ? "More results are available; type to narrow the search." : undefined} error={query.error ? "Locations could not be loaded. Retry the search." : undefined}>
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
          disabled={props.disabled || query.isLoading}
          required
          aria-label={props.label}
        >
          <option value="" disabled>{query.isLoading ? "Loading locations…" : `Select ${props.label.toLowerCase()}`}</option>
          {props.value && !options.some((option) => option.code === props.value) ? <option value={props.value}>Current selection · LGD {props.value}</option> : null}
          {options.map((option) => <option key={option.code} value={option.code}>{optionName(option)} · LGD {option.code}</option>)}
        </select>
      </div>
    </Field>
  );
}
