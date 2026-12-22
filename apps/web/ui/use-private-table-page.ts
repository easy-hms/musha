import { http } from '@inertiajs/react';
import { useEffect, useState } from 'react';

type LoadedPage<T> = { request: string; source: T; data: T | null };

export function usePrivateTablePage<T>(url: string, initial: T, query?: object) {
    const [loaded, setLoaded] = useState<LoadedPage<T>>();
    const [retry, setRetry] = useState(0);
    const request = query && JSON.stringify(query);
    const current = loaded && loaded.request === request && loaded.source === initial ? loaded : undefined;

    useEffect(() => {
        if (!request) return;
        const controller = new AbortController();
        void http
            .getClient()
            .request({
                method: 'post',
                url,
                data: JSON.parse(request) as unknown,
                headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
                signal: controller.signal,
            })
            .then((response) => {
                const data = JSON.parse(response.data) as T;
                if (!controller.signal.aborted) setLoaded({ request, source: initial, data });
            })
            .catch(() => {
                if (!controller.signal.aborted) setLoaded({ request, source: initial, data: null });
            });
        return () => controller.abort();
    }, [initial, request, retry, url]);

    return {
        result: request ? current?.data : initial,
        loading: Boolean(request && !current),
        failed: Boolean(request && current?.data === null),
        retry: () => {
            setLoaded(undefined);
            setRetry((attempt) => attempt + 1);
        },
    };
}
