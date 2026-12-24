# Frontend

- [Introduction](#introduction)
- [Type and spacing](#type-and-spacing)
- [Shared components](#shared-components)
- [When to write custom CSS](#when-to-write-custom-css)
- [Menus, tabs, and links](#menus-tabs-and-links)

## Introduction

The clinic UI is React with Inertia, styled with Tailwind. Shared pieces live in `apps/web/ui/`. Each feature owns its own pages, columns, filters, and actions. Clinics may have no internet connection, so every asset, including fonts, ships with the build.

## Type and spacing

Use Tailwind utilities for layout, spacing, size, and typography.

| Use | Class |
| --- | --- |
| Metadata | `text-xs` |
| Navigation and compact controls | `text-sm` |
| Reading text and mobile inputs | `text-base` |
| Section headings | `text-lg` |
| Page titles | `text-2xl md:text-3xl` |

- Give form controls and primary touch targets `min-h-11`. Compact controls, such as table sort buttons, can be smaller.
- Prefer the spacing steps `1`, `2`, `3`, `4`, `6`, and `8`.
- Use `rounded-lg` for controls and `rounded-xl` for cards.

## Shared components

Reuse `TablePage`, `DataTable`, `FilterPanel`, and `Empty` rather than rebuilding their layout. Use `Empty` for real empty states only, not for loading or errors.

Shared `clinic-*` primitives live in Tailwind's components layer, so utilities can override them.

## When to write custom CSS

Write custom CSS only for:

- print rules
- calendar geometry
- animation or responsive behavior that reads more clearly as CSS

Instrument Sans and its license ship in the production build. Do not add a font CDN.

## Menus, tabs, and links

- Use the Base UI dropdown menu for lists of actions.
- Use the Base UI tabs for panels within one page. When tabs share a form, keep every panel mounted so hidden fields keep their values and submit together.
- Use Inertia links to move between URLs.
- Close a menu around a POST action only after it succeeds, so a server error stays visible.
