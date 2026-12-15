# Social Booster — Quiet Luxury UI

The existing cyan/violet logo remains the identity. Use dark navy surfaces, a single bright cyan emphasis for the primary step, fine borders, generous grouped spacing and quiet text hierarchy. The interface must make operational information easier to read than decorative content. This is a dark-only design, matching the existing product.

| Use | Token / treatment |
| --- | --- |
| Page, surface, input | `--surface-page` `#081221`, `--surface-raised` `#101e31`, `--surface-input` `#0b1728` |
| Brand | Cyan `#44d7ff`; violet `#7c70ff` retained as the secondary brand anchor, not a default background |
| Text | Foreground `#eef5ff`, secondary `#adbed3`, muted `#94a8c1`; muted text is still readable |
| Feedback | Success `#7ce5b5`, warning `#f8d28a`, error `#ffb6b6`, info `#9be5fa`; label status explicitly, never by hue alone |
| Interaction | `--border-control` `#55708c`; focus `#84e5ff`, 2px offset outline; 9px control and 14px panel radii |
| Typography | Existing system sans, responsive headings, tabular figures for amounts and totals. No font download or new icon package. |
| Icons | Existing Lucide strokes; decorative icons are hidden from assistive tech. Icon-only actions require names; actions that affect money or customers should use visible labels. |
| Layout | 8/12/16/24/32px rhythm; split hero becomes one column; disclosure navigation at phone/tablet widths; portal switches to its native drawer at the existing shell breakpoint. |

## Reusable building blocks

- `SiteHeader`, `SiteNavigation`, `SiteFooter` and `AppShell`: shared destinations, role-specific groups, active state, skip links and mobile navigation.
- Auth group layout and `AuthForm`: visible labels, password visibility with a text alternative and a separate live Caps Lock notice. Keep backend errors and transitions intact.
- `.btn`, `.field`, `.card`, `.glass`, `.data-table-wrap`, `.notice`, and `.status-pill`: prefer shared styles; add a keyboard target and accessible name to independently scrolling tables. Keep amount units, state labels, timestamps and error next steps visible.
- Use native `dialog.showModal()` for blocking UI. Focus the main interaction, use Escape/close, and restore focus to the opener. The service picker does not submit an order itself.
- Use restrained Chart styles. Show numeric values and periods in text. Never exaggerate short bars, mask a stale time, or make financial calculations in presentation CSS.
- Reduced-motion styles remove decorative transitions. Existing consent, support and feature-specific styles remain intact; they need their own interactive accessibility audit.
