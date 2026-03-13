'use client';

import { useRef, useState, useEffect } from 'react';
import type { Node } from '@/types/graph';

interface PersonSelectProps {
  nodes: Node[];
  value: string;
  onChange: (id: string) => void;
  placeholder: string;
  disabled?: boolean;
  excludeId?: string;
}

export function PersonSelect({
  nodes,
  value,
  onChange,
  placeholder,
  disabled,
  excludeId,
}: PersonSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const options = nodes.filter((n) => n.id !== excludeId);
  const selectedLabel = value ? nodes.find((n) => n.id === value)?.label ?? '' : '';

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as HTMLElement)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative min-w-[120px] flex-1">
      <button
        type="button"
        onClick={() => !disabled && setOpen((o) => !o)}
        disabled={disabled}
        className={`w-full rounded bg-white/20 px-3 py-2 text-left text-sm text-white disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-pink-500 ${open ? 'ring-2 ring-pink-500 border-pink-500' : ''}`}
      >
        {selectedLabel || placeholder}
      </button>
      {open && (
        <ul
          className="absolute left-0 right-0 bottom-full z-20 mb-1 rounded border border-gray-200 bg-gray-100/90 py-1 shadow-xl backdrop-blur-xl [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-gray-200/50 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-400"
          style={{
            maxHeight: 280,
            overflowY: 'auto',
            overflowX: 'hidden',
            overscrollBehavior: 'contain',
          }}
        >
          {options.map((n) => (
            <li
              key={n.id}
              role="option"
              aria-selected={value === n.id}
              onClick={() => {
                onChange(n.id);
                setOpen(false);
              }}
              className={`cursor-pointer px-3 py-1.5 text-sm text-gray-900 ${value === n.id ? 'bg-gray-200/80' : 'hover:bg-gray-200/60'}`}
            >
              {value === n.id && <span className="mr-2 text-gray-700">✓</span>}
              {n.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
