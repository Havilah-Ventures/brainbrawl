import { encode } from 'uqr';
import styles from './lobby.module.css';

/** A scannable QR code, drawn as one SVG path (uqr, MIT). Dark on white for every camera. */
export function QrCode({
  value,
  label,
  className = styles.qr,
}: {
  value: string;
  label: string;
  className?: string | undefined;
}) {
  const { data, size } = encode(value, { ecc: 'M', border: 1 });
  let path = '';
  data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) path += `M${String(x)} ${String(y)}h1v1h-1z`;
    });
  });
  return (
    <div className={className} role="img" aria-label={label}>
      <svg
        viewBox={`0 0 ${String(size)} ${String(size)}`}
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <path d={path} fill="#060918" />
      </svg>
    </div>
  );
}
