const paths={
  chart:'M4 3v17h17M9 15V9m5 6V4m5 11v-4',
  marquee:'M8 4H4v4m0 3v2m0 3v4h4m3 0h2m3 0h4v-4m0-3v-2m0-3V4h-4m-3 0h-2',
  fit:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M7 8h10v8H7z',
  insert:'M12 20H4V4h16v7M8 8h8M8 12h3m3 5h8m-4-4v8',
  scope:'M3 10 18 3l3 6-15 6z M2 13l1 2 M13 12l5 9 M12 13l-5 8 M15 4.5l3 6',
  plus:'M5 12h14 M12 5v14',close:'M6 6l12 12 M18 6 6 18',check:'m4 12 5 5L20 6',up:'m6 15 6-6 6 6',down:'m6 9 6 6 6-6',
  grip:'M9 5h.01 M15 5h.01 M9 12h.01 M15 12h.01 M9 19h.01 M15 19h.01',
  trash:'M3 6h18 M9 3h6 M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14 M10 10v7 M14 10v7',
  edit:'m4 16-1 5 5-1 13-13-4-4z M14 6l4 4',copy:'M9 8h10q2 0 2 2v9q0 2-2 2H9q-2 0-2-2v-9q0-2 2-2 M4 16H3V3h13v2',
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',list:'M4 5h.5M8 5h12 M4 12h.5 M8 12h12 M4 19h.5 M8 19h12',
  card:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2 M3 10h18 M7 14h10 M7 17h6',
  clock:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0 M12 6v6l4 2.5',table:'M3 4h18v16H3z M3 9h18 M3 14.5h18 M10 9v11',
  note:'M4 3h16v12l-6 6H4z M14 21v-6h6 M8 8h8 M8 12h4',arrow:'M4 12h16 M13 5l7 7-7 7',external:'M13 4h7v7 M20 4 10 14 M9 5H4v15h15v-5',
  back:'M20 12H4 M11 5l-7 7 7 7',settings:'M3 6h5m5 0h8M3 18h9m5 0h4 M13 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M17 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  book:'M2 4q6-1 10 2 4-3 10-2v15q-6-1-10 2-4-3-10-2z M12 6v15',stack:'m12 2 10 5-10 5L2 7z M2 12l10 5 10-5 M2 17l10 5 10-5',
  more:'M5 12h.01M12 12h.01M19 12h.01',lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',unlock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0 M12 14v3',
  link:'m14 10-4 4 M12 6l2-2a4.25 4.25 0 0 1 6 6l-3 3a4 4 0 0 1-5 1 M12 18l-2 2a4.25 4.25 0 0 1-6-6l3-3a4 4 0 0 1 5-1',
  image:'M3 4h18v16H3z M3 17l5-5 3 3 5-5 5 5M9 8h.1',chevron:'m9 6 6 6-6 6',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
  star:'m12 2 3 6 6.7 1-4.8 4.8L18 21l-6-3.3L6 21l1.1-7.2L2.3 9 9 8z',empty:'M2 12l4-8h12l4 8v8H2z M2 12h6l2 3h4l2-3h6',
  spark:'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9z M18 2v6m-3-3h6',filter:'M3 5h18l-7 8v6l-4 2v-8z',eye:'M2 12q10-16 20 0-10 16-20 0 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  pin:'m9 4 11 11 M11 6l-5 7-3 1 7 7 1-3 7-5 M7 17l-5 5M13 3l8 8',archive:'M3 4h18v5H3z M5 9v11h14V9 M10 13h4',
  chat:'M6 19H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-8l-5 3z M7 10h10M7 14h6',
  undo:'M9 4 3 10l6 6 M3 10h12a6 6 0 0 1 6 6v3',expand:'M4 10V4h6M20 14v6h-6M4 4l6 6 M20 20l-6-6',
  refresh:'M20 10a8 8 0 0 0-15-2L3 11 M3 5v6h6M4 14a8 8 0 0 0 15 2l2-3 M21 19v-6h-6',
  backup:'M3 14v6h18v-6 M12 3v13 M7 11l5 5 5-5',columns:'M3 4h18v16H3z M12 4v16',
  send:'M12 20V4 M5 11l7-7 7 7',detach:'M14 6l1-1a4 4 0 1 1 5 5l-3 3 M10 18l-1 1a4 4 0 1 1-5-5l3-3 M3 3l18 18',
}

export function Icon({name='scope',size=16}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={['more','grip'].includes(name)?3.2:1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={paths[name]||paths.scope}/></svg>
}
