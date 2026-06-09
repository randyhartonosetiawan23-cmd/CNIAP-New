/**
 * Utility functions for exporting table data to common formats.
 */

export function exportToCsv<T>(data: T[], filename: string) {
    if (data.length === 0) return;

    const headers = Object.keys(data[0] as object).join(',');
    const rows = data.map(row => {
        return Object.values(row as object)
            .map(value => {
                const str = String(value ?? '');
                return `"${str.replace(/"/g, '""')}"`;
            })
            .join(',');
    });

    const csvContent = [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    
    if (link.download !== undefined) {
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', filename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
}
