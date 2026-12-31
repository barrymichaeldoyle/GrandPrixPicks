import type { ReactNode } from 'react';

import { READING_HEADING } from './readingClasses';

/** Questions and answers on the reading surface, all of them open. */
export function QuestionList({
  id,
  heading,
  items,
  className = '',
}: {
  id: string;
  heading: string;
  items: readonly { question: string; answer: ReactNode }[];
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={className}>
      <h2 id={id} className={READING_HEADING}>
        {heading}
      </h2>
      <dl className="mt-6 space-y-6">
        {items.map((item) => (
          <div key={item.question}>
            <dt className="text-lg font-bold text-rd-head">{item.question}</dt>
            <dd className="gpp-reading-copy mt-1 text-rd-text">
              {item.answer}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
