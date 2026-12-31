'use client';
export const PrintButton = ({ label }: { label: string }) => <button type="button" className="btn-primary print:hidden" onClick={() => window.print()}>{label}</button>;
