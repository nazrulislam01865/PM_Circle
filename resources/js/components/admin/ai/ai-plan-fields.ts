export function planFields<T>(values: Record<string,T> | undefined, convert: (value:T) => string): Record<string,string> {
    return Object.fromEntries(Object.entries(values ?? {}).map(([code,value])=>[code,convert(value)]));
}
export const planNumbers = (fields: Record<string,string>): Record<string,number> => Object.fromEntries(Object.entries(fields).map(([code,value])=>[code,Number(value)]));
export const planLabel = (code:string) => code.charAt(0).toUpperCase()+code.slice(1).replaceAll('_',' ').replaceAll('-',' ');
