import { DAMAGE_TYPES, DAMAGE_TYPE_LABELS, type DamageType } from '@/config/constants';
import { cn } from '@/lib/utils';

interface Props {
  value: DamageType | undefined;
  onChange: (value: DamageType) => void;
  error?: string;
}

export function DamageTypePicker({ value, onChange, error }: Props) {
  return (
    <fieldset aria-describedby={error ? 'damageType-error' : undefined}>
      <legend className="mb-1.5 text-sm font-medium">Jenis kerusakan</legend>
      <div role="radiogroup" className="flex flex-wrap gap-2">
        {DAMAGE_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            role="radio"
            aria-checked={value === type}
            onClick={() => onChange(type)}
            className={cn(
              'h-11 rounded-full border px-4 text-sm focus-visible:outline-2 focus-visible:outline-teal',
              value === type ? 'border-brand bg-brand text-white' : 'border-[#c5cfc8] bg-white text-ink hover:bg-soft',
            )}
          >
            {DAMAGE_TYPE_LABELS[type]}
          </button>
        ))}
      </div>
      {error && (
        <p id="damageType-error" role="alert" className="mt-1.5 text-sm font-medium text-danger-ink">
          {error}
        </p>
      )}
    </fieldset>
  );
}
