# Screen, body, and field implementation contract

## 1. Primary rule

Implement the complete body of every screen in the authoritative interactive prototype. Recreating the navigation while leaving the body as the old Career Trends UI is a failure.

The supplied navigation screenshot establishes the Newsroom tab labels and Configuration section labels/order. It does not specify the detailed body fields. Extract those from the actual prototype HTML.

## 2. Inventory before coding

Create a machine-checkable inventory from the prototype. For each screen and each field/control, capture:

- screen name and route/state;
- section/card/modal/table/form containing it;
- exact visible label and helper text;
- control type;
- placeholder;
- default/initial value;
- option labels and values;
- required/optional status;
- validation and error text;
- disabled/conditional visibility rules;
- action triggered;
- save/persistence behavior;
- responsive placement.

Do not infer a missing value. Mark it `needs product decision` and report why.

## 3. Screen coverage

Inspect the prototype and enumerate all screens, nested tabs, drawers, modals, empty states, loading states, error states, and success states. At minimum, compare against these Newsroom destinations from the screenshot:

- Dashboard
- Create insight
- Articles
- Review queue
- Generation runs
- Publishing calendar
- Accuracy reports
- Monitoring
- Configuration
- Subscribers
- Reported comments

Also inventory all nine Configuration sections listed in `UI_NAVIGATION_AND_TABS.md`.

## 4. Body fidelity

For each screen:
- reproduce all content sections and their order;
- preserve headings, descriptions, badges, cards, data tables, filters, charts, pagination, and action areas;
- reproduce all form fields and their grouping;
- implement empty/loading/error/success states;
- preserve all interactions present in the prototype;
- do not replace detailed body content with a generic placeholder page;
- do not use the old Career Trends body as a shortcut.

## 5. Form behavior

Every visible field must be a real controlled or otherwise correctly managed input. Ensure:
- labels are programmatically associated;
- required and optional status is clear;
- field-level validation is shown;
- keyboard interaction works;
- select options match the prototype;
- conditional fields appear under the correct conditions;
- submit/save buttons perform real supported actions;
- unsaved-change behavior is explicit;
- server validation errors map back to fields.

A field whose backend is unavailable must still be represented in the UI if present in the prototype. Its action must be disabled or explain the blocker honestly; never show a fake success state.

## 6. Visual comparison

Capture the prototype and implementation at matching viewport sizes. Compare:
- global shell boundary (header/sidebar reused);
- Insights content width and placement;
- tab geometry and active state;
- section order and spacing;
- field count, labels, order, grouping, and control types;
- cards, tables, charts, dialogs, and menus;
- typography, colors, borders, radii, shadows;
- responsive wrapping, scrolling, and overflow.

A screen cannot be marked visually complete if its body fields are missing, even if its header and tabs look correct.
