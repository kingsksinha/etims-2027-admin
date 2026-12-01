import { useEffect, useRef } from 'react';

interface TableCheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  ariaLabel: string;
}

export default function TableCheckbox({
  checked,
  indeterminate = false,
  onChange,
  ariaLabel,
}: TableCheckboxProps) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      aria-label={ariaLabel}
      className="h-4 w-4 rounded border-[#D6CFC7] accent-[#7B1123] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7B1123] focus-visible:ring-offset-1"
    />
  );
}
