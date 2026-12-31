import type { Shape } from '@grandprixpicks/shared/gridArt';

type SvgShapesProps = {
  shapes: Shape[];
  /** Seconds into the blink cycle to start, or false for eyes that stay open. */
  blinkOffset?: number | false;
};

/** Draws the shared Night grid shapes. Goes inside an `<svg>`. */
export function SvgShapes({ shapes, blinkOffset = 0 }: SvgShapesProps) {
  return shapes.map((shape, index) => {
    const { tag: Tag, children, text, role, ...attributes } = shape;
    const key = `${Tag}-${index}`;

    if (Tag === 'g') {
      const blinks = role === 'eyes' && blinkOffset !== false;
      return (
        <g
          key={key}
          {...attributes}
          className={blinks ? 'night-eyes' : undefined}
          data-blink={blinks || undefined}
          style={blinks ? { animationDelay: `-${blinkOffset}s` } : undefined}
        >
          {children ? (
            <SvgShapes shapes={children} blinkOffset={blinkOffset} />
          ) : null}
        </g>
      );
    }
    if (Tag === 'text') {
      return (
        <text key={key} {...attributes}>
          {text}
        </text>
      );
    }
    return <Tag key={key} {...attributes} />;
  });
}
