import { t } from '@/copy';
import styles from './form.module.css';

interface SwitchRowProps {
  label: string;
  /** Explains the current state, so it isn't told by colour alone. */
  detail: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function SwitchRow({ label, detail, checked, onChange }: SwitchRowProps) {
  return (
    <div className={styles.switchRow}>
      <div>
        <b>{label}</b>
        <small>{detail}</small>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={styles.switch}
        onClick={() => {
          onChange(!checked);
        }}
      >
        <span className={styles.switchState} aria-hidden="true">
          {checked ? t('common.on') : t('common.off')}
        </span>
      </button>
    </div>
  );
}
