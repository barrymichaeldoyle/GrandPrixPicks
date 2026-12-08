import {
  UNIT_SYSTEMS,
  unitSystemLabel,
  type UnitSystem,
} from '@grandprixpicks/shared/units';

import { Button } from '@/components/Button/Button';
import { useBrowserUnitSystem } from '@/lib/useUnitSystem';

/**
 * Weather units, in the time format's segmented control with the timezone's
 * default/reset line. With no saved choice the browser's detected system is
 * the one shown pressed, so "Browser default" always says what it means.
 */
export function UnitsSelect({
  value,
  onChange,
}: {
  value?: UnitSystem;
  onChange: (units: UnitSystem | null) => void;
}) {
  const detected = useBrowserUnitSystem();
  const active = value ?? detected;

  return (
    <div className="w-full">
      <div className="mb-1 flex items-center justify-between">
        <span
          id="units-select-label"
          className="block text-sm font-medium text-text"
        >
          Units
        </span>
        <div className="pr-2 leading-none">
          {value === undefined ? (
            <span className="text-xs text-text-muted">Browser default</span>
          ) : (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="text-xs text-accent hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-transparent"
            >
              Reset to browser default
            </button>
          )}
        </div>
      </div>
      <div
        className="flex gap-1 rounded-sm border border-border bg-page p-1"
        role="group"
        aria-labelledby="units-select-label"
      >
        {UNIT_SYSTEMS.map((system) => (
          <Button
            key={system}
            variant="tab"
            size="tab"
            active={active === system}
            aria-pressed={active === system}
            onClick={() => {
              if (system !== value) {
                onChange(system);
              }
            }}
            className="h-8 max-h-8 min-h-8 flex-1"
          >
            {unitSystemLabel(system)}
          </Button>
        ))}
      </div>
    </div>
  );
}
