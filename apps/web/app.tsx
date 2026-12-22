import '@fontsource-variable/instrument-sans';
import './app.css';
import { createInertiaApp, type ResolvedComponent } from '@inertiajs/react';
import { captureSetupToken } from './features/users/setup/launch-token';

const pages = import.meta.glob<ResolvedComponent>(
    ['./features/**/page.tsx', './platform/{error,clinical-document}.tsx'],
    {
        import: 'default',
    },
);

captureSetupToken();
void createInertiaApp({
    resolve: (name) => {
        const load = pages[`./${name}.tsx`];
        if (!load) throw new Error(`Page not found: ${name}`);
        return load();
    },
    serverHead: true,
    progress: {
        color: '#F53003',
    },
});
