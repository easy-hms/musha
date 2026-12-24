import { usePage } from '@inertiajs/react';

// Show times in the clinic's timezone, so a device set to another zone still sees the clinic's day.
export function useClinicTime() {
    const timeZone = usePage<{ clinicTimezone?: string }>().props.clinicTimezone;
    return {
        dateTime: (instant: string) => new Date(instant).toLocaleString(undefined, { timeZone }),
        date: (instant: string) => new Date(instant).toLocaleDateString(undefined, { timeZone }),
    };
}
