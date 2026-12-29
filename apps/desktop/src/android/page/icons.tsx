// Los iconos que solo tiene la app de Android, como los de renderer/icons.tsx.
import { icon } from '../../renderer/icons';

export const PeopleIcon = icon(
  <>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.2a6.5 6.5 0 0 1 3 5.8" />
  </>,
);
export const PadIcon = icon(
  <>
    <rect x="2" y="6.5" width="20" height="11" rx="5.5" />
    <path d="M8 10v4M6 12h4M15 13.5h.01M18 10.5h.01" />
  </>,
);
export const TwoScreensIcon = icon(
  <>
    <rect x="3" y="3" width="18" height="8" rx="2" />
    <rect x="6" y="14" width="12" height="7" rx="2" />
  </>,
);
export const OneScreenIcon = icon(
  <>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M12 5v14" />
  </>,
);
export const SavesIcon = icon(<path d="M5 4h11l3 3v13H5zM8.5 4v5h6V4M8 20v-6h8v6" />);
