import type { AccessoryId } from '@grandprixpicks/shared/accessories';
import {
  accessoryShelf,
  findAccessory,
} from '@grandprixpicks/shared/accessories';
import {
  HELMET_VIEW_BOX,
  helmetShapes,
  silhouetteShapes,
} from '@grandprixpicks/shared/gridArt';
import { colors } from '@grandprixpicks/shared/tokens';
import { useState } from 'react';

import { PlayerHelmet } from '@/components/night/PlayerHelmet';
import { SvgShapes } from '@/components/night/SvgShapes';

import type { CarOwner } from './useCarColors';

/**
 * Everything a player can wear, on their own helmet. What they have not earned
 * is a silhouette, and tapping it rings it softly and says how to earn it. The
 * bright ring stays on what they have on, which says how they earned it.
 */
export function AccessoryPicker({
  player,
  owned,
  worn,
  onWear,
}: {
  player: CarOwner;
  /** Undefined while loading. */
  owned: readonly AccessoryId[] | undefined;
  worn: string | null;
  onWear: (accessory: AccessoryId | null) => void;
}) {
  const [asked, setAsked] = useState<AccessoryId | null>(null);
  if (!owned) {
    return <div className="mt-4 min-h-56" aria-busy="true" />;
  }
  const question = findAccessory(asked);
  const wearing = findAccessory(worn);
  const caption = question
    ? { label: question.label, detail: question.how }
    : wearing && { label: wearing.label, detail: wearing.reason };

  /** A second tap goes back to what is being worn. */
  function ask(accessory: AccessoryId) {
    setAsked(asked === accessory ? null : accessory);
  }

  function choose(accessory: AccessoryId | null) {
    setAsked(null);
    onWear(accessory);
  }

  return (
    <>
      <div
        role="group"
        aria-label="Extras"
        className="mt-4 grid grid-cols-4 gap-2 sm:gap-2.5"
      >
        <Tile label="None" pressed={worn === null} onClick={() => choose(null)}>
          <PlayerHelmet player={{ ...player, accessory: null }} blink={false} />
        </Tile>
        {accessoryShelf(owned).map(({ id, label, how, earned }) =>
          earned ? (
            <Tile
              key={id}
              label={label}
              pressed={worn === id}
              onClick={() => choose(id)}
            >
              <PlayerHelmet
                player={{ ...player, accessory: id }}
                blink={false}
              />
            </Tile>
          ) : (
            <Tile
              key={id}
              label={`${label}, not earned yet. ${how}`}
              asked={asked === id}
              onClick={() => ask(id)}
            >
              <svg
                viewBox={HELMET_VIEW_BOX}
                className="night-svg"
                aria-hidden="true"
                focusable="false"
              >
                <SvgShapes
                  shapes={silhouetteShapes(
                    helmetShapes({ fill: colors.ink, accessory: id }),
                    colors.ink,
                  )}
                  blinkOffset={false}
                />
              </svg>
            </Tile>
          ),
        )}
      </div>
      {/* Always there, so a tap on a silhouette moves nothing. */}
      <p
        className="mt-3 min-h-10 text-center text-sm font-bold text-text-soft"
        aria-live="polite"
      >
        {caption ? (
          <>
            <span className="block text-text">{caption.label}</span>
            {caption.detail}
          </>
        ) : null}
      </p>
    </>
  );
}

function Tile({
  label,
  pressed,
  asked,
  onClick,
  children,
}: {
  label: string;
  /** Left out for one that cannot be worn yet. */
  pressed?: boolean;
  /** Left out for one that can be worn. True while it says how to earn it. */
  asked?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={asked}
      onClick={onClick}
      className={`night-btn night-btn-dark aspect-square w-full px-[12%] ${
        pressed
          ? 'outline-4 outline-text'
          : asked
            ? 'outline-4 outline-text-soft/60'
            : ''
      }`}
    >
      {children}
    </button>
  );
}
