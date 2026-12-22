import { SelectDropdown } from './SelectDropdown';

export function MobileTabSelect<T extends string>({ label, value, options, onChange, className = '' }: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return <div className={`mobile-tab-select ${className}`}>
    <SelectDropdown variant="section" ariaLabel={label} value={value} options={[...options]} onChange={next => {
      const option = options.find(item => item.value === next);
      if (option) onChange(option.value);
    }}/>
  </div>;
}
