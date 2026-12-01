/** Display the existing supported workbook language codes consistently. */
export function courseLanguageLabel(value: string): string {
    const code = value.trim().toLowerCase();
    return code === 'en' ? 'English' : code === 'bn' ? 'Bangla' : value;
}
