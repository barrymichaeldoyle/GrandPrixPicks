import type { Id } from '@convex-generated/dataModel';
import { PAINTS } from '@grandprixpicks/shared/playerPaint';
import type { CSSProperties } from 'react';
import { useState } from 'react';

import { TabSwitch } from '@/components/TabSwitch';

import { CarStand } from './CarStand';
import { type CarOwner, type CarPart, useCarColors } from './useCarColors';

const PART_OPTIONS = [
  { value: 'helmet', label: 'Helmet' },
  { value: 'car', label: 'Car' },
] as const;

/**
 * Paint a player's helmet and car. Every pick saves itself. Tapping the helmet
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
  const [part, setPart] = useState<CarPart>('helmet');
  const { colors, paint, error } = useCarColors(player, familyPlayerId);

  return (
    <div
      className={`mx-auto w-full max-w-sm ${className}`}
      data-testid="car-editor"
    >
      <CarStand
        player={{
          userId: player.userId,
          helmetColor: colors.helmet,
          carColor: colors.car,
        }}
      >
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
          ariaLabel="What to paint"
        />
      </div>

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

      {error ? (
        <p role="alert" className="mt-3 text-center text-sm text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
