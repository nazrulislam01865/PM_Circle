import { inScope } from './scope.mjs';
import { transform } from './transform.mjs';

/** Adds the translation calls to the screens in scope, before React and Tailwind read them. */
export function i18n() {
    return {
        name: 'pmwaypoint-i18n',
        enforce: 'pre',
        transform(code, id) {
            const file = id.split('?')[0];
            if (!inScope(file)) return null;
            const result = transform(code, file);
            return { code: result.code, map: result.map };
        },
    };
}
