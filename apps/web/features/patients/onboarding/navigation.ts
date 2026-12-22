import { router } from '@inertiajs/react';

let directoryEntry = false;

export function markDirectoryEntry() {
    directoryEntry = true;
}

export function clearDirectoryEntry() {
    directoryEntry = false;
}

export function cancelOnboarding() {
    if (directoryEntry) {
        clearDirectoryEntry();
        window.history.back();
    } else {
        router.visit('/patients');
    }
}
