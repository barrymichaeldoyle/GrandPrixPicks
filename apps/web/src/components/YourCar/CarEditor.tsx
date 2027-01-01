import type { Id } from '@convex-generated/dataModel';
import { PAINTS } from '@grandprixpicks/shared/playerPaint';
import type { CSSProperties } from 'react';
import { useState } from 'react';

import { TabSwitch } from '@/components/TabSwitch';

import { AccessoryPicker } from './AccessoryPicker';
import { CarStand } from './CarStand';
import { type CarOwner, type CarPart, useCarColors } from './useCarColors';
import { useAccessory } from './useAccessory';

const PART_OPTIONS = [
  { value: 'helmet', label: 'Helmet' },
  { value: 'car', label: 'Car' },
  { value: 'extras', label: 'Extras' },
] as const;

/**
 * Paint a player's helmet and car, and choose what they wear. Every pick saves itself. Tapping the helmet
 * or the car in the picture chooses what the swatches paint.
 */
export function CarEditor({
  player,
  familyPlayerId,
  className = '',
}: {
  player: CarOwner;
  familyPlayerId?: Id<'users'>;
  className?: string;
}) {
  const [part, setPart] = useState<CarPart | 'extras'>('helmet');
  const { colors, paint, error } = useCarColors(player, familyPlayerId);
  const accessory = useAccessory(player, familyPlayerId);
  const shown = {
    userId: player.userId,
    helmetColor: colors.helmet,
    carColor: colors.car,
    accessory: accessory.worn,
  };
  const problem = error ?? accessory.error;

  return (
    <div
      className={`mx-auto w-full max-w-sm ${className}`}
      data-testid="car-editor"
    >
      <CarStand player={shown}>
        {/* A shortcut for pointers. The switch below does the same job for
            everyone, so these stay out of the tab order. */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          data-testid="paint-car"
          className="absolute inset-x-0 bottom-0 h-3/4 cursor-pointer"
          onClick={() => setPart('car')}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          data-testid="paint-helmet"
          className="absolute top-0 left-[31%] h-[52%] w-[27%] cursor-pointer"
          onClick={() => setPart('helmet')}
        />
      </CarStand>

      <div className="mt-6 flex justify-center">
        <TabSwitch
          value={part}
          onChange={setPart}
          options={[...PART_OPTIONS]}
          className="inline-flex gap-1"
          ariaLabel="What to change"
        />
      </div>

      {part === 'extras' ? (
        <AccessoryPicker
          player={shown}
          owned={accessory.owned}
          worn={accessory.worn}
          onWear={accessory.wear}
        />
      ) : (
        <div
          role="group"
          aria-label={part === 'helmet' ? 'Helmet colour' : 'Car colour'}
          className="mt-4 grid grid-cols-6 gap-2 sm:gap-2.5"
        >
          {PAINTS.map((option) => {
            const chosen = colors[part] === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-label={option.label}
                aria-pressed={chosen}
                onClick={() => paint(part, option.id)}
                className={`night-btn aspect-square w-full px-0 ${
                  chosen ? 'outline-4 outline-text' : ''
                }`}
                style={
                  {
                    '--btn-face': option.hex,
                    '--btn-lip': `color-mix(in srgb, ${option.hex}, #0d0c08 26%)`,
                  } as CSSProperties
                }
              />
            );
          })}
        </div>
      )}

      {problem ? (
        <p role="alert" className="mt-3 text-center text-sm text-error">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
