const paths = {
  itinerary: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
  people: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6M17 14a5 5 0 0 1 4 5v1"/></>,
  expenses: <><ellipse cx="9" cy="6" rx="6" ry="3"/><path d="M3 6v5c0 1.7 2.7 3 6 3s6-1.3 6-3V6M3 11v5c0 1.7 2.7 3 6 3 1.4 0 2.7-.2 3.7-.7"/><ellipse cx="17" cy="14" rx="4" ry="2"/><path d="M13 14v4c0 1.1 1.8 2 4 2s4-.9 4-2v-4"/></>,
  hotel: <><path d="M3 5v15M21 11v9M3 17h18M3 11h15a3 3 0 0 1 3 3v3H3z"/><path d="M7 11V8h5a2 2 0 0 1 2 2v1"/></>,
  transit: <><path d="m5 16 1-7a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3l1 7M4 16h16v3H4zM7 19v2M17 19v2M6 12h12"/><circle cx="8" cy="16" r=".5"/><circle cx="16" cy="16" r=".5"/></>,
  car: <><path d="m5 16 1-5 2-4h8l2 4 1 5v3h-2v-2H7v2H5zM6 11h12"/><circle cx="8" cy="15" r=".7"/><circle cx="16" cy="15" r=".7"/></>,
  vote: <><rect x="4" y="3" width="16" height="18" rx="2"/><path d="m8 9 2 2 4-4M8 16h8"/></>,
  favourite: <path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.8 6.6 19.8l1-6.1L3.2 9.4l6.1-.9z"/>,
  custom: <><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/></>,
  caretSquare: <path d="m6 9 6 6 6-6"/>,
  pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  edit: <><path d="m4 20 4-.8L19 8.2 15.8 5 4.8 16zM14.5 6.3l3.2 3.2"/><path d="M4 20h16"/></>,
  add: <path d="M12 5v14M5 12h14"/>,
  delete: <><path d="M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v5M14 11v5"/></>,
  brand: <><path d="m2 19 7-8 3 3 4-6 6 7M9 11l2-2 3 3"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  phone: <path d="M5 3h4l2 5-2 2a14 14 0 0 0 5 5l2-2 5 2v4a2 2 0 0 1-2 2C10 20 4 14 3 5a2 2 0 0 1 2-2Z"/>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 18 5-5 3 3 3-4 5 6"/></>,
  userAdd: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M19 8v6M16 11h6"/></>,
  key: <><circle cx="8" cy="15" r="4"/><path d="m11 12 8-8 2 2-2 2 1 1-2 2-1-1-4 4"/></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></>,
  login: <><path d="M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5M3 12h13M12 8l4 4-4 4"/></>,
  logout: <><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M21 12H8M18 8l4 4-4 4"/></>,
  link: <><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7L12.7 18"/></>,
  share: <><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5 8.6 10.5"/></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6"/>,
  close: <path d="M6 6l12 12M18 6 6 18"/>,
  morning: <><path d="M3 19h18M5 16h14M8 16a4 4 0 0 1 8 0M12 3v3M4.9 8.9 7 11M19.1 8.9 17 11"/></>,
  afternoon: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></>,
  night: <><path d="M19.5 15.5A8 8 0 0 1 8.5 4.5a8 8 0 1 0 11 11Z"/><path d="M17 4v3M15.5 5.5h3"/></>,
}

export default function Icon({ name, className = '' }) {
  return <svg className={`app-icon ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[name] || paths.custom}</svg>
}

export function ColumnLabel({ icon, children }) {
  return <span className="column-label"><Icon name={icon} />{children}</span>
}
