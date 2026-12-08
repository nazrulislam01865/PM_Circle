import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown } from 'lucide-react';

export type CommentSort = 'relevant' | 'newest';

const options: { value: CommentSort; label: string }[] = [
    { value: 'relevant', label: 'Most relevant' },
    { value: 'newest', label: 'Newest first' },
];

export function CommentSortMenu({ value, onChange }: {
    value: CommentSort;
    onChange: (value: CommentSort) => void;
}) {
    const label = options.find(option => option.value === value)?.label;

    return <div className="pm-comment-sort-row">
        <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger asChild>
                <button type="button" className="pm-comment-sort-trigger" aria-label={`Sort comments: ${label}`}>
                    {label}<ChevronDown size={17} aria-hidden="true"/>
                </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content className="pm-comment-sort-menu" align="end" sideOffset={6} collisionPadding={12} aria-label="Sort comments">
                    <DropdownMenu.RadioGroup value={value} onValueChange={next => {
                        if ((next === 'relevant' || next === 'newest') && next !== value) onChange(next);
                    }}>
                        {options.map(option => <DropdownMenu.RadioItem key={option.value} value={option.value} className="pm-comment-sort-option">
                            <span className="pm-comment-sort-check"><DropdownMenu.ItemIndicator><Check size={16} aria-hidden="true"/></DropdownMenu.ItemIndicator></span>
                            {option.label}
                        </DropdownMenu.RadioItem>)}
                    </DropdownMenu.RadioGroup>
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    </div>;
}
