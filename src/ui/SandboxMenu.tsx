import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export function SandboxMenu({ active, children }: { active: boolean; children: ReactNode }) {
  const [open, setOpen] = useState<'hover' | 'pinned' | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(null);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  return (
    <div
      className="sandbox-nav"
      ref={container}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse' && !open) setOpen('hover');
      }}
      onPointerLeave={() => {
        if (open === 'hover' && !list.current?.contains(document.activeElement)) setOpen(null);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(null);
          trigger.current?.focus();
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          setOpen('pinned');
          const down = e.key === 'ArrowDown';
          requestAnimationFrame(() => {
            const items = Array.from(list.current?.querySelectorAll('button') ?? []);
            const index = items.indexOf(document.activeElement as HTMLButtonElement);
            items[
              index < 0
                ? down
                  ? 0
                  : items.length - 1
                : (index + (down ? 1 : -1) + items.length) % items.length
            ]?.focus();
          });
        }
      }}
    >
      <button
        ref={trigger}
        className={active ? 'active' : ''}
        aria-expanded={!!open}
        aria-controls="sandbox-pages"
        onClick={() => setOpen(open === 'pinned' ? null : 'pinned')}
      >
        Sandbox <ChevronDown size={12} aria-hidden="true" />
      </button>
      <div
        id="sandbox-pages"
        ref={list}
        hidden={!open}
        onClick={(e) => {
          if ((e.target as Element).closest('button')) {
            setOpen(null);
            trigger.current?.focus();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
