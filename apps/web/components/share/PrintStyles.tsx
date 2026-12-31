/** On paper or PDF only the sheet itself is printed: no site header, footer, cookie question or floating button. */
export const PrintStyles = () => <style>{`@media print { body > *:not(main) { display: none !important; } main { padding: 0 !important; } @page { margin: 14mm; } * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>;
