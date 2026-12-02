export const questionTypeOptions = [
    {value:'single_choice',label:'Single choice'},
    {value:'multiple_choice',label:'Multiple choice'},
    {value:'true_false',label:'True / False'},
    {value:'fill_blank',label:'Fill in the blank'},
    {value:'numeric',label:'Numeric answer'},
    {value:'open_ended',label:'Open-ended'},
] as const;
export type QuestionType = typeof questionTypeOptions[number]['value'];
export const isChoiceQuestion = (type?: string) => !type || ['single_choice','multiple_choice','true_false'].includes(type);
export const questionTypeLabel = (type?: string) => questionTypeOptions.find(item=>item.value===(type||'single_choice'))?.label ?? 'Question';
export const selectedLetters = (value:string) => value.split(',').filter(Boolean);
export function toggleLetter(value:string, letter:string) {
    const selected=selectedLetters(value);
    return (selected.includes(letter)?selected.filter(item=>item!==letter):[...selected,letter]).sort().join(',');
}
export function answerLabel(type:string|undefined, options:Record<string,string>, answer:string) {
    return isChoiceQuestion(type)?selectedLetters(answer).map(letter=>options[letter]??letter).join(', '):answer;
}
