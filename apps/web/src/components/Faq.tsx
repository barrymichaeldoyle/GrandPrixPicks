import type { LucideIcon } from 'lucide-react';
import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { useId, useState } from 'react';

interface FaqItemProps {
  icon?: LucideIcon;
  question: string;
  children: ReactNode;
  defaultOpen?: boolean;
}

export function FaqItem({
  icon: Icon,
  question,
  children,
  defaultOpen = false,
}: FaqItemProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const contentId = useId();
  const questionId = useId();

  return (
    <div className="overflow-hidden border-b border-border last:border-b-0">
      <h3>
        <button
          id={questionId}
          type="button"
          className="flex w-full items-center gap-3 py-4 text-left text-lg leading-snug font-bold text-text sm:py-5 sm:text-xl"
          aria-expanded={isOpen}
          aria-controls={contentId}
          onClick={() => setIsOpen((open) => !open)}
        >
          {Icon && (
            <Icon className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1">{question}</span>
          <ChevronDown
            strokeWidth={3}
            className={`h-6 w-6 shrink-0 text-text-muted transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      </h3>
      <div
        id={contentId}
        role="region"
        aria-labelledby={questionId}
        aria-hidden={!isOpen}
        inert={!isOpen}
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
          isOpen
            ? 'grid-rows-[1fr] opacity-100'
            : 'pointer-events-none grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className={`pb-6 ${Icon ? 'sm:pl-8' : ''}`}>{children}</div>
        </div>
      </div>
    </div>
  );
}
