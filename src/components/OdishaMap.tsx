import { useMemo, useState, type KeyboardEvent } from 'react'
import { ODISHA_GEO_SOURCE, odishaGeo } from '../data/odishaGeo'

interface OdishaMapProps {
  values: Record<string, number>
  selectedCode?: string
  onSelect: (code: string) => void
  label: string
  formatValue?: (value: number) => string
}

const colours = ['#dcfce7', '#bbf7d0', '#86efac', '#4ade80', '#16a34a', '#14532d']

export function OdishaMap({ values, selectedCode, onSelect, label, formatValue = (value) => value.toLocaleString('en-IN') }: OdishaMapProps) {
  const [activeCode, setActiveCode] = useState<string | null>(null)
  const sorted = useMemo(() => Object.values(values).sort((a, b) => a - b), [values])
  const activeFeature = odishaGeo.features.find((feature) => String(feature.properties.lgdCode) === activeCode)

  const colourFor = (value: number) => {
    if (!sorted.length) return colours[0]
    let rank = sorted.findIndex((item) => item >= value)
    if (rank < 0) rank = sorted.length - 1
    const index = Math.min(colours.length - 1, Math.floor((rank / sorted.length) * colours.length))
    return colours[index]
  }

  const activate = (event: KeyboardEvent<SVGPathElement>, code: string) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onSelect(code)
  }

  return (
    <figure className="relative m-0 w-full" aria-label={`${label} by Odisha district`}>
      <svg viewBox="0 0 800 600" className="h-auto max-h-[590px] w-full" role="group" aria-label={`Selectable Odisha district choropleth: ${label}`}>
        <rect width="800" height="600" fill="#FAFAF7" />
        {odishaGeo.features.map((feature) => {
          const code = String(feature.properties.lgdCode)
          const value = values[code] ?? 0
          const selected = selectedCode === code
          return (
            <path
              key={code}
              d={feature.path}
              fill={colourFor(value)}
              stroke={selected ? '#b45309' : '#FAFAF7'}
              strokeWidth={selected ? 2.5 : 1}
              vectorEffect="non-scaling-stroke"
              tabIndex={0}
              role="button"
              aria-label={`${feature.properties.name}, ${label}: ${formatValue(value)}${selected ? ', selected' : ''}`}
              aria-pressed={selected}
              className="cursor-pointer outline-none transition-[fill,stroke] duration-150 hover:stroke-[#1A1A1A] focus-visible:stroke-[#b45309] focus-visible:stroke-[3px]"
              onClick={() => onSelect(code)}
              onKeyDown={(event) => activate(event, code)}
              onMouseEnter={() => setActiveCode(code)}
              onMouseLeave={() => setActiveCode(null)}
              onFocus={() => setActiveCode(code)}
              onBlur={() => setActiveCode(null)}
            >
              <title>{`${feature.properties.name}: ${formatValue(value)}`}</title>
            </path>
          )
        })}
      </svg>
      {activeFeature ? (
        <div className="pointer-events-none absolute left-3 top-3 rounded-md border border-[#d6d3cd] bg-white px-3 py-2 text-xs shadow-sm" role="status">
          <strong className="block text-[#1A1A1A]">{activeFeature.properties.name}</strong>
          <span className="text-[#57534e]">{label}: {formatValue(values[String(activeFeature.properties.lgdCode)] ?? 0)}</span>
        </div>
      ) : null}
      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[#e7e5e4] px-3 py-2 text-[11px] text-[#57534e]">
        <span>{label}</span>
        <span className="flex items-center gap-1" aria-label="Colour scale from low to high">
          <span>Low</span>
          {colours.map((colour) => <i key={colour} className="h-2.5 w-5 first:rounded-l-sm last:rounded-r-sm" style={{ backgroundColor: colour }} aria-hidden="true" />)}
          <span>High</span>
        </span>
        <span className="ml-auto max-w-full text-[10px]">{ODISHA_GEO_SOURCE}</span>
      </figcaption>
      <div className="sr-only">
        <table>
          <caption>{label} for all 30 Odisha districts</caption>
          <thead><tr><th>District</th><th>LGD code</th><th>{label}</th></tr></thead>
          <tbody>{odishaGeo.features.map((feature) => {
            const code = String(feature.properties.lgdCode)
            return <tr key={code}><td>{feature.properties.name}</td><td>{code}</td><td>{formatValue(values[code] ?? 0)}</td></tr>
          })}</tbody>
        </table>
      </div>
    </figure>
  )
}
